import json
import tempfile
import unittest
from pathlib import Path

from align_tape import build_windows, process_transcripts
from backend.anchors import word_count


def make_sentence(idx, text, keywords=None):
    return {
        "idx": idx,
        "tape": 1,
        "word_start": idx * 60,
        "start_char": idx * 100,
        "end_char": idx * 100 + len(text),
        "start_tc": float(idx * 10),
        "end_tc": float(idx * 10 + 9),
        "text": text,
        "keywords": keywords or [],
    }


class BuildWindowsTests(unittest.TestCase):
    def test_builds_overlapping_windows_and_unions_keywords(self):
        sentences = [
            make_sentence(
                idx,
                " ".join([f"word{idx}"] * 60),
                [{"id": idx % 2, "label": f"keyword{idx % 2}", "weight": 0.2}],
            )
            for idx in range(5)
        ]
        sentences[1]["keywords"] = [
            {"id": 0, "label": "keyword0", "weight": 0.8}
        ]
        sentences[2]["keywords"] = [
            {"id": 1, "label": "keyword1", "weight": 0.2}
        ]

        windows = build_windows(sentences, "06052")

        self.assertEqual(len(windows), 3)
        self.assertEqual(windows[0]["sentence_range"], [0, 2])
        self.assertEqual(windows[1]["sentence_range"], [1, 3])
        self.assertEqual(windows[0]["word_count"], 180)
        self.assertEqual(
            windows[0]["keywords"],
            [
                {"id": 0, "label": "keyword0", "weight": 0.8},
                {"id": 1, "label": "keyword1", "weight": 0.2},
            ],
        )
        self.assertEqual(windows[0]["segment_id"], "06052_1_seg_001")
        self.assertEqual(windows[0]["window_text"].count("word0"), 60)

    def test_long_sentence_gets_its_own_window(self):
        sentences = [
            make_sentence(0, " ".join(["short"] * 20)),
            make_sentence(1, " ".join(["long"] * 101)),
            make_sentence(2, " ".join(["short"] * 20)),
        ]
        for sentence in sentences:
            sentence["word_start"] = sum(
                word_count(previous["text"])
                for previous in sentences[: sentence["idx"]]
            )

        windows = build_windows(sentences, "06052")

        self.assertEqual(
            [window["sentence_range"] for window in windows],
            [[0, 0], [1, 1], [2, 2]],
        )
        self.assertEqual(windows[1]["word_count"], 101)


if __name__ == "__main__":
    unittest.main()
