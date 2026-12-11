import base64
import os
import secrets
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response

from backend.routers.search import router as search_router
from backend.routers.testimonies import router as testimonies_router

from fastapi.middleware.gzip import GZipMiddleware

DEFAULT_CORS_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]


def get_cors_origins() -> list[str]:
    configured_origins = os.getenv("CORS_ORIGINS")
    if configured_origins is None:
        return DEFAULT_CORS_ORIGINS
    return [
        origin.strip() for origin in configured_origins.split(",") if origin.strip()
    ]


app = FastAPI(title="Comparative Reader API", version="0.3.0")
app.add_middleware(GZipMiddleware, minimum_size=1000)
app.add_middleware(
    CORSMiddleware,
    allow_origins=get_cors_origins(),
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)
app.include_router(testimonies_router)
app.include_router(search_router)

DEMO_PASSWORD = os.getenv("DEMO_PASSWORD")


@app.middleware("http")
async def basic_auth(request: Request, call_next):
    if DEMO_PASSWORD:
        header = request.headers.get("authorization", "")
        password = ""
        if header.startswith("Basic "):
            try:
                decoded = base64.b64decode(header[6:], validate=True).decode()
                password = decoded.partition(":")[2]
            except (ValueError, UnicodeDecodeError):
                pass
        if not secrets.compare_digest(
            password.encode("utf-8"), DEMO_PASSWORD.encode("utf-8")
        ):
            return Response(
                status_code=401,
                headers={"WWW-Authenticate": 'Basic realm="demo"'},
            )
    return await call_next(request)


DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"

if DIST.exists():

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        file_path = (DIST / path).resolve()
        if path and file_path.is_file() and DIST in file_path.parents:
            return FileResponse(file_path)
        return FileResponse(DIST / "index.html")
