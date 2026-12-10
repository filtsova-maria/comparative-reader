# Backend development

Run the commands below from the repository root. The FastAPI backend reads
metadata and processed transcripts from `data/metadata/` and `data/processed/`.
See [preprocessing/README.md](../preprocessing/README.md) for transcript
preprocessing instructions.

## Set up and build

Create a virtual environment and install its dependencies:

```sh
python3 -m venv venv
. venv/bin/activate
python -m pip install -r backend/requirements.txt
```

For backend tests, install the test dependencies as well:

```sh
python -m pip install -r backend/requirements-dev.txt
```

To compile-check the Python files:

```sh
python -m compileall -q backend
```

## Run OpenSearch and the API

Start the local OpenSearch and OpenSearch Dashboards services:

```sh
docker compose -f opensearch/compose.yaml up -d
```

OpenSearch listens on
`http://127.0.0.1:9200`, and Dashboards is available at
`http://127.0.0.1:5601`.

Index the testimony metadata and processed sentences, then start the API:

```sh
python -m backend.index_opensearch
python -m uvicorn backend.main:app --reload --host 127.0.0.1 --port 8000
```

The API is available at `http://127.0.0.1:8000`; interactive API documentation
is at `http://127.0.0.1:8000/docs`. To use another OpenSearch URL, set
`OPENSEARCH_URL` before running the indexer and API, for example:

```sh
export OPENSEARCH_URL=http://127.0.0.1:9200
```

Set `CORS_ORIGINS` to a comma-separated list to override the default local
frontend origins.

The testimony list endpoint returns at most 100 records by default. Use
`limit` (up to 500) and `offset` to page through results. Use the
`/api/testimonies/count` endpoint with the same filters to get the matching
total. Both endpoints accept repeated `excluded_ids` parameters to omit
already-selected testimonies. Metadata and testimony summaries are cached
until the API process restarts.

Re-run transcript preprocessing and `python -m backend.index_opensearch` after
changing transcripts, metadata, or the search index mapping. The indexer
rebuilds the concrete `testimony_sentences` index in bulk.

## Semantic vector index

After generating processed windows and installing preprocessing dependencies,
build the multilingual vector index with:

```sh
python -m backend.index_semantic --batch-size 64
```

The indexer reads `windows` from `data/processed/*.sentences.json`, uses
`BAAI/bge-m3` to generate 1,024-dimensional dense vectors, and L2-normalizes
each vector. It batches 64 windows per model call by default; override this
with `--batch-size` to fit available memory.

The script creates the `testimony_segments` index with k-NN enabled, FAISS HNSW,
and cosine similarity. Existing records with matching segment IDs are updated;
pass `--replace` to clear all existing segments first, or `--skip-embedded` to
skip testimonies whose current semantic windows are all already indexed. The
skip option scans the existing semantic index and re-embeds testimonies with
missing windows. These options cannot be used together. Set `OPENSEARCH_URL` to
connect to a non-default OpenSearch endpoint.

## Run backend tests

With the virtual environment activated, run the backend unit tests:

```sh
python -m unittest discover -s backend -p 'test_*.py'
```

These tests use mocked OpenSearch calls and do not require the OpenSearch
service to be running.
