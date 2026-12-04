import unittest

from align_tape import (
    add_sentence_entities,
    canonical_entity_key,
    extract_entity_ids,
)


class FakeEntityModel:
    def __init__(self, predictions):
        self.predictions = predictions
        self.calls = []

    def predict_entities(self, text, labels, threshold):
        self.calls.append((text, labels, threshold))
        return self.predictions


class EntityExtractionTests(unittest.TestCase):
    def test_query_entities_use_same_keys_as_windows(self):
        model = FakeEntityModel(
            [
                {"label": "location", "text": "Berlin"},
                {"label": "location", "text": "BERLIN"},
                {"label": "person", "text": "Joshua Degani"},
            ]
        )
        self.assertEqual(
            extract_entity_ids("We left Berlin.", model),
            ["LOC_BERLIN", "PER_JOSHUA_DEGANI"],
        )

    def test_entity_keys_normalize_case_accents_and_punctuation(self):
        self.assertEqual(
            canonical_entity_key("location", "München, Germany"),
            "LOC_MUNCHEN_GERMANY",
        )
        self.assertEqual(
            canonical_entity_key("location", "MUNCHEN-GERMANY"),
            "LOC_MUNCHEN_GERMANY",
        )
        self.assertEqual(
            canonical_entity_key("person", "Joshua Degani"),
            "PER_JOSHUA_DEGANI",
        )
        self.assertEqual(
            canonical_entity_key("camp", "Auschwitz-Birkenau"),
            "CAMP_AUSCHWITZ_BIRKENAU",
        )
        self.assertIsNone(canonical_entity_key("award", "Nobel Prize"))
        self.assertIsNone(canonical_entity_key("person", "..."))

    def test_adds_unique_type_prefixed_ids_to_each_sentence(self):
        model = FakeEntityModel(
            [
                {"label": "location", "text": "München"},
                {"label": "location", "text": "Munchen"},
                {"label": "organization", "text": "Gestapo"},
                {"label": "award", "text": "unknown label"},
            ]
        )
        sentences = [{"text": "They went to München."}]

        add_sentence_entities(sentences, model)

        self.assertEqual(
            sentences[0]["entity_ids"],
            ["LOC_MUNCHEN", "ORG_GESTAPO"],
        )
        self.assertEqual(model.calls[0][0], "They went to München.")
        self.assertEqual(model.calls[0][1], [
            "location",
            "camp",
            "organization",
            "person",
            "date",
        ])
        self.assertEqual(model.calls[0][2], 0.5)


if __name__ == "__main__":
    unittest.main()
