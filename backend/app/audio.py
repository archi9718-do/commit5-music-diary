"""등록된 팀 음원 목록과 MP3 재생 응답.

등록 음원은 상용 곡이라 로그인한 사용자만 듣습니다. `<audio src>`는 Authorization 헤더를 보낼 수 없으므로,
API가 음원 주소를 줄 때 그 사용자의 세션으로 서명(`?u=사용자&sig=서명`)을 붙이고, 재생 요청은 서명을 확인합니다.
서명은 세션이 살아 있는 동안만 맞습니다. 로그아웃·만료·다시 로그인·탈퇴하면 예전 주소는 403이 됩니다.
"""

import hashlib
import hmac
import json
import os
import sqlite3
from collections.abc import Iterable
from contextlib import closing
from datetime import datetime, timezone
from ipaddress import ip_address
from pathlib import Path
from typing import Annotated
from urllib.parse import urlencode

from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.responses import FileResponse

from .audio_files import resolve_audio_path
from .auth import BearerCredentials, Session, current_session
from .db import connect, utc_timestamp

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


def _is_public_server(request: Request) -> bool:
    """로그인 기능이 없는 공개 시연 서버(audio_demo): 승인 음원만 주므로 로그인을 묻지 않습니다."""
    return getattr(request.app.state, "public_audio", False)


def _signature(token_hash: str, audio_id: str) -> str:
    return hmac.new(token_hash.encode(), audio_id.encode(), hashlib.sha256).hexdigest()


def audio_url(audio_id: str, session: Session | None) -> str:
    """재생 주소. 세션이 있으면 그 세션으로 서명을 붙입니다(공개 시연 서버는 세션 없이 그대로)."""
    url = f"/api/audio/{audio_id}"
    if session is None:
        return url
    return f"{url}?{urlencode({'u': session.user_id, 'sig': _signature(session.token_hash, audio_id)})}"


def _signed_by_live_session(con: sqlite3.Connection, audio_id: str, user_id: int | None, sig: str | None) -> bool:
    if user_id is None or not sig:
        return False
    row = con.execute(
        "SELECT token_hash FROM tb_session WHERE user_id = ? AND expires_at > ?",
        (user_id, utc_timestamp(datetime.now(timezone.utc))),
    ).fetchone()
    return row is not None and hmac.compare_digest(_signature(row["token_hash"], audio_id), sig)


def _audio_root() -> Path:
    return Path(os.environ.get("MOODWAVE_AUDIO_DIR", str(DEFAULT_AUDIO_DIR))).resolve()


def song_audio_urls(
    con: sqlite3.Connection, request: Request, song_ids: Iterable[str], session: Session, *, verify_digest: bool = True,
) -> dict[str, str]:
    ids = set(song_ids)
    if not ids:
        return {}
    # 분류 결과가 있는 곡은 그 음원·해시로, 없는 등록곡(감정별 LP 기본곡 중 분노·불안 폴더 곡 등)은
    # 곡 ID와 같은 음원 ID의 등록 해시로 찾습니다.
    rows = con.execute(
        """SELECT ids.value AS song_id, a.audio_id, a.relative_path,
                  COALESCE(p.audio_sha256, a.audio_sha256) AS audio_sha256
           FROM json_each(?) AS ids
           LEFT JOIN tb_registered_song_profile AS p ON p.song_id = ids.value
           JOIN tb_audio AS a ON a.audio_id = COALESCE(p.audio_id, ids.value)
           WHERE a.is_public_demo = 1 OR ?""",
        (json.dumps(sorted(ids)), _is_local(request)),
    )
    root = _audio_root()
    return {
        row["song_id"]: audio_url(row["audio_id"], session)
        for row in rows
        if resolve_audio_path(
            root, row["relative_path"], row["audio_sha256"] if verify_digest else None,
        ) is not None
    }


@router.get("")
def list_audio(request: Request, credentials: BearerCredentials):
    # 공개 시연 서버가 아니면 로그인해야 목록과 재생 주소를 받습니다.
    session = None if _is_public_server(request) else current_session(credentials)
    root = _audio_root()
    with closing(connect()) as con:
        rows = con.execute(
            """SELECT audio_id, title, artist, relative_path, audio_sha256 FROM tb_audio
               WHERE is_public_demo = 1 OR ? ORDER BY audio_id""",
            (_is_local(request),),
        ).fetchall()
    return {"tracks": [
        {"audio_id": row["audio_id"], "title": row["title"], "artist": row["artist"],
         "audio_url": audio_url(row["audio_id"], session)}
        for row in rows
        if resolve_audio_path(root, row["relative_path"], row["audio_sha256"], use_catalog_cache=True) is not None
    ]}


@router.get("/{audio_id}", response_class=FileResponse)
@router.head("/{audio_id}", response_class=FileResponse, include_in_schema=False)
def stream_audio(
    audio_id: str, request: Request,
    u: Annotated[int | None, Query(gt=0)] = None, sig: Annotated[str | None, Query(max_length=128)] = None,
):
    with closing(connect()) as con:
        if not _is_public_server(request):
            if u is None or not sig:
                raise HTTPException(status_code=401, detail="로그인이 필요합니다.")
            if not _signed_by_live_session(con, audio_id, u, sig):
                raise HTTPException(status_code=403, detail="음원 주소가 만료되었습니다. 다시 로그인해 주세요.")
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
