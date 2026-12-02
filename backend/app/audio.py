"""등록된 팀 음원 목록과 MP3 재생 응답."""

import json
import os
import sqlite3
from collections.abc import Iterable
from contextlib import closing
from ipaddress import ip_address
from pathlib import Path

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import FileResponse

from .audio_files import resolve_audio_path
from .db import connect

router = APIRouter(prefix="/api/audio", tags=["등록 음원"])
DEFAULT_AUDIO_DIR = Path(__file__).resolve().parents[2] / "data" / "music"


def _is_local(request: Request) -> bool:
    if getattr(request.app.state, "approved_audio_only", False) or getattr(request.state, "approved_audio_only", False):
        return False
    if request.url.hostname not in {"localhost", "127.0.0.1", "::1"} or request.client is None:
        return False
    try:
        return ip_address(request.client.host).is_loopback
    except ValueError:
        return False


def _audio_root() -> Path:
    return Path(os.environ.get("MOODWAVE_AUDIO_DIR", str(DEFAULT_AUDIO_DIR))).resolve()


def song_audio_urls(
    con: sqlite3.Connection, request: Request, song_ids: Iterable[str], *, verify_digest: bool = True,
) -> dict[str, str]:
    ids = set(song_ids)
    if not ids:
        return {}
    rows = con.execute(
        """SELECT p.song_id, a.audio_id, a.relative_path, p.audio_sha256
           FROM tb_registered_song_profile AS p JOIN tb_audio AS a ON p.audio_id = a.audio_id
           WHERE p.song_id IN (SELECT value FROM json_each(?))
             AND (a.is_public_demo = 1 OR ?)""",
        (json.dumps(sorted(ids)), _is_local(request)),
    )
    root = _audio_root()
    return {
        row["song_id"]: f'/api/audio/{row["audio_id"]}'
        for row in rows
        if resolve_audio_path(
            root, row["relative_path"], row["audio_sha256"] if verify_digest else None,
        ) is not None
    }


@router.get("")
def list_audio(request: Request):
    root = _audio_root()
    with closing(connect()) as con:
        rows = con.execute(
            """SELECT audio_id, title, artist, relative_path, audio_sha256 FROM tb_audio
               WHERE is_public_demo = 1 OR ? ORDER BY audio_id""",
            (_is_local(request),),
        ).fetchall()
    return {"tracks": [
        {"audio_id": row["audio_id"], "title": row["title"], "artist": row["artist"],
         "audio_url": f'/api/audio/{row["audio_id"]}'}
        for row in rows
        if resolve_audio_path(root, row["relative_path"], row["audio_sha256"], use_catalog_cache=True) is not None
    ]}


@router.get("/{audio_id}", response_class=FileResponse)
@router.head("/{audio_id}", response_class=FileResponse, include_in_schema=False)
def stream_audio(audio_id: str, request: Request):
    with closing(connect()) as con:
        row = con.execute(
            """SELECT relative_path, audio_sha256 FROM tb_audio
               WHERE audio_id = ? AND (is_public_demo = 1 OR ?)""",
            (audio_id, _is_local(request)),
        ).fetchone()
    path = resolve_audio_path(_audio_root(), row["relative_path"], row["audio_sha256"]) if row else None
    if path is None:
        raise HTTPException(status_code=404, detail="재생 가능한 음원을 찾을 수 없습니다.")
    # FileResponse가 브라우저 탐색에 필요한 Range 요청을 처리합니다.
    return FileResponse(path, media_type="audio/mpeg", headers={"Cache-Control": "private, no-store"})
