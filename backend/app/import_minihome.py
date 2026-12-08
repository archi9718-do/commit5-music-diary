"""미니홈피 아이템·방 규격·월별 지급 목록을 JSON으로 등록합니다."""

import argparse
import json
import sqlite3
from contextlib import closing
from datetime import date
from hashlib import file_digest
from pathlib import Path, PurePosixPath
from typing import Annotated

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    Field,
    JsonValue,
    StringConstraints,
    field_validator,
)

from .db import connect, init_db

PositiveId = Annotated[int, Field(strict=True, ge=1, le=2**63 - 1)]
Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]
SlotKey = Annotated[str, StringConstraints(pattern=r"^[a-z][a-z0-9_]*$")]
Month = Annotated[str, StringConstraints(pattern=r"^[0-9]{4}-(0[1-9]|1[0-2])$")]


def _image_path(value: str) -> str:
    # 경로는 향후 화면·정적 파일 서버에서 사용할 루트 상대 URL입니다.
    if (
        not value.startswith('/') or value.startswith('//')
        or any(char in value for char in ('\\', ':', '?', '#', '%', '\x00'))
        or '..' in value.split('/')
        or PurePosixPath(value).as_posix() != value
        or PurePosixPath(value).suffix.lower() not in {'.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg'}
    ):
        raise ValueError("이미지는 /minihome/items/desk-v1.png 같은 루트 상대 경로로 입력해 주세요.")
    return value


ImagePath = Annotated[Text, AfterValidator(_image_path)]


class ImportModel(BaseModel):
    model_config = ConfigDict(extra='forbid', strict=True)


class Item(ImportModel):
    item_id: PositiveId
    item_type: Text
    name: Text
    image_path: ImagePath
    version: PositiveId = 1
    allowed_slots: list[SlotKey] = Field(min_length=1)
    outdoor: bool = False
    retired: bool = False


class Scene(ImportModel):
    version: PositiveId
    background_image_path: ImagePath | None = None
    slots: dict[SlotKey, dict[str, JsonValue]] = Field(min_length=1)


class MonthlyItem(ImportModel):
    item_id: PositiveId
    reward_order: PositiveId


class MonthlyPlan(ImportModel):
    month: Month
    items: list[MonthlyItem] = Field(min_length=1)

    @field_validator('month')
    @classmethod
    def valid_month(cls, value: str) -> str:
        date.fromisoformat(value + '-01')
        return value


class Manifest(ImportModel):
    items: list[Item] = Field(default_factory=list)
    scenes: list[Scene] = Field(default_factory=list)
    months: list[MonthlyPlan] = Field(default_factory=list)


def _unique(values, label: str) -> None:
    seen = set()
    for value in values:
        if value in seen:
            raise ValueError(f"{label} 중복: {value}")
        seen.add(value)


def _json_object(pairs: list[tuple[str, JsonValue]]) -> dict:
    _unique((key for key, _ in pairs), 'JSON 속성')
    return dict(pairs)


def _read_manifest(path: Path) -> Manifest:
    data = json.loads(path.read_text(encoding='utf-8-sig'), object_pairs_hook=_json_object)
    # json.loads가 허용하는 NaN·Infinity도 DB 등록 전에 거부합니다.
    json.dumps(data, allow_nan=False)
    manifest = Manifest.model_validate(data)
    if not (manifest.items or manifest.scenes or manifest.months):
        raise ValueError("등록할 아이템, 방 규격 또는 월별 지급 목록을 입력해 주세요.")
    _unique((item.item_id for item in manifest.items), '아이템 ID')
    _unique((scene.version for scene in manifest.scenes), '방 규격 버전')
    _unique((plan.month for plan in manifest.months), '지급 월')
    for item in manifest.items:
        _unique(item.allowed_slots, f'아이템 {item.item_id}의 슬롯')
    for plan in manifest.months:
        _unique((item.item_id for item in plan.items), f'{plan.month} 아이템 ID')
        _unique((item.reward_order for item in plan.items), f'{plan.month} 지급 순서')
    return manifest


def _register_scene(con: sqlite3.Connection, scene: Scene) -> None:
    existing = con.execute(
        "SELECT background_image_path, slots_json FROM tb_minihome_scene_version WHERE version = ?",
        (scene.version,),
    ).fetchone()
    if existing is not None:
        if existing['background_image_path'] != scene.background_image_path or json.loads(existing['slots_json']) != scene.slots:
            raise ValueError(f"방 규격 {scene.version}번의 내용이 다릅니다. 새 버전을 사용해 주세요.")
        return
    con.execute(
        "INSERT INTO tb_minihome_scene_version (version, background_image_path, slots_json) VALUES (?, ?, ?)",
        (scene.version, scene.background_image_path, json.dumps(scene.slots, ensure_ascii=False, sort_keys=True)),
    )


def _register_item(con: sqlite3.Connection, item: Item, known_slots: set[str]) -> None:
    missing = set(item.allowed_slots) - known_slots
    if missing:
        raise ValueError(f"아이템 {item.item_id}의 슬롯이 등록된 방 규격에 없습니다: {', '.join(sorted(missing))}")
    base = con.execute("SELECT item_type FROM tb_item WHERE item_id = ?", (item.item_id,)).fetchone()
    if base is not None and base['item_type'] != item.item_type:
        raise ValueError(f"아이템 {item.item_id}의 기존 종류와 다릅니다.")
    profile = con.execute("SELECT 1 FROM tb_minihome_item WHERE item_id = ?", (item.item_id,)).fetchone()
    if profile is None:
        if base is not None:
            raise ValueError(f"아이템 {item.item_id}는 기존 일반 품목의 ID입니다. 새 ID를 사용해 주세요.")
        if item.version != 1:
            raise ValueError(f"새 아이템 {item.item_id}는 버전 1부터 등록해 주세요.")
        con.execute(
            "INSERT INTO tb_item (item_id, item_type) VALUES (?, ?)",
            (item.item_id, item.item_type),
        )
        # 첫 버전은 기존 DB 트리거가 함께 등록합니다.
        con.execute(
            "INSERT INTO tb_minihome_item (item_id, name, image_path) VALUES (?, ?, ?)",
            (item.item_id, item.name, item.image_path),
        )
    else:
        version = con.execute(
            "SELECT name, image_path FROM tb_minihome_item_version WHERE item_id = ? AND version = ?",
            (item.item_id, item.version),
        ).fetchone()
        latest = con.execute(
            "SELECT max(version) FROM tb_minihome_item_version WHERE item_id = ?", (item.item_id,),
        ).fetchone()[0]
        if version is not None:
            if (version['name'], version['image_path']) != (item.name, item.image_path):
                raise ValueError(f"아이템 {item.item_id}의 버전 {item.version} 내용이 다릅니다. 새 버전을 사용해 주세요.")
        else:
            if item.version <= latest:
                raise ValueError(f"아이템 {item.item_id}는 최신 버전 {latest}보다 큰 번호를 사용해 주세요.")
            con.execute(
                "INSERT INTO tb_minihome_item_version (item_id, version, name, image_path) VALUES (?, ?, ?, ?)",
                (item.item_id, item.version, item.name, item.image_path),
            )
            con.execute(
                "UPDATE tb_minihome_item SET name = ?, image_path = ? WHERE item_id = ?",
                (item.name, item.image_path, item.item_id),
            )
    # 기존 슬롯은 과거 방이 참조할 수 있어 유지하고 새 허용 슬롯을 추가합니다.
    con.executemany(
        "INSERT INTO tb_minihome_item_slot (item_id, slot_key) VALUES (?, ?) ON CONFLICT DO NOTHING",
        [(item.item_id, key) for key in item.allowed_slots],
    )


def _register_plan(con: sqlite3.Connection, plan: MonthlyPlan) -> None:
    for item in plan.items:
        if con.execute("SELECT 1 FROM tb_minihome_item WHERE item_id = ?", (item.item_id,)).fetchone() is None:
            raise ValueError(f"{plan.month}의 아이템 {item.item_id}가 등록되지 않았습니다.")
        existing = con.execute(
            "SELECT reward_order FROM tb_minihome_month_item WHERE month = ? AND item_id = ?",
            (plan.month, item.item_id),
        ).fetchone()
        if existing is not None:
            if existing['reward_order'] != item.reward_order:
                raise ValueError(f"{plan.month}의 아이템 {item.item_id} 지급 순서가 기존 목록과 다릅니다.")
            continue
        # 같은 달의 다른 아이템이 이미 쓰는 순서면 DB 제약 오류(영어) 대신 안내합니다.
        taken = con.execute(
            "SELECT item_id FROM tb_minihome_month_item WHERE month = ? AND reward_order = ?",
            (plan.month, item.reward_order),
        ).fetchone()
        if taken is not None:
            raise ValueError(
                f"{plan.month}의 지급 순서 {item.reward_order}번은 이미 아이템 {taken['item_id']}에 쓰이고 있습니다. "
                "다른 순서를 사용해 주세요."
            )
        con.execute(
            "INSERT INTO tb_minihome_month_item (month, item_id, reward_order) VALUES (?, ?, ?)",
            (plan.month, item.item_id, item.reward_order),
        )


def _image_hashes(root: Path, images: set[str]) -> dict[str, str]:
    hashes = {}
    for image in sorted(images):
        path = (root / image.lstrip('/')).resolve(strict=True)
        if not path.is_relative_to(root) or not path.is_file():
            raise ValueError(f"이미지 경로가 지정한 폴더 안의 파일이 아닙니다: {image}")
        with path.open('rb') as stream:
            hashes[image] = file_digest(stream, 'sha256').hexdigest()
    return hashes


def _register_assets(con: sqlite3.Connection, hashes: dict[str, str]) -> None:
    for image, digest in hashes.items():
        existing = con.execute("SELECT sha256 FROM tb_minihome_asset WHERE image_path = ?", (image,)).fetchone()
        if existing is not None:
            if existing['sha256'] != digest:
                raise ValueError(f"이미지 파일의 해시가 다릅니다: {image}. 새 이미지 경로와 버전을 사용해 주세요.")
            continue
        con.execute("INSERT INTO tb_minihome_asset (image_path, sha256) VALUES (?, ?)", (image, digest))


def import_minihome(
    manifest_path: Path, *, assets_dir: Path | None = None, verify_registered_assets: bool = True,
) -> dict[str, int]:
    manifest = _read_manifest(manifest_path)
    images = {item.image_path for item in manifest.items}
    images.update(scene.background_image_path for scene in manifest.scenes if scene.background_image_path)
    root = None
    hashes = {}
    if images and assets_dir is None:
        raise ValueError("이미지를 등록할 때는 해시 검증을 위해 --assets-dir를 지정해 주세요.")
    if assets_dir is not None:
        root = assets_dir.resolve(strict=True)
        if not root.is_dir():
            raise ValueError("이미지 파일의 공개 경로 기준 폴더를 지정해 주세요.")
        hashes = _image_hashes(root, images)

    init_db()
    with closing(connect()) as con, con:
        con.execute("BEGIN IMMEDIATE")
        if root is not None and verify_registered_assets:
            # 새 버전만 가져올 때도 과거 경로의 파일 변조·누락을 함께 확인합니다.
            registered_images = {row['image_path'] for row in con.execute('SELECT image_path FROM tb_minihome_asset')}
            hashes.update(_image_hashes(root, registered_images - images))
            images.update(registered_images)
        _register_assets(con, hashes)
        for scene in manifest.scenes:
            _register_scene(con, scene)
        known_slots = set()
        for row in con.execute("SELECT slots_json FROM tb_minihome_scene_version"):
            known_slots.update(json.loads(row['slots_json']))
        for item in manifest.items:
            _register_item(con, item, known_slots)
        for plan in manifest.months:
            _register_plan(con, plan)
        # 등록 도중 파일이 바뀐 경우에도 이번 DB 변경을 함께 취소합니다.
        if root is not None and _image_hashes(root, images) != hashes:
            raise ValueError("등록 도중 이미지 파일이 변경됐습니다. 파일을 확인한 뒤 다시 등록해 주세요.")
    return {
        'items': len(manifest.items), 'scenes': len(manifest.scenes),
        'monthly_items': sum(len(plan.items) for plan in manifest.months),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('manifest', type=Path, help='아이템·방 규격·월별 지급 목록 JSON')
    parser.add_argument('--assets-dir', type=Path, help='지정하면 기존 이미지 전체 검증. 이미지 등록 시 필수인 공개 경로 기준 폴더')
    args = parser.parse_args()
    try:
        result = import_minihome(args.manifest, assets_dir=args.assets_dir)
    except (OSError, ValueError, sqlite3.Error) as exc:
        parser.exit(1, f"미니홈피 등록 실패: {exc}\n")
    print(f"아이템 {result['items']}개, 방 규격 {result['scenes']}개, 월별 지급 항목 {result['monthly_items']}개를 확인·등록했습니다.")


if __name__ == '__main__':
    main()
