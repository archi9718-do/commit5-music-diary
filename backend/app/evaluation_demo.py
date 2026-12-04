"""ngrok 평가 링크에서 전체 화면과 승인 음원 API를 제공합니다."""

import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse, PlainTextResponse
from fastapi.staticfiles import StaticFiles
from starlette.datastructures import MutableHeaders
from starlette.types import Receive, Scope, Send
from starlette.websockets import WebSocketClose

from .demo_static import add_frontend_art
from .main import app as api_app

DEFAULT_FRONTEND_DIR = Path(__file__).resolve().parents[2] / "data" / "evaluation-demo-dist"


@asynccontextmanager
async def lifespan(_app: FastAPI):
    async with api_app.router.lifespan_context(api_app):
        yield


async def evaluation_api(scope: Scope, receive: Receive, send: Send) -> None:
    if scope["type"] == "websocket":
        await WebSocketClose()(scope, receive, send)
        return
    if not (scope["path"] == "/health" or scope["path"].startswith("/api/")):
        await PlainTextResponse("Not Found", status_code=404)(scope, receive, send)
        return

    api_scope = {
        **scope,
        "headers": list(scope["headers"]),
        "state": {**scope.get("state", {}), "approved_audio_only": True},
    }
    headers = MutableHeaders(scope=api_scope)
    token = headers.get("x-moodwave-session")
    if token:
        # 외부 Authorization은 ngrok에서 처리하고, 앱에는 기존 Bearer 형식을 넘깁니다.
        headers["authorization"] = f"Bearer {token}"
        del headers["x-moodwave-session"]
    await api_app(api_scope, receive, send)


def create_app(frontend_dir: Path | None = None) -> FastAPI:
    db_path = os.environ.get("MOODWAVE_DB_PATH")
    if not db_path or not Path(db_path).is_file():
        raise RuntimeError("MOODWAVE_DB_PATH에 준비된 평가용 SQLite DB를 지정해 주세요.")

    dist = frontend_dir or Path(os.environ.get("MOODWAVE_EVALUATION_FRONTEND_DIR", str(DEFAULT_FRONTEND_DIR)))
    index, assets, audio, icon = (dist / name for name in ("index.html", "assets", "audio", "icon.svg"))
    if not index.is_file() or not assets.is_dir() or not audio.is_dir() or not icon.is_file():
        raise RuntimeError(f"전체 평가용 프론트를 먼저 빌드해 주세요: {dist}")

    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)

    @app.get("/")
    def evaluation_home():
        return FileResponse(index, media_type="text/html", headers={"Cache-Control": "no-cache"})

    @app.get("/icon.svg")
    def evaluation_icon():
        return FileResponse(icon, media_type="image/svg+xml")

    app.mount("/assets", StaticFiles(directory=assets))
    app.mount("/audio", StaticFiles(directory=audio))
    if (dist / "minihome").is_dir():
        app.mount("/minihome", StaticFiles(directory=dist / "minihome", html=True))
    add_frontend_art(app, dist)
    app.mount("/", evaluation_api)
    return app
