"""시연 서버가 빌드 폴더 전체를 열지 않고, 화면 그림과 앱 아이콘만 추가로 제공하도록 돕습니다."""

from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

APP_ICONS = ("favicon-32.png", "icon-192.png", "icon-512.png", "apple-touch-icon.png")


def _png(path: Path):
    def serve():
        return FileResponse(path, media_type="image/png")
    return serve


def add_frontend_art(app: FastAPI, dist: Path) -> None:
    """빌드 폴더의 images/ 와 정해진 앱 아이콘 PNG만 연다. 다른 파일은 계속 닫아 둔다."""
    for name in APP_ICONS:
        if (dist / name).is_file():
            app.add_api_route(f"/{name}", _png(dist / name), methods=["GET"], include_in_schema=False)
    manifest = dist / "manifest.webmanifest"
    if manifest.is_file():
        app.add_api_route(
            "/manifest.webmanifest",
            lambda: FileResponse(manifest, media_type="application/manifest+json"),
            methods=["GET"],
            include_in_schema=False,
        )
    if (dist / "images").is_dir():
        app.mount("/images", StaticFiles(directory=dist / "images"))
