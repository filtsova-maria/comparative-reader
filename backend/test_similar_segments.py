import unittest
from typing import Any, cast
from unittest.mock import Mock

from fastapi.testclient import TestClient
from opensearchpy import OpenSearch

from backend.dependencies import get_client, get_embedding_model
from backend.main import app
from backend.semantic_index import EMBEDDING_DIMENSION, SEMANTIC_INDEX


class FakeEmbedder:
    def encode(self, texts, **kwargs):
        vector = [0.0] * EMBEDDING_DIMENSION
        vector[0:2] = [3.0, 4.0]
        return {"dense_vecs": [vector for _ in texts]}


def search_response() -> dict[str, Any]:
    segment = {
        "segment_id": "00017_1_seg_004",
        "document_id": "00017",
        "tape": 1,
        "text": "We came to Berlin.",
        "start_char": 120,
        "end_char": 300,
        "word_start": 42,
        "start_tc": 10.0,
        "end_tc": 20.0,
        "sentence_start_idx": 3,
        "sentence_end_idx": 5,
        "entity_ids": ["LOC_BERLIN", "PER_X"],
        "keywords": [{"id": 7, "label": "Arrival", "weight": 0.4}],
    }
    return {
        "hits": {
            "max_score": 1.8,
            "hits": [
                {
                    "_score": 1.8,
                    "_source": {"document_id": "00017"},
                    "inner_hits": {
                        "segments": {
                            "hits": {"hits": [{"_score": 1.35, "_source": segment}]}
                        }
                    },
                }
            ],
        }
    }


class SimilarSegmentsTests(unittest.TestCase):
    def setUp(self) -> None:
        self.os = Mock()
        self.os.indices.exists.return_value = True
        self.os.search.return_value = search_response()
        app.dependency_overrides[get_client] = lambda: cast(OpenSearch, self.os)
        app.dependency_overrides[get_embedding_model] = lambda: FakeEmbedder()
        self.addCleanup(app.dependency_overrides.clear)
        self.api = TestClient(app)

    def post(self, **body):
        return self.api.post(
            "/api/search/similar-segments",
            json={
                "source_document_id": "6052",
                "text": "They lived in Berlin.",
                **body,
            },
        )

    def test_selection_entities_are_tagged_and_source_is_excluded(self):
        response = self.post(
            source_keyword_ids=[7],
            source_entity_ids=["LOC_BERLIN"],
            target_language="eNgLiSh",
        )
        self.assertEqual(response.status_code, 200)
        query = self.os.search.call_args.kwargs["body"]
        knn = query["query"]["bool"]["must"][0]["bool"]["should"][0]["knn"]["embedding"]
        self.assertEqual(knn["vector"][:2], [0.6, 0.8])
        self.assertEqual(query["min_score"], 0.45)
        self.assertEqual(
            knn["filter"],
            {
                "bool": {
                    "filter": [
                        {"bool": {"must_not": [{"term": {"document_id": "06052"}}]}},
                        {
                            "term": {
                                "language": {
                                    "value": "eNgLiSh",
                                    "case_insensitive": True,
                                }
                            }
                        },
                    ]
                }
            },
        )
        self.assertEqual(
            query["query"]["bool"]["filter"],
            [
                {
                    "term": {
                        "language": {
                            "value": "eNgLiSh",
                            "case_insensitive": True,
                        }
                    }
                }
            ],
        )
        self.assertEqual(
            query["query"]["bool"]["must_not"], [{"term": {"document_id": "06052"}}]
        )
        keyword_query = query["query"]["bool"]["must"][0]["bool"]["should"][2][
            "nested"
        ]["query"]["function_score"]
        keyword_script = keyword_query["script_score"]["script"]
        self.assertEqual(keyword_script["params"]["max_score"], 1)
        self.assertIn("Math.max(0.0, Math.min(1.0", keyword_script["source"])
        self.os.get.assert_not_called()
        hit = response.json()["groups"][0]["segments"][0]
        self.assertEqual(hit["anchor"], 42)
        self.assertEqual(hit["matched_entities"], ["LOC_BERLIN"])
        self.assertEqual(hit["matched_keyword_labels"], ["Arrival"])
        self.assertEqual(hit["score"], 1.35)
        self.assertEqual(response.json()["groups"][0]["max_score"], 1.8)

    def test_empty_keywords_keep_vector_and_entity_matching(self):
        response = self.post(source_entity_ids=["LOC_BERLIN"])

        self.assertEqual(response.status_code, 200)
        query = self.os.search.call_args.kwargs["body"]
        should_clauses = query["query"]["bool"]["must"][0]["bool"]["should"]
        self.assertIn("knn", should_clauses[0])
        self.assertEqual(
            should_clauses[1],
            {
                "function_score": {
                    "query": {
                        "terms": {
                            "entity_ids": ["LOC_BERLIN"],
                        }
                    },
                    "script_score": {
                        "script": {
                            "source": (
                                "int matched = 0; "
                                "for (def entity_id : params.entity_ids) { "
                                "if (doc['entity_ids'].contains(entity_id)) { matched++; } "
                                "} "
                                "return 1.0 * matched / params.max_score;"
                            ),
                            "params": {
                                "entity_ids": ["LOC_BERLIN"],
                                "max_score": 1,
                            },
                        }
                    },
                    "boost_mode": "replace",
                    "boost": 0.2,
                }
            },
        )

    def test_score_components_are_normalized_by_query_size(self):
        response = self.post(
            source_entity_ids=["LOC_BERLIN", "PER_X"],
            source_keyword_ids=[7, 8],
        )

        self.assertEqual(response.status_code, 200)
        query = self.os.search.call_args.kwargs["body"]
        should_clauses = query["query"]["bool"]["must"][0]["bool"]["should"]
        entity_query = should_clauses[1]["function_score"]
        keyword_query = should_clauses[2]["nested"]["query"]["function_score"]
        self.assertEqual(
            entity_query["script_score"]["script"]["params"]["max_score"],
            2,
        )
        self.assertEqual(
            keyword_query["script_score"]["script"]["params"]["max_score"],
            2,
        )

    def test_missing_semantic_index_returns_service_unavailable(self):
        self.os.indices.exists.side_effect = lambda *, index: index != SEMANTIC_INDEX

        response = self.post()

        self.assertEqual(response.status_code, 503)
        self.assertIn("backend.index_semantic", response.json()["detail"])
        self.os.search.assert_not_called()


if __name__ == "__main__":
    unittest.main()
