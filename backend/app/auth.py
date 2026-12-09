"""가입·로그인과 계정당 한 개의 서버 세션."""

import hashlib
import hmac
import math
import secrets
from collections import OrderedDict
from contextlib import closing
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from threading import BoundedSemaphore, Lock
from time import monotonic
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.routing import APIRoute
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field, SecretStr

from .db import connect, utc_timestamp

SCRYPT_N = 2**17
SCRYPT_R = 8
SCRYPT_P = 1
SCRYPT_MAXMEM = 256 * 1024 * 1024
SESSION_LIFETIME = timedelta(days=30)
LOGIN_FAILURE_LIMIT = 5
LOGIN_LOCK_SECONDS = 5 * 60
MAX_TRACKED_LOGINS = 4096
_password_slots = BoundedSemaphore(2)
_attempt_lock = Lock()
_attempts: OrderedDict[str, int] = OrderedDict()
_blocked_logins: OrderedDict[str, float] = OrderedDict()
_bearer = HTTPBearer(auto_error=False)


class _AuthRoute(APIRoute):
    def get_route_handler(self):
        handler = super().get_route_handler()

        async def without_credentials_in_errors(request: Request):
            try:
                return await handler(request)
            except RequestValidationError as exc:
                detail = [{key: error[key] for key in ("loc", "msg", "type")} for error in exc.errors()]
                raise HTTPException(status_code=422, detail=detail) from exc

        return without_credentials_in_errors


router = APIRouter(prefix="/api/auth", tags=["로그인"], route_class=_AuthRoute)


class Credentials(BaseModel):
    login_id: str = Field(pattern=r"^[A-Za-z0-9]{4,20}$")
    password: SecretStr = Field(min_length=8, max_length=64)


class Withdrawal(BaseModel):
    password: SecretStr = Field(min_length=1, max_length=64)


class AuthResult(BaseModel):
    token: str
    login_id: str


@dataclass(frozen=True)
class Session:
    user_id: int
    login_id: str
    token_hash: str


def _derive_password(password: str, salt: bytes) -> bytes:
    with _password_slots:
        return hashlib.scrypt(
            password.encode(), salt=salt, n=SCRYPT_N, r=SCRYPT_R, p=SCRYPT_P,
            maxmem=SCRYPT_MAXMEM,
        )


def _hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = _derive_password(password, salt)
    return f"scrypt${SCRYPT_N}${SCRYPT_R}${SCRYPT_P}${salt.hex()}${digest.hex()}"


def _verify_password(password: str, stored: str | None) -> bool:
    # 계정 누락과 저장 형식이 맞지 않는 예전 계정에도 같은 비용으로 응답합니다.
    salt, expected, valid_hash = bytes(16), bytes(64), False
    if stored:
        parts = stored.split("$")
        if len(parts) == 6 and parts[:4] == ["scrypt", str(SCRYPT_N), str(SCRYPT_R), str(SCRYPT_P)]:
            try:
                parsed_salt, parsed_digest = bytes.fromhex(parts[4]), bytes.fromhex(parts[5])
            except ValueError:
                pass
            else:
                if len(parsed_salt) == 16 and len(parsed_digest) == 64:
                    salt, expected, valid_hash = parsed_salt, parsed_digest, True
    matches = hmac.compare_digest(_derive_password(password, salt), expected)
    return valid_hash and matches


def _update_login_attempts(login_id: str, verified: bool | None = None) -> None:
    with _attempt_lock:
        now = monotonic()
        # 잠금은 별도로 두고, 생성 순서대로 만료된 항목만 제거합니다.
        while _blocked_logins and next(iter(_blocked_logins.values())) <= now:
            _blocked_logins.popitem(last=False)
        blocked_until = _blocked_logins.get(login_id)
        if blocked_until is not None:
            raise _locked(blocked_until - now)
        if verified is None:
            return
        if verified:
            _attempts.pop(login_id, None)
            return
        failures = _attempts.get(login_id, 0) + 1
        if failures >= LOGIN_FAILURE_LIMIT:
            _attempts.pop(login_id, None)
            _blocked_logins[login_id] = now + LOGIN_LOCK_SECONDS
            raise _locked(LOGIN_LOCK_SECONDS)
        _attempts[login_id] = failures
        _attempts.move_to_end(login_id)
        if len(_attempts) > MAX_TRACKED_LOGINS:
            _attempts.popitem(last=False)


def _locked(seconds: float) -> HTTPException:
    return HTTPException(
        status_code=429,
        detail="로그인 시도가 너무 많아요. 잠시 후 다시 시도해 주세요.",
        headers={"Retry-After": str(math.ceil(seconds))},
    )


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _new_session(con, user_id: int) -> str:
    token = secrets.token_urlsafe(32)
    now = datetime.now(timezone.utc)
    con.execute(
        """INSERT INTO tb_session (token_hash, user_id, expires_at, created_at)
           VALUES (?, ?, ?, ?)
           ON CONFLICT (user_id) DO UPDATE SET
               token_hash = excluded.token_hash, expires_at = excluded.expires_at,
               created_at = excluded.created_at""",
        (_token_hash(token), user_id, utc_timestamp(now + SESSION_LIFETIME), utc_timestamp(now)),
    )
    return token


BearerCredentials = Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)]


def current_session(credentials: BearerCredentials) -> Session:
    if credentials is not None:
        token_hash = _token_hash(credentials.credentials)
        with closing(connect()) as con:
            row = con.execute(
                """SELECT u.user_id, u.email FROM tb_session AS s
                   JOIN tb_user AS u ON u.user_id = s.user_id
                   WHERE s.token_hash = ? AND s.expires_at > ?""",
                (token_hash, utc_timestamp(datetime.now(timezone.utc))),
            ).fetchone()
        if row is not None:
            return Session(row["user_id"], row["email"], token_hash)
    raise HTTPException(status_code=401, detail="로그인이 필요합니다.", headers={"WWW-Authenticate": "Bearer"})


CurrentSession = Annotated[Session, Depends(current_session)]


def current_user_id(session: CurrentSession) -> int:
    return session.user_id


CurrentUser = Annotated[int, Depends(current_user_id)]


@router.post("/signup", status_code=201)
def signup(payload: Credentials, response: Response) -> AuthResult:
    password_hash = _hash_password(payload.password.get_secret_value())
    with closing(connect()) as con, con:
        user = con.execute(
            """INSERT INTO tb_user (email, password_hash) VALUES (?, ?)
               ON CONFLICT (email) DO NOTHING RETURNING user_id""",
            (payload.login_id, password_hash),
        ).fetchone()
        if user is None:
            raise HTTPException(status_code=409, detail="이미 사용 중인 아이디예요.")
        token = _new_session(con, user["user_id"])
    response.headers["Cache-Control"] = "no-store"
    return AuthResult(token=token, login_id=payload.login_id)


@router.post("/login")
def login(payload: Credentials, response: Response) -> AuthResult:
    _update_login_attempts(payload.login_id)
    with closing(connect()) as con:
        user = con.execute(
            "SELECT user_id, password_hash FROM tb_user WHERE email = ?", (payload.login_id,),
        ).fetchone()
        verified = _verify_password(payload.password.get_secret_value(), user["password_hash"] if user else None)
        _update_login_attempts(payload.login_id, verified)
        if not verified or user is None:
            raise HTTPException(status_code=401, detail="아이디나 비밀번호가 맞지 않아요")
        with con:
            token = _new_session(con, user["user_id"])
    response.headers["Cache-Control"] = "no-store"
    return AuthResult(token=token, login_id=payload.login_id)


@router.post("/withdraw", status_code=204, response_class=Response)
def withdraw(payload: Withdrawal, session: CurrentSession):
    """회원 탈퇴: 비밀번호를 다시 확인한 뒤 계정과 모든 기록·LP·미니홈피·설문·세션을 지웁니다.

    비밀번호가 틀리면 403(세션 만료로 오해하지 않도록 401을 쓰지 않음)이고, 로그인과 같은 횟수 제한을 받습니다.
    """
    _update_login_attempts(session.login_id)
    with closing(connect()) as con:
        row = con.execute("SELECT password_hash FROM tb_user WHERE user_id = ?", (session.user_id,)).fetchone()
        verified = _verify_password(payload.password.get_secret_value(), row["password_hash"] if row else None)
        _update_login_attempts(session.login_id, verified)
        if not verified:
            raise HTTPException(status_code=403, detail="비밀번호가 맞지 않아요.")
        with con:
            con.execute("DELETE FROM tb_user WHERE user_id = ?", (session.user_id,))  # 나머지 표는 ON DELETE CASCADE
    return Response(status_code=204)


@router.post("/logout", status_code=204, response_class=Response)
def logout(session: CurrentSession):
    with closing(connect()) as con, con:
        con.execute("DELETE FROM tb_session WHERE token_hash = ?", (session.token_hash,))
    return Response(status_code=204)
