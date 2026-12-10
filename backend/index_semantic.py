import argparse
import time

from tqdm import tqdm

from backend.opensearch_backend import create_client
from backend.repository import (
    METADATA_DIR,
    iter_testimonies,
)
from backend.semantic_index import (
    DEFAULT_EMBEDDING_BATCH_SIZE,
    index_semantic_testimonies,
    load_embedding_model,
)


def iter_testimonies_with_progress():
    with tqdm(
        total=len(list(METADATA_DIR.glob("*.json"))),
        desc="Embedding and indexing testimonies",
        unit="testimony",
    ) as progress:
        for testimony in iter_testimonies():
            yield testimony
            progress.update()


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Embed processed semantic windows and bulk-index them."
    )
    parser.add_argument(
        "--batch-size",
        type=int,
        default=DEFAULT_EMBEDDING_BATCH_SIZE,
        help="windows per BGE-M3 embedding batch (default: %(default)s)",
    )
    indexing_options = parser.add_mutually_exclusive_group()
    indexing_options.add_argument(
        "--replace",
        action="store_true",
        help="delete all existing semantic segments before indexing",
    )
    indexing_options.add_argument(
        "--skip-embedded",
        action="store_true",
        help="skip testimonies whose semantic windows are already indexed",
    )
    args = parser.parse_args()
    if args.batch_size < 1:
        parser.error("--batch-size must be greater than zero")

    started_at = time.perf_counter()
    try:
        embedding_model = load_embedding_model()
        client = create_client()
        try:
            indexed_count = index_semantic_testimonies(
                client,
                iter_testimonies_with_progress(),
                embedding_model,
                batch_size=args.batch_size,
                replace_existing=args.replace,
                skip_embedded=args.skip_embedded,
            )
            print(
                f"Indexed {indexed_count} semantic windows into "
                "testimony_segments."
            )
        finally:
            client.close()
    finally:
        elapsed = time.perf_counter() - started_at
        print(f"Semantic indexing elapsed time: {elapsed:.1f}s.")


if __name__ == "__main__":
    main()
