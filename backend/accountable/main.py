import json
import os
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from pathlib import Path
from urllib.parse import unquote

from fastapi import Depends, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse, Response

from accountable import auth, cli, db
from accountable.crm import schemas
from accountable.crm.routers import activities, contacts, dashboard, deals, meta, organizations, search
from accountable.settings import get_settings

ROOT = Path(__file__).resolve().parents[2]
DIST = ROOT / "frontend" / "dist"
API_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncGenerator[None]:
    db.prepare_database(cli.fill_sample)
    yield
    db.dispose()


app = FastAPI(title="Accountable", docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)


def _allowed_hosts() -> set[str]:
    hosts = {"localhost", "127.0.0.1"}
    render = os.environ.get("RENDER_EXTERNAL_HOSTNAME", "").strip().lower()
    if render:
        hosts.add(render)
    extra = os.environ.get("ACCOUNTABLE_ALLOWED_HOSTS", "")
    hosts.update(host.strip().lower() for host in extra.split(",") if host.strip())
    return hosts


def _hostname(header: str) -> str:
    value = header.strip().lower()
    if value.startswith("["):
        return value[1:].split("]", 1)[0]
    return value.split(":", 1)[0]


@app.middleware("http")
async def trusted_host(request: Request, call_next):
    host = _hostname(request.headers.get("host", ""))
    if host not in _allowed_hosts():
        return JSONResponse({"detail": "Invalid host header"}, status_code=400)
    return await call_next(request)


@app.middleware("http")
async def json_only(request: Request, call_next):
    if request.method in ("POST", "PUT", "PATCH"):
        content_type = request.headers.get("content-type", "").split(";")[0].strip().lower()
        if content_type != "application/json":
            return JSONResponse({"detail": "Send JSON."}, status_code=415)
    return await call_next(request)


@app.exception_handler(RequestValidationError)
async def invalid_request(request: Request, error: RequestValidationError):
    fields = schemas.field_messages(error.errors())
    return JSONResponse({"detail": "Check the form.", "fields": fields}, status_code=422)


@app.exception_handler(schemas.FieldError)
async def invalid_field(request: Request, error: schemas.FieldError):
    return JSONResponse({"detail": "Check the form.", "fields": error.fields}, status_code=422)


@app.exception_handler(Exception)
async def unexpected_error(request: Request, error: Exception):
    # Always JSON, so the frontend can tell this from the proxy's empty reply
    # when the backend isn't there at all.
    return JSONResponse({"detail": "Something went wrong."}, status_code=500)


@app.get("/config.js")
def config_script() -> Response:
    settings = get_settings()
    values = {
        "supabaseUrl": settings.supabase_url,
        "supabasePublishableKey": settings.supabase_publishable_key,
        "testAuth": settings.test_auth,
    }
    if settings.test_auth:
        values["testToken"] = settings.test_token
    body = f"window.AccountableConfig = {json.dumps(values)};\n"
    return Response(body, media_type="application/javascript", headers={"Cache-Control": "no-store"})


protected = [Depends(auth.current_user)]
for router in (meta, search, organizations, contacts, deals, activities, dashboard):
    app.include_router(router.router, prefix="/api", dependencies=protected)


def _not_found() -> JSONResponse:
    return JSONResponse({"detail": "Not Found"}, status_code=404)


@app.api_route("/api/{rest:path}", methods=API_METHODS, include_in_schema=False, dependencies=protected)
def unknown_api(rest: str) -> JSONResponse:
    return _not_found()


def _unsafe_path(request: Request, path: str) -> bool:
    raw = request.scope.get("raw_path", b"").decode("latin1")
    for value in (path, raw, unquote(path), unquote(raw), unquote(unquote(path)), unquote(unquote(raw))):
        normalized = value.replace("\\", "/")
        if "\x00" in normalized:
            return True
        if any(part == ".." for part in normalized.split("/")):
            return True
    return False


def _spa_shell() -> Response:
    index = (DIST / "index.html").resolve()
    if not index.is_file() or not index.is_relative_to(DIST.resolve()):
        return _not_found()
    return FileResponse(index)


@app.api_route("/{path:path}", methods=["GET", "HEAD"], include_in_schema=False)
def frontend(path: str, request: Request) -> Response:
    if path == "api" or path.startswith("api/") or path in ("docs", "redoc"):
        return _not_found()
    if _unsafe_path(request, path):
        return _not_found()

    dist = DIST.resolve()
    requested = path or "index.html"
    candidate = (dist / requested).resolve()
    if not candidate.is_relative_to(dist):
        return _not_found()
    if candidate.is_file():
        return FileResponse(candidate)

    name = Path(requested).name
    if Path(requested).suffix or name.startswith("."):
        return _not_found()
    return _spa_shell()
