import unittest
from unittest.mock import Mock, patch
from typing import Any, cast

from opensearchpy import OpenSearch

from backend.semantic_index import (
    EMBEDDING_DIMENSION,
    SEMANTIC_INDEX,
    SEMANTIC_INDEX_DEFINITION,
    encode_query_text,
    ensure_semantic_index,
    index_semantic_testimonies,
    iter_segment_actions,
    normalize_embeddings,
)


class FakeEmbeddingModel:
    def __init__(self):
        self.calls = []

    def encode(self, texts, **kwargs):
        self.calls.append((texts, kwargs))
        vectors = []
        for _ in texts:
            vector = [0.0] * EMBEDDING_DIMENSION
            vector[0:2] = [3.0, 4.0]
            vectors.append(vector)
        return {"dense_vecs": vectors}


def testimony_document():
    summary = {"id": "6052", "language": "English"}
    document = {
        "document_id": "06052",
        "windows": [
            {
                "segment_id": "06052_1_seg_001",
                "document_id": "06052",
                "tape": 1,
                "start_tc": 0.0,
                "end_tc": 12.0,
                "start_char": 0,
                "end_char": 80,
                "sentence_range": [0, 2],
                "window_text": "Berlin was mentioned.",
                "entity_ids": ["LOC_BERLIN"],
                "keywords": [
                    {"id": 13, "label": "Memory", "weight": 0.5}
                ],
            },
            {
                "segment_id": "06052_1_seg_002",
                "document_id": "06052",
                "tape": 1,
                "start_tc": 10.0,
                "end_tc": 20.0,
                "start_char": 50,
                "end_char": 120,
                "sentence_range": [1, 3],
                "window_text": "They lived in Berlin.",
                "entity_ids": ["LOC_BERLIN"],
                "keywords": [],
            },
        ],
    }
    return summary, document


class SemanticIndexTests(unittest.TestCase):
    def test_query_text_is_embedded_as_unit_vector(self):
        model = FakeEmbeddingModel()
        vector = encode_query_text(model, "They lived in Berlin.")
        self.assertEqual(model.calls[0][0], ["They lived in Berlin."])
        self.assertEqual(vector[:2], [0.6, 0.8])
        self.assertAlmostEqual(sum(value * value for value in vector), 1.0)

    def test_normalize_embeddings_returns_unit_length_vectors(self):
        vectors = normalize_embeddings(
            [[3.0, 4.0] + [0.0] * (EMBEDDING_DIMENSION - 2)],
            expected_count=1,
        )

        self.assertAlmostEqual(sum(value * value for value in vectors[0]), 1.0)
        self.assertEqual(vectors[0][:2], [0.6, 0.8])

    def test_normalize_embeddings_rejects_wrong_dimension_and_zero_vectors(self):
        with self.assertRaisesRegex(ValueError, "dimensional"):
            normalize_embeddings([[1.0]], expected_count=1)
        with self.assertRaisesRegex(ValueError, "zero-length"):
            normalize_embeddings(
                [[0.0] * EMBEDDING_DIMENSION],
                expected_count=1,
            )

    def test_segment_actions_embed_batches_and_include_bulk_headers(self):
        model = FakeEmbeddingModel()
        actions = list(
            iter_segment_actions(
                [testimony_document()],
                model,
                batch_size=1,
            )
        )

        self.assertEqual(len(actions), 2)
        self.assertEqual(
            [(action["_index"], action["_id"]) for action in actions],
            [
                (SEMANTIC_INDEX, "06052_1_seg_001"),
                (SEMANTIC_INDEX, "06052_1_seg_002"),
            ],
        )
        self.assertEqual(len(model.calls), 2)
        self.assertEqual(model.calls[0][1]["batch_size"], 1)
        self.assertEqual(
            actions[0]["_source"]["sentence_start_idx"],
            0,
        )
        self.assertEqual(
            actions[0]["_source"]["entity_ids"],
            ["LOC_BERLIN"],
        )
        self.assertEqual(
            actions[0]["_source"]["keywords"],
            [{"id": 13, "label": "Memory", "weight": 0.5}],
        )
        self.assertAlmostEqual(
            sum(value * value for value in actions[0]["_source"]["embedding"]),
            1.0,
        )

    def test_segment_actions_reject_mismatched_document_ids(self):
        summary, document = testimony_document()
        document["document_id"] = "99999"
        with self.assertRaisesRegex(ValueError, "must match"):
            list(iter_segment_actions([(summary, document)], FakeEmbeddingModel()))

    def test_ensure_semantic_index_creates_knn_hnsw_index(self):
        client = Mock()
        client.indices.exists.return_value = False

        ensure_semantic_index(cast(OpenSearch, client))

        client.indices.create.assert_called_once_with(
            index=SEMANTIC_INDEX,
            body=SEMANTIC_INDEX_DEFINITION,
        )
        embedding_mapping = SEMANTIC_INDEX_DEFINITION["mappings"]["properties"][
            "embedding"
        ]
        self.assertEqual(embedding_mapping["dimension"], 1024)
        self.assertEqual(
            embedding_mapping["method"]["engine"],
            "faiss",
        )
        self.assertEqual(
            embedding_mapping["method"]["name"],
            "hnsw",
        )

    def test_index_semantic_testimonies_streams_bulk_and_refreshes(self):
        client = Mock()
        client.indices.exists.return_value = True
        indexed_actions: list[dict[str, Any]] = []

        def fake_bulk(_client, actions, **_kwargs):
            indexed_actions.extend(actions)
            return len(indexed_actions), []

        with patch(
            "backend.semantic_index.helpers.bulk",
            side_effect=fake_bulk,
        ) as bulk:
            indexed = index_semantic_testimonies(
                cast(OpenSearch, client),
                [testimony_document()],
                FakeEmbeddingModel(),
                batch_size=2,
                replace_existing=True,
            )

        self.assertEqual(indexed, 2)
        bulk.assert_called_once()
        self.assertEqual(len(indexed_actions), 2)
        client.delete_by_query.assert_called_once()
        client.indices.refresh.assert_called_once_with(index=SEMANTIC_INDEX)
        self.assertEqual(
            client.indices.put_settings.call_args_list[0].kwargs["body"],
            {"index": {"refresh_interval": "-1"}},
        )
        self.assertEqual(
            client.indices.put_settings.call_args_list[1].kwargs["body"],
            {"index": {"refresh_interval": "1s"}},
        )

    def test_index_semantic_testimonies_preserves_existing_documents_by_default(self):
        client = Mock()
        client.indices.exists.return_value = True

        with (
            patch("backend.semantic_index.helpers.scan") as scan,
            patch(
                "backend.semantic_index.helpers.bulk",
                return_value=(0, []),
            ),
        ):
            index_semantic_testimonies(
                cast(OpenSearch, client),
                [],
                FakeEmbeddingModel(),
            )

        client.delete_by_query.assert_not_called()
        scan.assert_not_called()

    def test_skip_embedded_skips_complete_testimonies(self):
        client = Mock()
        client.indices.exists.return_value = True
        summary, document = testimony_document()
        existing_segments = [
            {
                "_source": {
                    "document_id": document["document_id"],
                    "segment_id": window["segment_id"],
                }
            }
            for window in document["windows"]
        ]
        model = FakeEmbeddingModel()

        def fake_bulk(*args, **kwargs):
            self.assertTrue(kwargs["stats_only"])
            return len(list(args[1])), []

        with (
            patch(
                "backend.semantic_index.helpers.scan",
                return_value=iter(existing_segments),
            ),
            patch(
                "backend.semantic_index.helpers.bulk",
                side_effect=fake_bulk,
            ) as bulk,
        ):
            indexed = index_semantic_testimonies(
                cast(OpenSearch, client),
                [(summary, document)],
                model,
                skip_embedded=True,
            )

        self.assertEqual(indexed, 0)
        self.assertEqual(model.calls, [])
        bulk.assert_called_once()

    def test_skip_embedded_reindexes_partially_indexed_testimonies(self):
        client = Mock()
        client.indices.exists.return_value = True
        summary, document = testimony_document()
        existing_segments = [
            {
                "_source": {
                    "document_id": document["document_id"],
                    "segment_id": document["windows"][0]["segment_id"],
                }
            }
        ]
        model = FakeEmbeddingModel()

        def fake_bulk(*args, **kwargs):
            self.assertTrue(kwargs["stats_only"])
            return len(list(args[1])), []

        with (
            patch(
                "backend.semantic_index.helpers.scan",
                return_value=iter(existing_segments),
            ),
            patch(
                "backend.semantic_index.helpers.bulk",
                side_effect=fake_bulk,
            ),
        ):
            indexed = index_semantic_testimonies(
                cast(OpenSearch, client),
                [(summary, document)],
                model,
                skip_embedded=True,
            )

        self.assertEqual(indexed, 2)
        self.assertEqual(len(model.calls), 1)

    def test_skip_embedded_cannot_be_combined_with_replace(self):
        with self.assertRaisesRegex(ValueError, "cannot both"):
            index_semantic_testimonies(
                cast(OpenSearch, Mock()),
                [],
                FakeEmbeddingModel(),
                replace_existing=True,
                skip_embedded=True,
            )


if __name__ == "__main__":
    unittest.main()
