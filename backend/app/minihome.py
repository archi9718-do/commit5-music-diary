"""미니홈피: 기록을 최종 저장한 날마다 아이템 하나를 주고, 사용자별 방 배치를 저장합니다."""

import json
import logging
import random
import sqlite3
from contextlib import closing
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, HTTPException, Response
from fastapi import Path as PathParam
from pydantic import BaseModel, ConfigDict, Field

from . import db
from .auth import CurrentUser
from .import_minihome import import_minihome

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/me/minihome", tags=["미니홈피"])
CATALOG = Path(__file__).with_name("minihome_catalog.json")
PUBLIC = Path(__file__).resolve().parents[2] / "frontend" / "public"
_CATALOG_ITEMS = json.loads(CATALOG.read_text(encoding="utf-8"))["items"]
# DB 아이템 번호 → 화면 아이템 이름(예: 66001 → "bed"). 이미지 파일은 이름-계절.png입니다.
ITEM_KEYS = {item["item_id"]: Path(item["image_path"]).stem.removesuffix("-spring") for item in _CATALOG_ITEMS}
ITEM_NAMES = {item["item_id"]: item["name"] for item in _CATALOG_ITEMS}  # 보상 안내에 쓰는 한글 이름
ITEM_IDS = {key: item_id for item_id, key in ITEM_KEYS.items()}
ITEM_PLACEHOLDERS = ", ".join("?" for _ in ITEM_KEYS)
REWARD_ITEM_IDS = tuple(
    item["item_id"] for item in _CATALOG_ITEMS
    if not item.get("outdoor", False) and not item.get("retired", False)
)
REWARD_PLACEHOLDERS = ", ".join("?" for _ in REWARD_ITEM_IDS)
MONTH_PATTERN = r"^\d{4}-(0[1-9]|1[0-2])$"
# 보상은 그 달에 아직 받지 않은 실내 아이템 중에서 무작위로 고릅니다.
REWARD_RNG = random.Random()
# 등록에 실패한 DB 경로: 기록을 저장할 때마다 전체 이미지의 해시를 다시 계산하지 않도록 기억합니다.
_failed_databases: set[str] = set()


def register_catalog() -> bool:
    """아이템 목록을 DB에 등록합니다. 실패해도 서버와 기록 저장은 계속되고 보상만 멈춥니다."""
    path = str(db.database_path())
    try:
        import_minihome(CATALOG, assets_dir=PUBLIC, verify_registered_assets=False)
    except (ValueError, OSError, sqlite3.Error) as error:
        _failed_databases.add(path)
        logger.warning(
            "미니홈피 아이템을 등록하지 못해 보상 지급을 멈춥니다. 기록 저장은 그대로 됩니다. "
            "이미지를 바꿨다면 새 파일 이름으로 저장하고 minihome_catalog.json의 경로를 바꿔 주세요. 원인: %s",
            error,
        )
        return False
    _failed_databases.discard(path)
    return True


def ensure_catalog(con: sqlite3.Connection) -> bool:
    """서버 시작 과정을 거치지 않고 DB가 바뀐 경우에도 아이템 목록이 있는지 확인합니다."""
    count = con.execute(
        f"SELECT count(*) FROM tb_minihome_item WHERE item_id IN ({ITEM_PLACEHOLDERS})", tuple(ITEM_KEYS),
    ).fetchone()[0]
    if count == len(ITEM_KEYS):
        return True
    if str(db.database_path()) in _failed_databases:
        return False
    return register_catalog()


def grant_record_reward(con: sqlite3.Connection, record_id: int) -> None:
    """기록 날짜(한국 날짜)마다 한 번, 그 달에 아직 없는 아이템 하나를 무작위로 줍니다."""
    record = con.execute(
        "SELECT user_id, record_date FROM tb_record WHERE record_id = ?", (record_id,),
    ).fetchone()
    user_id, reward_date = record["user_id"], record["record_date"]
    month = reward_date[:7]
    if con.execute(
        "SELECT 1 FROM tb_minihome_reward WHERE user_id = ? AND reward_date = ?", (user_id, reward_date),
    ).fetchone():
        return

    choices = [row["item_id"] for row in con.execute(
        f"""SELECT item.item_id FROM tb_minihome_item AS item
            WHERE item.item_id IN ({REWARD_PLACEHOLDERS}) AND NOT EXISTS (
                SELECT 1 FROM tb_minihome_inventory AS owned
                WHERE owned.user_id = ? AND owned.month = ? AND owned.item_id = item.item_id
            ) ORDER BY item.item_id""",
        (*REWARD_ITEM_IDS, user_id, month),
    )]
    if not choices:
        return
    item_id = REWARD_RNG.choice(choices)
    # 보유 표가 (달, 아이템)을 참조하므로 그 달 목록에 없으면 마지막 순서 뒤에 붙입니다.
    con.execute(
        """INSERT INTO tb_minihome_month_item (month, item_id, reward_order)
           SELECT ?, ?, coalesce(max(reward_order), 0) + 1 FROM tb_minihome_month_item WHERE month = ?
           AND NOT EXISTS (SELECT 1 FROM tb_minihome_month_item WHERE month = ? AND item_id = ?)""",
        (month, item_id, month, month, item_id),
    )
    con.execute(
        "INSERT INTO tb_minihome_inventory (user_id, month, item_id) VALUES (?, ?, ?)",
        (user_id, month, item_id),
    )
    con.execute(
        "INSERT INTO tb_minihome_reward (user_id, reward_date, month, item_id) VALUES (?, ?, ?, ?)",
        (user_id, reward_date, month, item_id),
    )


class RoomPlacement(BaseModel):
    model_config = ConfigDict(extra="forbid")
    itemId: str = Field(pattern=r"^[a-z0-9-]+$", max_length=40)
    x: float = Field(ge=0, le=100)
    y: float = Field(ge=0, le=100)
    flipped: bool = Field(default=False, strict=True)
    direction: int = Field(default=0, strict=True, ge=0, le=3)
    layer: int = Field(default=0, strict=True, ge=-1000, le=1000)


class RoomSave(BaseModel):
    model_config = ConfigDict(extra="forbid")
    placements: list[RoomPlacement] = Field(max_length=len(ITEM_KEYS))
    placementComplete: bool = False


def _read_rooms(con: sqlite3.Connection, user_id: int, month: str | None = None) -> list[dict]:
    where, args = ("AND state.month = ?", (user_id, month)) if month else ("", (user_id,))
    rooms = {
        row["month"]: {"month": row["month"], "placementComplete": bool(row["placement_complete"]), "placements": []}
        for row in con.execute(
            f"SELECT month, placement_complete FROM tb_minihome_room_state AS state WHERE user_id = ? {where} "
            "ORDER BY month DESC",
            args,
        )
    }
    for row in con.execute(
        f"""SELECT item.month, item.item_id, item.x, item.y, item.flipped, item.direction, item.layer FROM tb_minihome_room_item AS item
            JOIN tb_minihome_room_state AS state ON state.user_id = item.user_id AND state.month = item.month
            WHERE item.user_id = ? {where} ORDER BY item.month, item.sort_order""",
        args,
    ):
        if row["item_id"] in ITEM_KEYS:
            placement = {"itemId": ITEM_KEYS[row["item_id"]], "x": row["x"], "y": row["y"]}
            if row["flipped"]:
                placement["flipped"] = True
            if row["direction"]:
                placement["direction"] = row["direction"]
            if row["layer"]:
                placement["layer"] = row["layer"]
            rooms[row["month"]]["placements"].append(placement)
    return list(rooms.values())


@router.get("")
def read_minihome(user_id: CurrentUser, response: Response):
    response.headers["Cache-Control"] = "no-store"
    with closing(db.connect()) as con:
        rewards = con.execute(
            """SELECT reward_date, item_id FROM tb_minihome_reward
               WHERE user_id = ? ORDER BY reward_date DESC""",
            (user_id,),
        ).fetchall()
        rooms = _read_rooms(con, user_id)
    return {
        "today": db.today_kst(),
        "rewards": [
            {"date": row["reward_date"], "itemId": ITEM_KEYS[row["item_id"]], "name": ITEM_NAMES[row["item_id"]]}
            for row in rewards if row["item_id"] in ITEM_KEYS
        ],
        "rooms": rooms,
    }


@router.get("/record-months")
def read_record_months(user_id: CurrentUser, response: Response):
    """기록을 저장한 달과 달마다 저장한 기록 수(방 기록 목록용). 기록 본문은 보내지 않습니다."""
    response.headers["Cache-Control"] = "no-store"
    with closing(db.connect()) as con:
        rows = con.execute(
            """SELECT substr(r.record_date, 1, 7) AS month, count(*) AS count
               FROM tb_record AS r JOIN tb_saved_record AS s ON s.record_id = r.record_id
               WHERE r.user_id = ? AND r.saved_at IS NOT NULL
               GROUP BY month ORDER BY month DESC""",
            (user_id,),
        ).fetchall()
    return {"months": [{"month": row["month"], "count": row["count"]} for row in rows]}


@router.put("/rooms/{month}")
def save_room(
    payload: RoomSave, user_id: CurrentUser, response: Response,
    month: Annotated[str, PathParam(pattern=MONTH_PATTERN)],
):
    """이번 달 방 배치를 통째로 바꿉니다. 지난 달 방은 보관용이라 바꿀 수 없습니다."""
    response.headers["Cache-Control"] = "no-store"
    if month != db.today_kst()[:7]:
        raise HTTPException(status_code=409, detail="지난 달 방은 바꿀 수 없어요.")
    item_ids = []
    for placement in payload.placements:
        item_id = ITEM_IDS.get(placement.itemId)
        if item_id is None:
            raise HTTPException(status_code=422, detail=f"알 수 없는 아이템입니다: {placement.itemId}")
        if item_id in item_ids:
            raise HTTPException(status_code=422, detail=f"같은 아이템을 두 번 놓을 수 없습니다: {placement.itemId}")
        item_ids.append(item_id)

    with closing(db.connect()) as con, con:
        con.execute("BEGIN IMMEDIATE")
        owned = {row["item_id"] for row in con.execute(
            "SELECT item_id FROM tb_minihome_inventory WHERE user_id = ? AND month = ?", (user_id, month),
        )}
        if not owned.issuperset(item_ids):
            raise HTTPException(status_code=409, detail="받지 않은 아이템은 방에 놓을 수 없어요.")
        con.execute(
            """INSERT INTO tb_minihome_room_state (user_id, month, placement_complete) VALUES (?, ?, ?)
               ON CONFLICT (user_id, month) DO UPDATE
               SET placement_complete = excluded.placement_complete, updated_at = CURRENT_TIMESTAMP""",
            (user_id, month, int(payload.placementComplete and bool(item_ids))),
        )
        con.execute("DELETE FROM tb_minihome_room_item WHERE user_id = ? AND month = ?", (user_id, month))
        con.executemany(
            """INSERT INTO tb_minihome_room_item (user_id, month, item_id, x, y, flipped, direction, layer, sort_order)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            [(user_id, month, item_id, placement.x, placement.y, int(placement.flipped), placement.direction,
              placement.layer, order)
             for order, (item_id, placement) in enumerate(zip(item_ids, payload.placements, strict=True))],
        )
        return _read_rooms(con, user_id, month)[0]
