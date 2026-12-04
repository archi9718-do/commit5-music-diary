"""공개 시연 승인 음원과 플레이어만 제공하는 서버."""

from contextlib import asynccontextmanager, closing
from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from .audio import router
from .db import connect, init_audio_catalog
from .demo_static import add_frontend_art

DEFAULT_FRONTEND_DIR = Path(__file__).resolve().parents[2] / "data" / "audio-demo-dist"


@asynccontextmanager
async def lifespan(app: FastAPI):
    with closing(connect()) as con, con:
        con.execute("BEGIN IMMEDIATE")
        init_audio_catalog(con)
    yield


def create_app(frontend_dir: Path = DEFAULT_FRONTEND_DIR) -> FastAPI:
    index = frontend_dir / "index.html"
    assets = frontend_dir / "assets"
    if not index.is_file() or not assets.is_dir():
        raise RuntimeError(f"음원 전용 프론트를 먼저 빌드해 주세요: {frontend_dir}")
    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)
    # 터널이 루프백에서 연결되더라도 승인된 음원만 제공합니다.
    app.state.approved_audio_only = True
    # 로그인 기능이 없는 공개 시연용이라 승인 음원은 로그인 없이 들을 수 있습니다(본 서비스는 로그인 필요).
    app.state.public_audio = True
    app.include_router(router)

    @app.get("/")
    def audio_player():
        return FileResponse(index, media_type="text/html", headers={"Cache-Control": "no-cache"})

    icon = frontend_dir / "icon.svg"
    if icon.is_file():
        app.add_route("/icon.svg", lambda request: FileResponse(icon, media_type="image/svg+xml"), methods=["GET"])
    # 빌드 폴더 전체를 열지 않고 화면이 쓰는 자산만 제공합니다.
    app.mount("/assets", StaticFiles(directory=assets))
    add_frontend_art(app, frontend_dir)
    return app
