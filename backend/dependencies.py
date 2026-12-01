from collections.abc import Generator
from functools import lru_cache

from opensearchpy import OpenSearch

from backend.opensearch_backend import create_client


def get_client() -> Generator[OpenSearch, None, None]:
    client = create_client()
    try:
        yield client
    finally:
        client.close()


@lru_cache(maxsize=1)
def get_embedding_model():
    """Load BGE-M3."""
    from backend.semantic_index import load_embedding_model

    return load_embedding_model()


@lru_cache(maxsize=1)
def get_ner_model():
    """Load GLiNER."""
    from preprocessing.align_tape import load_gliner_model

    return load_gliner_model()
