"""12/7 평가 설문. 로그인한 계정마다 답 1벌을 저장하고, 다시 내면 덮어씁니다."""

from contextlib import closing
from datetime import UTC, datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Response
from pydantic import BaseModel, ConfigDict, Field, StrictInt

from .auth import CurrentSession
from .db import connect, utc_timestamp

router = APIRouter(prefix="/api/me", tags=["평가 설문"])
# 1 전혀 아니다 ~ 5 매우 그렇다. "3"·true·3.5 같은 값은 받지 않음
Score = Annotated[StrictInt, Field(ge=1, le=5)]


class SurveyAnswers(BaseModel):
    model_config = ConfigDict(extra="forbid")
    record_method: Literal["글", "녹음", "둘 다"]
    emotion_match: Score
    taste_fit: Score | None = None  # 취향 검사를 안 했으면 비움
    direction_fit: Score
    reason_fit: Score
    mood_change: Score | None = None
    comment: str | None = Field(default=None, max_length=500)


class SurveyResult(SurveyAnswers):
    submitted_at: str


FIELDS = tuple(SurveyAnswers.model_fields)


@router.get("/survey")
def get_survey(session: CurrentSession, response: Response) -> SurveyResult | None:
    with closing(connect()) as con:
        row = con.execute(
            f"SELECT {', '.join(FIELDS)}, submitted_at FROM tb_survey WHERE user_id = ?", (session.user_id,),
        ).fetchone()
    response.headers["Cache-Control"] = "no-store"
    return None if row is None else SurveyResult(**dict(row))


@router.put("/survey")
def save_survey(payload: SurveyAnswers, session: CurrentSession, response: Response) -> SurveyResult:
    submitted_at = utc_timestamp(datetime.now(UTC))
    values = payload.model_dump()
    with closing(connect()) as con, con:
        con.execute(
            f"""INSERT INTO tb_survey (user_id, {', '.join(FIELDS)}, submitted_at)
                VALUES (?, {', '.join('?' for _ in FIELDS)}, ?)
                ON CONFLICT (user_id) DO UPDATE SET
                {', '.join(f'{name} = excluded.{name}' for name in (*FIELDS, 'submitted_at'))}""",
            (session.user_id, *(values[name] for name in FIELDS), submitted_at),
        )
    response.headers["Cache-Control"] = "no-store"
    return SurveyResult(**values, submitted_at=submitted_at)
