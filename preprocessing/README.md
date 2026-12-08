# Transcript preprocessing

`align_tape.py` aligns transcript text with subtitle cue times and writes
processed sentence and semantic-search window data for the reader. Run it from
the repository root.

## Inputs and setup

Each input TXT file must have a matching VTT file in `data/subtitles`. The TXT
and VTT filenames share a `<document-id>-<tape-number>` prefix, for example
`06052-1.txt` and `06052-1.vtt`. Transcript suffixes such as `.spellfix` are
ignored when locating the subtitle. If both a regular TXT and a
`.spellfix.txt` file are provided for a tape, the spellfixed transcript is used;
the regular TXT is used when no spellfixed version is provided. Pass all tape
TXT files for the testimonies you want to process:

```sh
. venv/bin/activate
python -m pip install torch --index-url https://download.pytorch.org/whl/cpu
python -m pip install -r preprocessing/requirements.txt
python preprocessing/align_tape.py data/transcripts/*.txt
```

Using the CPU PyTorch install for local development, install the matching PyTorch build instead for GPU processing.

The script groups tapes by document ID, orders them numerically, and reads
metadata from `data/metadata/<integer-document-id>.json`. A missing metadata
file, matching VTT, or valid transcript filename is an error. Duplicate tape
numbers for a document are also rejected.

By default, one combined file is written per document to
`data/processed/<five-digit-document-id>.sentences.json`. Paths are relative to
the current working directory. Use these options to override the defaults or
skip existing output files:

| Option            | Default          | Description                                                   |
| ----------------- | ---------------- | ------------------------------------------------------------- |
| `--subtitle-dir`  | `data/subtitles` | Directory containing VTT subtitles                            |
| `--metadata-dir`  | `data/metadata`  | Directory containing metadata JSON                            |
| `--out-dir`       | `data/processed` | Directory for generated files                                 |
| `--skip-existing` | Off              | Skip documents with an existing `.sentences.json` output file |
| `--strict`        | Off              | Exit with status 2 if warnings occur                          |

Outputs are still written when `--strict` reports warnings. If no transcript
words match the VTT cues, the script exits with an error instead.
When both a TXT transcript and its VTT contain no text/cues, that tape is
skipped with a warning.

## Alignment behavior

TXT and VTT content is read as UTF-8 with a BOM removed, line endings are
normalized to LF, and text is normalized to NFC. Word matching uses
case-folded, diacritic-free forms. Matching runs of at least three words inherit
approximate times from VTT cues; unmatched words are interpolated between
matched words, using the nearest matched time outside the matched range.

Sentence boundaries are found within each non-empty line. A sentence ends at
`.`, `!`, `?`, or `…` (including immediately following closing punctuation)
when followed by whitespace or the end of the line, or at the end of the line.
Character offsets use UTF-16 code units, matching JavaScript string indices.

Keywords come from metadata segments that overlap at least 30% of a sentence.
Each keyword's weight is its accumulated overlap, capped at 1.

## Output format

The output JSON contains:

| Field         | Description                                                                     |
| ------------- | ------------------------------------------------------------------------------- |
| `document_id` | Five-digit document ID.                                                         |
| `offset_unit` | Always `utf-16`.                                                                |
| `metadata`    | Name of the metadata JSON file used.                                            |
| `tapes`       | Per-tape input filenames, transcript hash, and alignment report.                |
| `report`      | Combined tape, sentence, and window counts, plus warnings.                      |
| `sentences`   | Sentences ordered by tape, with indices continuous per document and entity IDs. |
| `windows`     | Sliding windows ordered by tape, with sentence ranges and keywords.             |

Each tape entry in `tapes` includes its tape number, source TXT/VTT filenames,
a SHA-256 hash of the canonicalized transcript text, and a report containing:

| Report field                        | Description                                                       |
| ----------------------------------- | ----------------------------------------------------------------- |
| `token_match_ratio`                 | Fraction of transcript words matched to VTT words.                |
| `longest_unmatched_run_words`       | Longest consecutive run of unmatched words.                       |
| `sentences`                         | Number of sentences on the tape.                                  |
| `windows`                           | Number of semantic-search windows on the tape.                    |
| `sentences_first_word_interpolated` | Sentences whose first word's time was interpolated.               |
| `sentences_without_words`           | Wordless sentences.                                               |
| `sentences_with_keywords`           | Sentences with at least one keyword.                              |
| `max_jump_s`                        | Largest gap between consecutive sentence start times, in seconds. |
| `last_end_tc`                       | End time of the last sentence, when present.                      |
| `tape_duration_s`                   | Duration from metadata, when available.                           |
| `warnings`                          | Alignment warnings for the tape.                                  |

A warning is generated when the token match ratio is below `0.90` or
`max_jump_s` exceeds 120 seconds. The combined document report includes the
number of tapes, total sentences, and tape warnings prefixed with their tape
number.

Each sentence contains:

| Field                    | Description                                                                          |
| ------------------------ | ------------------------------------------------------------------------------------ |
| `idx`                    | Zero-based sentence index across the combined document.                              |
| `tape`                   | Tape number.                                                                         |
| `word_start`             | Zero-based global word anchor at the start of the sentence.                          |
| `start_char`, `end_char` | UTF-16 offsets into that tape's canonical transcript; end is exclusive.              |
| `text`                   | Sentence text from the canonical transcript.                                         |
| `start_tc`, `end_tc`     | Approximate start and end time in seconds, local to the tape.                        |
| `tc_source`              | `matched`, `interpolated`, or `no_tokens`.                                           |
| `matched_ratio`          | Fraction of sentence words in matching runs of at least three words.                 |
| `keywords`               | Keywords overlapping at least 30% of the sentence, with `id`, `label`, and `weight`. |
| `entity_ids`             | Canonical named-entity keys extracted from the sentence.                             |

### Sliding windows

The top-level `windows` array contains records grouped from consecutive
sentence records within each tape. Windows target 200 words, stop at 300 words
where sentence boundaries allow, and advance by 75% of target words to
create a 25% overlap. Sentence boundaries are preserved, so window sizes can vary
slightly around the target. A sentence over 150 words is emitted alone and
never combined with neighboring sentences.

Each window includes a stable `segment_id`, its document and tape IDs, first
and last timecodes and UTF-16 character offsets, the inclusive
`sentence_range`, concatenated `window_text`, `word_count`, the union of
sentence keywords (deduplicated by keyword ID, retaining the greatest
sentence weight), and the union of sentence entity IDs.

### Entity extraction

Each sentence's `entity_ids` are extracted with the multilingual
`urchade/gliner_multi-v2.1` model using location, camp, organization, person,
and date labels. The first run downloads the model from Hugging Face. Each
window uses the union of its sentences' entity IDs. IDs use
stable type-prefixed keys generated from Unicode-normalized surface forms
(for example, `LOC_BERLIN` or `PER_JOSHUA_DEGANI`); matching case, accents,
and punctuation variants normalize to the same key. These are local canonical
keys, not Wikidata identifiers or cross-language entity resolution.

## Run unit tests

From the repository root, with the preprocessing dependencies installed:

```sh
python -m unittest discover -s preprocessing -p 'test_*.py'
```
