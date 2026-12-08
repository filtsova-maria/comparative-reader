#!/usr/bin/env python3
"""Align transcript tapes and write one combined sentences JSON per testimony.

Run from the repository root, passing all transcript TXT files:

    python preprocessing/align_tape.py data/transcripts/*.txt

Each TXT is paired with a VTT in ``data/subtitles`` using its
``<document-id>-<tape-number>`` filename prefix and grouped by that prefix.
The corresponding metadata JSON is loaded from
``data/metadata/<integer-document-id>.json``. By default, the combined result
is written to
``data/processed/<five-digit-document-id>.sentences.json``. Override the
subtitle, metadata, and output directories with ``--subtitle-dir``,
``--metadata-dir``, and ``--out-dir``.

Transcript text is decoded as UTF-8 (dropping a BOM), normalized to NFC, and
given LF line endings before alignment. Sentence offsets are exclusive-end
UTF-16 code-unit offsets into this canonical text, matching JavaScript string
indices. Each tape entry includes a SHA-256 digest so consumers can detect
when stored offsets no longer correspond to the transcript.

Matching runs of at least three normalized words inherit VTT cue times;
unmatched words are interpolated between matched words. The combined document
JSON contains per-tape source files, hashes and reports, plus sentences with
indices continuous across tapes. Use ``--strict`` to exit with status 2 when
any report contains warnings; outputs are still written.
"""

import argparse
import hashlib
import html
import json
import re
import sys
import time
import unicodedata
from bisect import bisect_left
from difflib import SequenceMatcher
from pathlib import Path

import numpy as np
from tqdm import tqdm

REPO_DIR = Path(__file__).resolve().parents[1]
if str(REPO_DIR) not in sys.path:
    sys.path.insert(0, str(REPO_DIR))

from backend.anchors import word_count
from backend.ids import normalize_id

TOK = re.compile(r"\w+", re.UNICODE)
TAG = re.compile(r"<[^>]*>")  # strip HTML tags from VTT text
# One sentence inside a single line: ends at . ! ? … (plus closing quotes or
# brackets) followed by whitespace/end of line, or at the end of the line.
SENT = re.compile(r"\S.*?(?:[.!?…]+[\"'”’)\]]*(?=\s|$)|$)")

MIN_BLOCK = 3  # ignore matching runs shorter than this many words
MIN_OVERLAP = 0.3  # a sentence must overlap a keyword segment by at least 30%
WARN_MATCH_RATIO = (
    0.90  # minimum fraction of transcript words that must match a VTT word
)
WARN_MAX_JUMP_S = 120.0  # maximum gap between consecutive sentences (seconds)

WINDOW_TARGET_WORDS = 200
WINDOW_MAX_WORDS = 300
WINDOW_OVERLAP = 0.25
WINDOW_STEP_WORDS = int(WINDOW_TARGET_WORDS * (1 - WINDOW_OVERLAP))
LONG_SENTENCE_WORDS = 150

GLINER_MODEL_NAME = "urchade/gliner_multi-v2.1"
GLINER_LABELS = (
    "location",
    "camp",
    "organization",
    "person",
    "date",
)
GLINER_THRESHOLD = 0.5
ENTITY_TYPE_PREFIXES = {
    "location": "LOC",
    "camp": "CAMP",
    "organization": "ORG",
    "organisation": "ORG",
    "person": "PER",
    "date": "DATE",
}


# --------------------------------------------------------------------------
# Reading and normalization
# --------------------------------------------------------------------------
def norm(s: str) -> str:
    """Comparison form of a word: no diacritics, case-folded."""
    s = unicodedata.normalize("NFKD", s).casefold()
    return "".join(c for c in s if not unicodedata.combining(c))


def read_text(path: Path) -> str:
    raw = path.read_text(encoding="utf-8-sig")
    raw = raw.replace("\r\n", "\n").replace("\r", "\n")
    return unicodedata.normalize("NFC", raw)


def ts(s: str) -> float:
    """hh:mm:ss.mmm or mm:ss.mmm -> seconds."""
    parts = s.replace(",", ".").split(":")
    seconds = 0.0
    for p in parts:
        seconds = seconds * 60 + float(p)
    return seconds


def parse_vtt(v: str):
    """Return [(start_s, end_s, text)], skipping header/NOTE/STYLE blocks."""
    v = unicodedata.normalize("NFC", v.replace("\r\n", "\n").replace("\r", "\n"))
    cues = []
    for block in re.split(r"\n\s*\n", v.strip().lstrip("﻿")):
        lines = block.strip().splitlines()
        if not lines or lines[0].startswith(("WEBVTT", "NOTE", "STYLE", "REGION")):
            continue
        for i, line in enumerate(lines):
            if "-->" in line:
                a, b = (p.strip().split()[0] for p in line.split("-->"))
                text = html.unescape(TAG.sub("", " ".join(lines[i + 1 :])))
                cues.append((ts(a), ts(b), text))
                break
    cues.sort(key=lambda c: c[0])
    return cues


# --------------------------------------------------------------------------
# Metadata
# --------------------------------------------------------------------------
def keyword_segments(metadata, tape):
    """Return ([(start_s, end_s, [{id, label}])], tape_duration_s or None).

    Only segments that carry keywords are returned. A segment ends where the
    next one on the same tape starts, or at the tape duration for the last one.
    """
    videos = (metadata.get("Testimony") or {}).get("Videos") or []
    duration = next((v.get("Duration") for v in videos if v.get("Tape") == tape), None)
    segs = sorted(
        (s for s in metadata.get("Segments", []) if s.get("TapeNumber") == tape),
        key=lambda s: s["TimeCodeValue"],
    )
    out = []
    for k, seg in enumerate(segs):
        start = float(seg["TimeCodeValue"])
        if k + 1 < len(segs):
            end = float(segs[k + 1]["TimeCodeValue"])
        elif duration is not None:
            end = float(duration)
        else:
            end = start + 60.0
        if end <= start:
            end = start + 60.0
        kws = [
            {"id": kw["KeywordID"], "label": kw.get("KeywordLabel")}
            for kw in ((seg.get("Indexes") or {}).get("Keywords") or [])
            if kw.get("KeywordID") is not None
        ]
        if kws:
            out.append((start, end, kws))
    return out, (float(duration) if duration is not None else None)


def keywords_for(tc, end_tc, kw_segments):
    """Keywords of every tagged minute that holds >= MIN_OVERLAP of the sentence.

    weight = share of the sentence that lies inside tagged minutes with that keyword.
    """
    dur = end_tc - tc
    weights, info = {}, {}
    for s, e, kws in kw_segments:
        if dur > 0:
            frac = max(0.0, min(end_tc, e) - max(tc, s)) / dur
        else:
            frac = 1.0 if s <= tc < e else 0.0
        if frac < MIN_OVERLAP:
            continue
        for kw in kws:
            weights[kw["id"]] = weights.get(kw["id"], 0.0) + frac
            info.setdefault(kw["id"], kw)
    return [
        {"id": i, "label": info[i]["label"], "weight": round(min(w, 1.0), 2)}
        for i, w in weights.items()
    ]


# --------------------------------------------------------------------------
# Alignment
# --------------------------------------------------------------------------
def align_tokens(text, cues, document_id=None):
    """Give every transcript word a start/end time from the VTT.

    Words inside a matching run of >= MIN_BLOCK words take their cue time
    (interpolated by position inside the cue). Other words are interpolated
    between the nearest matched words.
    """
    t_tok = [(norm(m.group()), m.start()) for m in TOK.finditer(text)]
    c_tok = []
    for s, e, ctext in cues:
        words = [norm(m.group()) for m in TOK.finditer(ctext)]
        n = len(words)
        for j, w in enumerate(words):
            c_tok.append((w, s + (j / n) * (e - s), s + ((j + 1) / n) * (e - s)))

    a = [w for w, _ in t_tok]
    b = [w for w, _, _ in c_tok]
    n = len(a)
    start = np.full(n, np.nan)
    end = np.full(n, np.nan)
    matched = np.zeros(n, dtype=bool)
    for ti, ci, size in SequenceMatcher(
        None, a, b, autojunk=False
    ).get_matching_blocks():
        if size < MIN_BLOCK:
            continue
        for k in range(size):
            start[ti + k] = c_tok[ci + k][1]
            end[ti + k] = c_tok[ci + k][2]
            matched[ti + k] = True
    if not matched.any():
        raise ValueError(
            "No words matched between the transcript and the VTT "
            f"for document {document_id}"
        )

    idx = np.arange(n)
    known = np.flatnonzero(matched)
    start = np.maximum.accumulate(np.interp(idx, known, start[known]))
    end = np.maximum.accumulate(np.interp(idx, known, end[known]))
    return t_tok, start, np.maximum(end, start), matched


def sentence_spans(text):
    """Yield (start, end) char spans. One line holds one or more sentences."""
    for line in re.finditer(r"[^\n]+", text):
        for m in SENT.finditer(line.group()):
            yield line.start() + m.start(), line.start() + m.end()


def utf16_map(text):
    """Code point index -> UTF-16 index, or None when they are identical."""
    if all(ord(c) <= 0xFFFF for c in text):
        return None
    m = [0]
    for c in text:
        m.append(m[-1] + (2 if ord(c) > 0xFFFF else 1))
    return m


def longest_false_run(flags):
    best = cur = 0
    for x in flags:
        cur = 0 if x else cur + 1
        best = max(best, cur)
    return best


def build_windows(
    sentences,
    document_id,
    target_words=WINDOW_TARGET_WORDS,
    max_words=WINDOW_MAX_WORDS,
    step_words=WINDOW_STEP_WORDS,
    long_sentence_words=LONG_SENTENCE_WORDS,
):
    """Group consecutive sentences into overlapping, word-budgeted windows."""
    if not 0 < step_words <= target_words <= max_words:
        raise ValueError(
            "Window sizes must satisfy 0 < step_words <= target_words <= max_words"
        )
    windows = []
    start = 0
    while start < len(sentences):
        first = sentences[start]
        first_word_count = word_count(first["text"])
        end = start
        window_words = 0

        if first_word_count > long_sentence_words:
            end = start + 1
            window_words = first_word_count
        else:
            while end < len(sentences):
                sentence = sentences[end]
                sentence_words = word_count(sentence["text"])
                if end > start and sentence_words > long_sentence_words:
                    break
                if end > start and window_words + sentence_words > max_words:
                    break
                window_words += sentence_words
                end += 1
                if window_words >= target_words:
                    break

        grouped = sentences[start:end]
        keyword_by_id = {}
        entity_ids = set()
        for sentence in grouped:
            for keyword in sentence.get("keywords", []):
                keyword_id = keyword["id"]
                existing = keyword_by_id.get(keyword_id)
                if existing is None:
                    keyword_by_id[keyword_id] = dict(keyword)
                else:
                    existing["weight"] = max(existing["weight"], keyword["weight"])
            entity_ids.update(sentence.get("entity_ids", []))

        window_number = len(windows) + 1
        windows.append(
            {
                "segment_id": (
                    f"{document_id}_{first['tape']}_seg_{window_number:03d}"
                ),
                "document_id": document_id,
                "tape": first["tape"],
                "start_tc": first["start_tc"],
                "end_tc": grouped[-1]["end_tc"],
                "start_char": first["start_char"],
                "word_start": first["word_start"],
                "end_char": grouped[-1]["end_char"],
                "sentence_range": [
                    min(sentence["idx"] for sentence in grouped),
                    max(sentence["idx"] for sentence in grouped),
                ],
                "window_text": " ".join(
                    " ".join(sentence["text"].split()) for sentence in grouped
                ),
                "word_count": window_words,
                "keywords": sorted(
                    keyword_by_id.values(), key=lambda keyword: str(keyword["id"])
                ),
                "entity_ids": sorted(entity_ids),
            }
        )

        if end == len(sentences):
            break
        if first_word_count > long_sentence_words:
            start = end
            continue

        next_word = first["word_start"] + step_words
        next_start = start + 1
        while next_start < end and sentences[next_start]["word_start"] < next_word:
            next_start += 1
        start = min(next_start, end)

    return windows


def canonical_entity_key(label, surface):
    """Create a stable type-prefixed key from an entity's normalized surface."""
    prefix = ENTITY_TYPE_PREFIXES.get(label.casefold().strip())
    if prefix is None or not isinstance(surface, str):
        return None

    slug = []
    separator = False
    for character in unicodedata.normalize("NFKD", surface).casefold():
        if unicodedata.combining(character):
            continue
        if character.isalnum():
            if separator and slug:
                slug.append("_")
            slug.append(character.upper())
            separator = False
        else:
            separator = True

    normalized_surface = "".join(slug)
    if not normalized_surface:
        return None
    return f"{prefix}_{normalized_surface}"


def load_gliner_model():
    """Load the configured multilingual GLiNER model."""
    try:
        from gliner import GLiNER
    except ImportError as error:
        raise RuntimeError(
            "GLiNER is required for entity extraction; install "
            "preprocessing/requirements.txt"
        ) from error
    return GLiNER.from_pretrained(GLINER_MODEL_NAME)


def extract_entity_ids(text, model):
    """Return sorted unique canonical entity keys found in ``text``.

    Entity keys are computed during preprocessing and reused by the reader
    when it queries for similar segments.
    """
    predictions = model.predict_entities(
        text,
        list(GLINER_LABELS),
        threshold=GLINER_THRESHOLD,
    )
    return sorted(
        {
            entity_id
            for prediction in predictions
            if (
                entity_id := canonical_entity_key(
                    prediction["label"], prediction["text"]
                )
            )
        }
    )


def add_sentence_entities(sentences, model):
    """Extract canonical entity keys once for each sentence."""
    for sentence in sentences:
        sentence["entity_ids"] = extract_entity_ids(sentence["text"], model)


def build(text, cues, kw_segments, tape, duration, document_id=None):
    t_tok, start, end, matched = align_tokens(text, cues, document_id)
    starts = [p for _, p in t_tok]
    n = len(starts)
    u16 = utf16_map(text)
    off = (lambda i: u16[i]) if u16 else (lambda i: i)

    sentences = []
    for a, b in sentence_spans(text):
        i = bisect_left(starts, a)
        j = bisect_left(starts, b) - 1
        if i > j:  # no words, e.g. a lone "..."
            k = min(i, n - 1)
            tc = etc = float(start[k])
            source, ratio = "no_tokens", 0.0
        else:
            tc, etc = float(start[i]), float(end[j])
            source = "matched" if matched[i] else "interpolated"
            ratio = float(matched[i : j + 1].mean())
        sentences.append(
            {
                "idx": len(sentences),
                "tape": tape,
                "start_char": off(a),
                "end_char": off(b),
                "text": text[a:b],
                "start_tc": round(tc, 2),
                "end_tc": round(etc, 2),
                "tc_source": source,
                "matched_ratio": round(ratio, 2),
                "keywords": keywords_for(tc, etc, kw_segments),
            }
        )

    tcs = [s["start_tc"] for s in sentences]
    report = {
        "token_match_ratio": round(float(matched.mean()), 4),
        "longest_unmatched_run_words": longest_false_run(matched),
        "sentences": len(sentences),
        "sentences_first_word_interpolated": sum(
            s["tc_source"] == "interpolated" for s in sentences
        ),
        "sentences_without_words": sum(
            s["tc_source"] == "no_tokens" for s in sentences
        ),
        "sentences_with_keywords": sum(bool(s["keywords"]) for s in sentences),
        "max_jump_s": round(max((y - x for x, y in zip(tcs, tcs[1:])), default=0.0), 2),
        "last_end_tc": sentences[-1]["end_tc"] if sentences else None,
        "tape_duration_s": duration,
    }
    warnings = []
    if report["token_match_ratio"] < WARN_MATCH_RATIO:
        warnings.append(
            f"token match ratio {report['token_match_ratio']:.2f} < {WARN_MATCH_RATIO}"
        )
    if report["max_jump_s"] > WARN_MAX_JUMP_S:
        warnings.append(
            f"gap of {report['max_jump_s']} s between consecutive sentences"
        )
    report["warnings"] = warnings
    return sentences, report


# --------------------------------------------------------------------------
def process_transcripts(
    txt_paths,
    metadata_dir,
    output_dir,
    strict=False,
    entity_model=None,
    window_options=None,
    subtitle_dir=Path("data/subtitles"),
    skip_existing=False,
):
    window_options = window_options or {}
    candidates_by_document = {}
    for txt_path in sorted(txt_paths):
        match = re.match(r"^(?P<document_id>\d+)-(?P<tape>\d+)\.", txt_path.name)
        if not match:
            raise ValueError(
                f"cannot infer document and tape numbers from {txt_path.name}"
            )
        document_id = normalize_id(match.group("document_id"))
        tape = int(match.group("tape"))
        tape_candidates = candidates_by_document.setdefault(document_id, {}).setdefault(
            tape, []
        )
        if txt_path in tape_candidates:
            raise ValueError(
                f"duplicate transcript for document {document_id}, tape {tape}: "
                f"{txt_path.name}"
            )
        tape_candidates.append(txt_path)

    grouped = {}
    for document_id, tape_candidates in candidates_by_document.items():
        grouped[document_id] = {}
        for tape, candidates in tape_candidates.items():
            if len(candidates) == 1:
                grouped[document_id][tape] = candidates[0]
                continue

            spellfix_paths = [
                path for path in candidates if path.name.endswith(".spellfix.txt")
            ]
            regular_paths = [
                path for path in candidates if re.fullmatch(r"\d+-\d+\.txt", path.name)
            ]
            if (
                len(candidates) == 2
                and len(spellfix_paths) == 1
                and len(regular_paths) == 1
            ):
                grouped[document_id][tape] = spellfix_paths[0]
                continue
            raise ValueError(
                f"duplicate transcript for document {document_id}, tape {tape}"
            )

    output_dir.mkdir(parents=True, exist_ok=True)
    strict_warnings = False
    ner_model = entity_model
    for document_id, tape_paths in tqdm(
        sorted(grouped.items()),
        desc="Aligning documents",
        unit="document",
        file=sys.stderr,
    ):
        out_path = output_dir / f"{document_id}.sentences.json"
        if skip_existing and out_path.is_file():
            print(f"Skipping existing output: {out_path}", file=sys.stderr)
            continue

        metadata_path = metadata_dir / f"{int(document_id)}.json"
        if not metadata_path.is_file():
            raise FileNotFoundError(
                f"metadata not found for document {document_id}: {metadata_path}"
            )
        metadata = json.loads(metadata_path.read_text(encoding="utf-8-sig"))
        tape_records = []
        document_sentences = []
        document_windows = []
        document_warnings = []
        document_word_start = 0

        for tape, txt_path in tqdm(
            sorted(tape_paths.items()),
            desc=f"{document_id} tapes",
            unit="tape",
            leave=False,
            file=sys.stderr,
        ):
            subtitle_basename = txt_path.name.split(".", maxsplit=1)[0]
            vtt_path = subtitle_dir / f"{subtitle_basename}.vtt"
            if not vtt_path.is_file():
                raise FileNotFoundError(f"VTT subtitles not found: {vtt_path}")

            text = read_text(txt_path)
            vtt_text = vtt_path.read_text(encoding="utf-8-sig")
            cues = parse_vtt(vtt_text)
            if not text.strip() and not cues:
                print(
                    f"WARNING: skipping empty TXT and VTT for document "
                    f"{document_id}, tape {tape}: {txt_path.name}, "
                    f"{vtt_path.name}",
                    file=sys.stderr,
                )
                continue

            kw_segments, duration = keyword_segments(metadata, tape)
            sentences, report = build(
                text, cues, kw_segments, tape, duration, document_id
            )
            if sentences:
                if ner_model is None:
                    ner_model = load_gliner_model()
                add_sentence_entities(sentences, ner_model)

            sentence_offset = len(document_sentences)
            for sentence in sentences:
                sentence["idx"] += sentence_offset
                sentence["word_start"] = document_word_start
                document_word_start += word_count(sentence["text"])
            windows = build_windows(sentences, document_id, **window_options)
            report["windows"] = len(windows)
            document_sentences.extend(sentences)
            document_windows.extend(windows)

            tape_warnings = report["warnings"]
            strict_warnings = strict_warnings or bool(tape_warnings)
            document_warnings.extend(
                f"Tape {tape}: {warning}" for warning in tape_warnings
            )
            tape_records.append(
                {
                    "tape": tape,
                    "text_sha256": hashlib.sha256(text.encode("utf-8")).hexdigest(),
                    "source": {"txt": txt_path.name, "vtt": vtt_path.name},
                    "report": report,
                }
            )

        payload = {
            "document_id": document_id,
            "offset_unit": "utf-16",
            "metadata": metadata_path.name,
            "tapes": tape_records,
            "report": {
                "tapes": len(tape_records),
                "sentences": len(document_sentences),
                "windows": len(document_windows),
                "warnings": document_warnings,
            },
            "sentences": document_sentences,
            "windows": document_windows,
        }
        out_path.write_text(
            json.dumps(payload, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
        print(
            f"{out_path}: {len(document_sentences)} sentences "
            f"across {len(tape_records)} tapes",
            file=sys.stderr,
        )
        for warning in document_warnings:
            print(f"WARNING: {warning}", file=sys.stderr)

    return 2 if strict and strict_warnings else 0


def main():
    ap = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    ap.add_argument(
        "txt",
        type=Path,
        nargs="+",
        help="transcript TXT files (for example: data/transcripts/*.txt)",
    )
    ap.add_argument(
        "--subtitle-dir",
        type=Path,
        default=Path("data/subtitles"),
        help="directory containing VTT subtitles (default: data/subtitles)",
    )
    ap.add_argument("--metadata-dir", type=Path, default=Path("data/metadata"))
    ap.add_argument("--out-dir", type=Path, default=Path("data/processed"))
    ap.add_argument(
        "--skip-existing",
        action="store_true",
        help="skip documents whose .sentences.json output already exists",
    )
    ap.add_argument(
        "--strict",
        action="store_true",
        help="exit with status 2 when there are warnings",
    )
    ap.add_argument("--window-target-words", type=int, default=WINDOW_TARGET_WORDS)
    ap.add_argument("--window-max-words", type=int, default=WINDOW_MAX_WORDS)
    ap.add_argument("--window-step-words", type=int, default=WINDOW_STEP_WORDS)
    ap.add_argument("--long-sentence-words", type=int, default=LONG_SENTENCE_WORDS)
    args = ap.parse_args()

    started_at = time.perf_counter()
    try:
        exit_code = process_transcripts(
            args.txt,
            args.metadata_dir,
            args.out_dir,
            strict=args.strict,
            window_options={
                "target_words": args.window_target_words,
                "max_words": args.window_max_words,
                "step_words": args.window_step_words,
                "long_sentence_words": args.long_sentence_words,
            },
            subtitle_dir=args.subtitle_dir,
            skip_existing=args.skip_existing,
        )
    except (FileNotFoundError, ValueError) as error:
        ap.error(str(error))
    finally:
        elapsed = time.perf_counter() - started_at
        print(
            f"Transcript alignment elapsed time: {elapsed:.1f}s.",
            file=sys.stderr,
        )
    if exit_code:
        sys.exit(exit_code)


if __name__ == "__main__":
    main()
