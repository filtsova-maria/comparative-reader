import math
from collections.abc import Iterable, Mapping
from typing import Any

from opensearchpy import OpenSearch, helpers
from tqdm import tqdm

from backend.ids import normalize_id

SEMANTIC_INDEX = "testimony_segments"
BGE_MODEL_NAME = "BAAI/bge-m3"
EMBEDDING_DIMENSION = 1024
DEFAULT_EMBEDDING_BATCH_SIZE = 64
EMBEDDING_MAX_LENGTH = (
    8192  # model's max supported length https://huggingface.co/BAAI/bge-m3
)
BULK_CHUNK_SIZE = 500

SEMANTIC_INDEX_DEFINITION: dict[str, Any] = {
    "settings": {
        "index": {
            "knn": True,
            "knn.algo_param.ef_search": 100,
            "number_of_shards": 2,
            "number_of_replicas": 0,
            "refresh_interval": "-1",
        }
    },
    "mappings": {
        "properties": {
            "segment_id": {"type": "keyword"},
            "document_id": {"type": "keyword"},
            "language": {"type": "keyword"},
            "tape": {"type": "integer"},
            "start_tc": {"type": "float", "index": False},
            "end_tc": {"type": "float", "index": False},
            "start_char": {"type": "integer", "index": False},
            "word_start": {"type": "integer", "index": False},
            "end_char": {"type": "integer", "index": False},
            "sentence_start_idx": {"type": "integer"},
            "sentence_end_idx": {"type": "integer"},
            "text": {"type": "text"},
            "entity_ids": {"type": "keyword"},
            "keywords": {
                "type": "nested",
                "properties": {
                    "id": {"type": "integer"},
                    "label": {"type": "keyword"},
                    "weight": {"type": "float"},
                },
            },
            "embedding": {
                "type": "knn_vector",
                "dimension": EMBEDDING_DIMENSION,
                "method": {
                    "name": "hnsw",
                    "space_type": "cosinesimil",
                    "engine": "faiss",
                    "parameters": {
                        "ef_construction": 128,
                        "m": 16,
                    },
                },
            },
        }
    },
}


def load_embedding_model(model_name: str = BGE_MODEL_NAME):
    try:
        import torch
        from FlagEmbedding import BGEM3FlagModel
    except ImportError as error:
        raise RuntimeError(
            "FlagEmbedding is required for semantic indexing; install "
            "preprocessing/requirements.txt"
        ) from error
    return BGEM3FlagModel(model_name, use_fp16=torch.cuda.is_available())


def normalize_embeddings(vectors, expected_count: int) -> list[list[float]]:
    normalized = []
    for vector in vectors:
        values = [float(value) for value in vector]
        if len(values) != EMBEDDING_DIMENSION:
            raise ValueError(
                f"Expected {EMBEDDING_DIMENSION}-dimensional embeddings, "
                f"got {len(values)}"
            )
        if not all(math.isfinite(value) for value in values):
            raise ValueError("Embedding values must be finite")
        norm = math.sqrt(math.fsum(value * value for value in values))
        if norm == 0:
            raise ValueError("Cannot normalize a zero-length embedding")
        normalized.append([value / norm for value in values])

    if len(normalized) != expected_count:
        raise ValueError(
            f"Embedding model returned {len(normalized)} vectors for "
            f"{expected_count} windows"
        )
    return normalized


def encode_query_text(embedding_model, text: str) -> list[float]:
    """Embed a query exactly like indexed windows: same settings, unit length."""
    encoded = embedding_model.encode(
        [text],
        max_length=EMBEDDING_MAX_LENGTH,
        return_dense=True,
        return_sparse=False,
        return_colbert_vecs=False,
    )
    return normalize_embeddings(encoded["dense_vecs"], expected_count=1)[0]


def iter_segment_actions(
    testimonies: Iterable[tuple[Mapping[str, Any], Mapping[str, Any] | None]],
    embedding_model,
    batch_size: int = DEFAULT_EMBEDDING_BATCH_SIZE,
):
    if batch_size < 1:
        raise ValueError("batch_size must be greater than zero")

    for summary, sentences_doc in testimonies:
        if sentences_doc is None:
            continue

        document_id = normalize_id(summary["id"])
        if normalize_id(sentences_doc["document_id"]) != document_id:
            raise ValueError(
                "Testimony summary id must match the sentences document_id"
            )
        if "windows" not in sentences_doc:
            raise ValueError(
                f"Processed document {document_id} has no semantic windows"
            )

        windows = sentences_doc["windows"]
        batch_offsets = range(0, len(windows), batch_size)
        for offset in tqdm(
            batch_offsets,
            desc=f"{document_id} embedding batches",
            unit="batch",
            leave=False,
        ):
            batch = windows[offset : offset + batch_size]
            texts = [window["window_text"] for window in batch]
            encoded = embedding_model.encode(
                texts,
                batch_size=batch_size,
                max_length=EMBEDDING_MAX_LENGTH,
                return_dense=True,
                return_sparse=False,
                return_colbert_vecs=False,
            )
            vectors = normalize_embeddings(
                encoded["dense_vecs"], expected_count=len(batch)
            )

            for window, vector in zip(batch, vectors, strict=True):
                sentence_range = window["sentence_range"]
                if len(sentence_range) != 2:
                    raise ValueError(
                        f"Window {window['segment_id']} has an invalid sentence_range"
                    )
                if normalize_id(window["document_id"]) != document_id:
                    raise ValueError(
                        f"Window {window['segment_id']} belongs to another document"
                    )
                yield {
                    "_index": SEMANTIC_INDEX,
                    "_id": window["segment_id"],
                    "_source": {
                        "segment_id": window["segment_id"],
                        "document_id": document_id,
                        "language": summary["language"],
                        "tape": int(window["tape"]),
                        "start_tc": float(window["start_tc"]),
                        "end_tc": float(window["end_tc"]),
                        "start_char": int(window["start_char"]),
                        "word_start": int(window.get("word_start", 0)),
                        "end_char": int(window["end_char"]),
                        "sentence_start_idx": int(sentence_range[0]),
                        "sentence_end_idx": int(sentence_range[1]),
                        "text": window["window_text"],
                        "entity_ids": window.get("entity_ids", []),
                        "keywords": window.get("keywords", []),
                        "embedding": vector,
                    },
                }


def ensure_semantic_index(client: OpenSearch) -> None:
    if not client.indices.exists(index=SEMANTIC_INDEX):
        client.indices.create(
            index=SEMANTIC_INDEX,
            body=SEMANTIC_INDEX_DEFINITION,
        )


def existing_semantic_segments(client: OpenSearch) -> dict[str, set[str]]:
    segments: dict[str, set[str]] = {}
    for hit in helpers.scan(
        client,
        index=SEMANTIC_INDEX,
        query={
            "query": {"match_all": {}},
            "_source": ["document_id", "segment_id"],
        },
    ):
        source = hit["_source"]
        document_id = normalize_id(source["document_id"])
        segments.setdefault(document_id, set()).add(source["segment_id"])
    return segments


def iter_unembedded_testimonies(
    testimonies: Iterable[tuple[Mapping[str, Any], Mapping[str, Any] | None]],
    existing_segments: Mapping[str, set[str]],
):
    for summary, sentences_doc in testimonies:
        if sentences_doc is None:
            yield summary, sentences_doc
            continue

        document_id = normalize_id(summary["id"])
        if normalize_id(sentences_doc["document_id"]) != document_id:
            yield summary, sentences_doc
            continue

        windows = sentences_doc.get("windows")
        if windows is not None:
            segment_ids = {window["segment_id"] for window in windows}
            if segment_ids and segment_ids.issubset(
                existing_segments.get(document_id, set())
            ):
                continue
        yield summary, sentences_doc


def index_semantic_testimonies(
    client: OpenSearch,
    testimonies: Iterable[tuple[Mapping[str, Any], Mapping[str, Any] | None]],
    embedding_model,
    batch_size: int = DEFAULT_EMBEDDING_BATCH_SIZE,
    replace_existing: bool = False,
    skip_embedded: bool = False,
) -> int:
    if replace_existing and skip_embedded:
        raise ValueError("replace_existing and skip_embedded cannot both be enabled")

    ensure_semantic_index(client)
    if replace_existing:
        client.delete_by_query(
            index=SEMANTIC_INDEX,
            body={"query": {"match_all": {}}},
            params={"conflicts": "proceed", "refresh": "false"},
        )
    if skip_embedded:
        testimonies = iter_unembedded_testimonies(
            testimonies,
            existing_semantic_segments(client),
        )

    client.indices.put_settings(
        index=SEMANTIC_INDEX,
        body={"index": {"refresh_interval": "-1"}},
    )
    try:
        indexed_count, _ = helpers.bulk(
            client,
            iter_segment_actions(testimonies, embedding_model, batch_size),
            chunk_size=BULK_CHUNK_SIZE,
            stats_only=True,
        )
    finally:
        client.indices.put_settings(
            index=SEMANTIC_INDEX,
            body={"index": {"refresh_interval": "1s"}},
        )

    client.indices.refresh(index=SEMANTIC_INDEX)
    return indexed_count
