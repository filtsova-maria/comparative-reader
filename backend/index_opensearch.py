from backend.repository import iter_testimonies
from backend.opensearch_backend import (
    create_client,
    index_testimonies,
)


def main() -> None:
    client = create_client()
    try:
        indexed_testimonies = 0
        indexed_sentences = 0

        def testimonies_with_counts():
            nonlocal indexed_sentences, indexed_testimonies
            for summary, sentences_doc in iter_testimonies():
                indexed_testimonies += 1
                if sentences_doc is not None:
                    indexed_sentences += len(sentences_doc["sentences"])
                yield summary, sentences_doc

        index_testimonies(client, testimonies_with_counts())
        print(
            f"Indexed {indexed_testimonies} testimonies and "
            f"{indexed_sentences} sentences."
        )
    finally:
        client.close()


if __name__ == "__main__":
    main()
