# Comparative Reader Web App

## Data preprocessing

See [preprocessing/README.md](preprocessing/README.md) for transcript alignment
instructions, command-line options, and the processed-sentences JSON format.

## Frontend

The Vite, React, and TypeScript single-page application lives in `frontend/`.

```sh
cd frontend
pnpm install
pnpm dev
```

To create and preview a production build:

```sh
pnpm build
pnpm preview
```

## Unit tests

From the repository root, run the Python test suites after installing their
dependencies as described in the backend and preprocessing READMEs:

```sh
python -m unittest discover -s backend -p 'test_*.py'
python -m unittest discover -s preprocessing -p 'test_*.py'
```

Run the frontend unit tests from `frontend/`:

```sh
pnpm install
pnpm test
```

## Backend

The FastAPI backend uses OpenSearch for testimony and transcript search. Start the
local OpenSearch service from the repository root:

```sh
docker compose -f opensearch/compose.yaml up -d
```

Install the backend dependencies, index the metadata and processed sentences into OpenSearch and then start the API:

```sh
# (create a virtual environment if there isn't one already)
# python3 -m venv venv
. venv/bin/activate
python -m pip install -r backend/requirements.txt
python -m backend.index_opensearch
python -m uvicorn backend.main:app --reload --port 8000
```

`python -m backend.index_opensearch` creates the lexical sentence-level index.
To build the separate semantic vector index from processed windows, run
`python -m backend.index_semantic --batch-size 64`. Both use
`OPENSEARCH_URL` to override the default `http://localhost:9200` connection.
Re-run the relevant indexer after changing metadata, processed transcripts, or
an index mapping.

| Endpoint                                                                           | Behavior                                                     |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `GET /api/testimonies`                                                             | List testimony summaries, sorted by name.                    |
| `GET /api/testimonies?search=joshua`                                               | Search names, case-insensitively.                            |
| `GET /api/testimonies?language=English`                                            | Filter by language, case-insensitively.                      |
| `GET /api/testimonies?location=United+Kingdom`                                     | Filter by location.                                          |
| `GET /api/languages`                                                               | List available languages for a filter control.               |
| `GET /api/testimonies/06052`                                                       | Return the full metadata JSON for a testimony.               |
| `GET /api/testimonies/06052/data`                                                  | Return the processed transcript sentences for one testimony. |
| `GET /api/search/testimonies?search=joshua`                                        | Search names and transcript text.                            |
| `GET /api/search/testimonies?search=home&language=English&location=United+Kingdom` | Search with optional metadata filters.                       |
| `GET /api/search/testimonies/06052?q=home`                                         | Return every matching occurrence with a word anchor.         |
| `POST /api/search/similar-segments`                                               | Find semantically similar excerpts in other testimonies.     |

List responses include the string `id` (zero-padded to five digits), name,
language, interview date and location, duration, and
thumbnail URL. Cross-testimony search returns up to three excerpts per person;
each excerpt can open the reader at its matching word anchor. In-document
search returns individual highlighted occurrences that also navigate by word
anchor. The detail endpoint returns the original metadata object. The data
endpoint returns the corresponding `data/processed/*.sentences.json` document.

### Similar excerpts

`POST /api/search/similar-segments` takes the selected text and the source
`source_document_id`, and returns excerpts from other testimonies, grouped by
testimony. Each excerpt includes an `anchor` (word index) for opening the
reader. Optional `source_keyword_ids` let the API match metadata keywords from
the selected sentences against candidate excerpts.

- Free selections are embedded with BGE-M3 and L2-normalized exactly like the
  indexed windows, and tagged with the same GLiNER entity keys.
- Indexed window vectors are used for nearest-neighbor candidate matching.
- Both models are loaded once per process on the first request.

Interactive API documentation is available at `http://localhost:8000/docs`.

### URL structure

The app uses the pathname to identify the current view and query parameters to
identify the documents and reading positions:

| URL            | Behavior                                                                                       |
| -------------- | ---------------------------------------------------------------------------------------------- |
| `/`            | Redirects to `/read` when a source document is present; otherwise redirects to `/pick/source`. |
| `/pick/source` | Opens document browsing to choose the source document.                                         |
| `/pick/target` | Opens document browsing to choose a target document.                                           |
| `/read`        | Opens the reader. A source document is required; without one, redirects to `/pick/source`.     |

Workspace URLs use these query parameters:

| Parameter | Meaning                                                                                   |
| --------- | ----------------------------------------------------------------------------------------- |
| `s`       | Source document ID.                                                                       |
| `sa`      | Source word anchor (zero-based; defaults to `0` when omitted or invalid).                 |
| `sq`      | Source document full-text search query; matching words are highlighted in the reader.     |
| `t`       | Target document ID.                                                                       |
| `ta`      | Target word anchor (zero-based; defaults to `0` when omitted or invalid).                 |
| `tq`      | Target document full-text search query; matching words are highlighted in the reader.     |

For example, `/read?s=06052&sa=120&sq=home&t=38594&ta=45&tq=memory` opens
both documents at their word anchors and restores each pane's search and
highlights. The root route uses `s` to decide whether to redirect to the reader
or the document browser.
