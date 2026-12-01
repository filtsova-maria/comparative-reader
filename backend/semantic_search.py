from typing import Any
from backend.schemas import SimilarDocumentGroup, SimilarSegmentHit


def build_similar_segments_query(
    query_vector: list[float],
    entity_ids: list[str],
    keyword_ids: list[int],
    exclude_document_id: str,
    target_language: str | None = None,
    min_score: float = 0.40,
    limit_docs: int = 15,
    segments_per_doc: int = 3,
    vector_boost: float = 0.70,
    entity_boost: float = 0.20,
    keyword_boost: float = 0.10,
) -> dict[str, Any]:
    """
    Constructs an OpenSearch hybrid query combining vector similarity,
    entity overlap, and nested keyword weights, collapsed by document.
    """
    should_clauses: list[dict[str, Any]] = [
        {
            "knn": {
                "embedding": {
                    "vector": query_vector,
                    "k": 100,
                    "boost": vector_boost,
                }
            }
        }
    ]

    if entity_ids:
        should_clauses.append(
            {
                "terms": {
                    "entity_ids": entity_ids,
                    "boost": entity_boost,
                }
            }
        )

    if keyword_ids:
        should_clauses.append(
            {
                "nested": {
                    "path": "keywords",
                    "score_mode": "sum",
                    "query": {
                        "terms": {
                            "keywords.id": keyword_ids,
                        }
                    },
                    "boost": keyword_boost,
                }
            }
        )

    filters: list[dict[str, Any]] = []
    if target_language:
        filters.append({"term": {"language": target_language.strip()}})

    return {
        "size": limit_docs,
        "min_score": min_score,
        "query": {
            "bool": {
                "must": [
                    {
                        "bool": {
                            "should": should_clauses,
                            "minimum_should_match": 1,
                        }
                    }
                ],
                "filter": filters,
                "must_not": [
                    {"term": {"document_id": exclude_document_id}}
                ],
            }
        },
        "collapse": {
            "field": "document_id",
            "inner_hits": {
                "name": "segments",
                "size": segments_per_doc,
                "sort": [{"_score": "desc"}],
                "_source": [
                    "segment_id",
                    "document_id",
                    "tape",
                    "text",
                    "start_char",
                    "end_char",
                    "word_start",
                    "start_tc",
                    "end_tc",
                    "sentence_start_idx",
                    "sentence_end_idx",
                    "entity_ids",
                    "keywords",
                ],
            },
        },
    }


def to_similar_document_groups(
    response: dict[str, Any],
    query_entity_ids: set[str],
    query_keyword_ids: set[int],
) -> list[SimilarDocumentGroup]:
    """Parses OpenSearch collapsed hits into grouped document results."""
    groups: list[SimilarDocumentGroup] = []
    max_score = response.get("hits", {}).get("max_score")
    normalization_score = float(max_score) if max_score is not None and float(max_score) > 0 else None

    def normalized_score(raw_score: float) -> float:
        if normalization_score is None:
            return min(max(raw_score, 0.0), 1.0)
        return min(max(raw_score / normalization_score, 0.0), 1.0)

    for hit in response.get("hits", {}).get("hits", []):
        doc_id = hit["_source"]["document_id"]
        inner_segments = hit.get("inner_hits", {}).get("segments", {}).get("hits", {}).get("hits", [])
        
        segment_hits: list[SimilarSegmentHit] = []
        for s_hit in inner_segments:
            src = s_hit["_source"]
            doc_entities = set(src.get("entity_ids", []))
            matched_ents = list(doc_entities & query_entity_ids)

            doc_keywords = src.get("keywords", [])
            matched_kw_labels = [
                kw["label"]
                for kw in doc_keywords
                if kw.get("id") in query_keyword_ids and "label" in kw
            ]

            segment_hits.append(
                SimilarSegmentHit(
                    segment_id=src["segment_id"],
                    document_id=src["document_id"],
                    tape=src["tape"],
                    text=src["text"],
                    score=normalized_score(float(s_hit["_score"])),
                    start_char=src.get("start_char", 0),
                    end_char=src.get("end_char", 0),
                    anchor=src.get("word_start", 0),
                    start_tc=src.get("start_tc"),
                    end_tc=src.get("end_tc"),
                    sentence_start_idx=src["sentence_start_idx"],
                    sentence_end_idx=src["sentence_end_idx"],
                    matched_entities=matched_ents,
                    matched_keyword_labels=matched_kw_labels,
                )
            )

        if segment_hits:
            groups.append(
                SimilarDocumentGroup(
                    document_id=doc_id,
                    max_score=normalized_score(float(hit["_score"])),
                    segments=segment_hits,
                )
            )

    return groups
