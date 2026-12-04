"""Minihome rewards are issued only when a MoodWave record is finalized."""

import json
from contextlib import closing
from pathlib import Path
from sqlite3 import Connection

from fastapi import APIRouter, Response

from .auth import CurrentUser
from .db import connect, today_kst
from .import_minihome import import_minihome

router = APIRouter(prefix="/api/me/minihome", tags=["미니홈피"])
CATALOG = Path(__file__).with_name("minihome_catalog.json")
PUBLIC = Path(__file__).resolve().parents[2] / "frontend" / "public"
ITEM_KEYS = {
    item["item_id"]: Path(item["image_path"]).stem.removesuffix("-spring")
    for item in json.loads(CATALOG.read_text(encoding="utf-8"))["items"]
}
ITEM_PLACEHOLDERS = ", ".join("?" for _ in ITEM_KEYS)


def register_catalog() -> None:
    import_minihome(CATALOG, assets_dir=PUBLIC, verify_registered_assets=False)


def ensure_catalog(con: Connection) -> None:
    # Some clients initialize or switch databases without running the app lifespan.
    count = con.execute(
        f"SELECT count(*) FROM tb_minihome_item WHERE item_id IN ({ITEM_PLACEHOLDERS})", tuple(ITEM_KEYS),
    ).fetchone()[0]
    if count != len(ITEM_KEYS):
        register_catalog()


def grant_record_reward(con: Connection, record_id: int) -> None:
    record = con.execute(
        "SELECT user_id, record_date FROM tb_record WHERE record_id = ?", (record_id,),
    ).fetchone()
    user_id, reward_date = record["user_id"], record["record_date"]
    month = reward_date[:7]
    if con.execute(
        "SELECT 1 FROM tb_minihome_reward WHERE user_id = ? AND reward_date = ?", (user_id, reward_date),
    ).fetchone():
        return

    plans = con.execute(
        "SELECT item_id, reward_order FROM tb_minihome_month_item WHERE month = ?", (month,),
    ).fetchall()
    planned = {row["item_id"] for row in plans}
    last_order = max((row["reward_order"] for row in plans), default=0)
    missing = [item_id for item_id in ITEM_KEYS if item_id not in planned]
    con.executemany(
        "INSERT INTO tb_minihome_month_item (month, item_id, reward_order) VALUES (?, ?, ?)",
        [(month, item_id, last_order + index) for index, item_id in enumerate(missing, 1)],
    )
    reward = con.execute(
        f"""SELECT plan.item_id FROM tb_minihome_month_item AS plan
            WHERE plan.month = ? AND plan.item_id IN ({ITEM_PLACEHOLDERS}) AND NOT EXISTS (
                SELECT 1 FROM tb_minihome_inventory AS owned
                WHERE owned.user_id = ? AND owned.month = plan.month AND owned.item_id = plan.item_id
            ) ORDER BY random() LIMIT 1""",
        (month, *ITEM_KEYS, user_id),
    ).fetchone()
    if reward is None:
        return
    item_id = reward["item_id"]
    con.execute(
        "INSERT INTO tb_minihome_inventory (user_id, month, item_id) VALUES (?, ?, ?)",
        (user_id, month, item_id),
    )
    con.execute(
        "INSERT INTO tb_minihome_reward (user_id, reward_date, month, item_id) VALUES (?, ?, ?, ?)",
        (user_id, reward_date, month, item_id),
    )


@router.get("")
def read_minihome(user_id: CurrentUser, response: Response):
    response.headers["Cache-Control"] = "no-store"
    with closing(connect()) as con:
        rewards = con.execute(
            """SELECT reward_date, item_id FROM tb_minihome_reward
               WHERE user_id = ? ORDER BY reward_date DESC""",
            (user_id,),
        ).fetchall()
    return {
        "user_id": user_id,
        "today": today_kst(),
        "rewards": [
            {"date": row["reward_date"], "itemId": ITEM_KEYS[row["item_id"]]}
            for row in rewards if row["item_id"] in ITEM_KEYS
        ],
    }
