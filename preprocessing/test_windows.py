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

    def test_unions_sentence_entity_ids_in_each_window(self):
        sentences = [
            make_sentence(idx, " ".join([f"word{idx}"] * 60))
            for idx in range(3)
        ]
        sentences[0]["entity_ids"] = ["LOC_BERLIN"]
        sentences[1]["entity_ids"] = ["PER_JOSHUA_DEGANI"]
        sentences[2]["entity_ids"] = ["ORG_GESTAPO"]

        windows = build_windows(
            sentences,
            "06052",
            target_words=120,
            max_words=180,
            step_words=60,
        )

        self.assertEqual(
            windows[0]["entity_ids"],
            ["LOC_BERLIN", "PER_JOSHUA_DEGANI"],
        )
        self.assertEqual(windows[1]["entity_ids"], ["ORG_GESTAPO", "PER_JOSHUA_DEGANI"])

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


    def test_window_size_parameters_change_window_layout(self):
        sentences = [
            make_sentence(idx, " ".join([f"w{idx}"] * 60)) for idx in range(6)
        ]
        cases = [
            # (target, max, step) -> expected sentence ranges
            ((175, 200, 50), [[0, 2], [1, 3], [2, 4], [3, 5]]),
            ((60, 100, 60), [[0, 0], [1, 1], [2, 2], [3, 3], [4, 4], [5, 5]]),
            ((120, 150, 120), [[0, 1], [2, 3], [4, 5]]),
        ]
        for (target, maximum, step), expected in cases:
            with self.subTest(target=target, maximum=maximum, step=step):
                windows = build_windows(
                    sentences,
                    "06052",
                    target_words=target,
                    max_words=maximum,
                    step_words=step,
                )
                self.assertEqual(
                    [window["sentence_range"] for window in windows], expected
                )
                for window in windows:
                    self.assertLessEqual(window["word_count"], maximum)

    def test_windows_carry_first_sentence_word_start_as_anchor(self):
        sentences = [make_sentence(idx, " ".join(["x"] * 60)) for idx in range(4)]
        windows = build_windows(sentences, "06052")
        self.assertEqual(windows[1]["word_start"], sentences[1]["word_start"])

    def test_rejects_inconsistent_window_sizes(self):
        sentences = [make_sentence(0, "a b c")]
        with self.assertRaises(ValueError):
            build_windows(sentences, "06052", target_words=50, max_words=40)
        with self.assertRaises(ValueError):
            build_windows(sentences, "06052", step_words=0)


if __name__ == "__main__":
    unittest.main()
