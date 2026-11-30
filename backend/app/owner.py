"""로그인한 계정이 기록의 주인인지 확인합니다."""

from contextlib import closing
from typing import Annotated

from fastapi import HTTPException
from fastapi import Path as PathParam

from .auth import CurrentUser
from .db import connect, record_owner, today_draft
from .schemas import DraftBaseline


def require_owner(con, record_id: int, user_id: int) -> None:
    """다른 계정의 기록은 404로 돌려줍니다."""
    if record_owner(con, record_id) != user_id:
        raise HTTPException(status_code=404, detail="해당 기록을 찾을 수 없습니다.")


def _stale_draft() -> HTTPException:
    return HTTPException(status_code=409, detail={
        "code": "stale_draft",
        "message": "기록이 바뀌었어요. 현재 기록을 확인한 뒤 다시 시도해 주세요.",
    })


def check_draft_version(current: int, expected: int) -> None:
    if current != expected:
        raise _stale_draft()


def require_unchanged_today_draft(con, user_id: int, expected: DraftBaseline) -> None:
    if today_draft(con, user_id) != expected:
        raise _stale_draft()


def require_draft_version(con, record_id: int, expected: int) -> None:
    record = con.execute(
        "SELECT draft_version FROM tb_record WHERE record_id = ?", (record_id,),
    ).fetchone()
    if record is None:
        raise HTTPException(status_code=404, detail="해당 기록을 찾을 수 없습니다.")
    check_draft_version(record["draft_version"], expected)


def owned_record(record_id: Annotated[int, PathParam(gt=0)], user_id: CurrentUser) -> int:
    """경로의 {record_id}를 FastAPI가 검증한 그 값 그대로 주인 확인 (잘못된 id는 422, 남의 기록은 404).

    11/24 건호 리뷰: 경로 문자열을 따로 해석하면 "+5"처럼 FastAPI는 받는 id에서 확인이 빠졌음.
    """
    with closing(connect()) as con:
        require_owner(con, record_id, user_id)
    return record_id
