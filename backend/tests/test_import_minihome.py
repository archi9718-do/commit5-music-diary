"""미니홈피 등록의 재시도·버전 보존·부분 실패·실행 진입점을 검증합니다."""

import json
import os
import sqlite3
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from hashlib import sha256
from pathlib import Path

import pytest

from app import db
from app.import_minihome import import_minihome


@pytest.fixture
def catalog(monkeypatch, tmp_path):
    monkeypatch.setenv('MOODWAVE_DB_PATH', str(tmp_path / 'catalog.db'))
    path = tmp_path / 'catalog.json'
    source = Path(__file__).parent / 'fixtures' / 'minihome_manifest.json'
    path.write_bytes(source.read_bytes())
    data = json.loads(path.read_text(encoding='utf-8'))
    images = [item['image_path'] for item in data['items']]
    images += [scene['background_image_path'] for scene in data['scenes']]
    images += ['/minihome/items/desk-v2.png', '/minihome/items/changed.png']
    for image in images:
        asset = tmp_path / 'public' / image.lstrip('/')
        asset.parent.mkdir(parents=True, exist_ok=True)
        asset.write_bytes(image.encode('utf-8'))
    return path


def write_catalog(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False), encoding='utf-8-sig')


def register_catalog(path):
    return import_minihome(path, assets_dir=path.parent / 'public')


def test_catalog_import_is_repeatable_without_granting_user_items(catalog):
    for _ in range(2):
        assert register_catalog(catalog) == {'items': 2, 'scenes': 1, 'monthly_items': 6}
    with closing(db.connect()) as con:
        assert con.execute('SELECT count(*) FROM tb_minihome_item').fetchone()[0] == 2
        assert con.execute('SELECT count(*) FROM tb_minihome_item_version').fetchone()[0] == 2
        assert con.execute('SELECT count(*) FROM tb_minihome_month_item').fetchone()[0] == 6
        assert con.execute('SELECT count(*) FROM tb_minihome_inventory').fetchone()[0] == 0
        assert con.execute('SELECT count(*) FROM tb_minihome_room').fetchone()[0] == 0
        assert con.execute('PRAGMA foreign_key_check').fetchall() == []


def test_new_version_and_old_manifest_keep_the_archived_image(catalog):
    register_catalog(catalog)
    original = catalog.read_text(encoding='utf-8')
    with closing(db.connect()) as con, con:
        con.execute("INSERT INTO tb_user (user_id, email, password_hash) VALUES (1, 'archive', 'hash')")
        con.execute("INSERT INTO tb_minihome_inventory (user_id, month, item_id) VALUES (1, '2026-11', 1001)")
        con.execute("INSERT INTO tb_minihome_room (user_id, month, scene_version) VALUES (1, '2026-11', 2)")
        con.execute("INSERT INTO tb_minihome_placement (user_id, month, slot_key, item_id) "
                    "VALUES (1, '2026-11', 'desk', 1001)")
    updated = json.loads(original)
    updated['items'][0].update(version=2, name='새 책상', image_path='/minihome/items/desk-v2.png')
    write_catalog(catalog, updated)
    register_catalog(catalog)
    catalog.write_text(original, encoding='utf-8')
    register_catalog(catalog)
    with closing(db.connect()) as con:
        assert con.execute('SELECT name FROM tb_minihome_item WHERE item_id = 1001').fetchone()[0] == '새 책상'
        assert con.execute(
            """SELECT v.image_path FROM tb_minihome_placement p
               JOIN tb_minihome_item_version v ON v.item_id = p.item_id AND v.version = p.item_version"""
        ).fetchone()[0] == '/minihome/items/desk-v1.png'


@pytest.mark.parametrize('target', ['item', 'scene', 'order'])
def test_conflicting_reregistration_is_rejected(catalog, target):
    register_catalog(catalog)
    data = json.loads(catalog.read_text(encoding='utf-8'))
    if target == 'item':
        data['items'][0]['image_path'] = '/minihome/items/changed.png'
    elif target == 'scene':
        data['scenes'][0]['slots']['desk']['x'] = 0.8
    else:
        data['months'][0]['items'][0]['reward_order'] = 3
    write_catalog(catalog, data)
    with pytest.raises(ValueError, match='다릅니다'):
        register_catalog(catalog)


def test_last_plan_error_rolls_back_all_new_catalog_data(catalog):
    register_catalog(catalog)
    data = json.loads(catalog.read_text(encoding='utf-8'))
    data['scenes'][0]['version'] = 3
    data['items'][0]['item_id'] = 1003
    data['months'][-1]['items'].append({'item_id': 9999, 'reward_order': 3})
    write_catalog(catalog, data)
    with pytest.raises(ValueError, match='9999'):
        register_catalog(catalog)
    with closing(db.connect()) as con:
        assert not con.execute('SELECT 1 FROM tb_item WHERE item_id = 1003').fetchall()
        assert not con.execute('SELECT 1 FROM tb_minihome_item_version WHERE item_id = 1003').fetchall()
        assert not con.execute('SELECT 1 FROM tb_minihome_scene_version WHERE version = 3').fetchall()
        assert con.execute('SELECT count(*) FROM tb_minihome_month_item').fetchone()[0] == 6


@pytest.mark.parametrize('field, value', [
    ('item_id', True), ('item_id', 1.5), ('version', '1'), ('version', 0),
    ('image_path', 'https://example.com/item.png'), ('image_path', '/minihome/../private.png'),
    ('image_path', '/minihome/%2e%2e/item.png'), ('allowed_slots', ['missing']),
    ('allowed_slots', ['desk', 'desk']),
])
def test_invalid_item_data_is_rejected(catalog, field, value):
    data = json.loads(catalog.read_text(encoding='utf-8'))
    data['items'][0][field] = value
    write_catalog(catalog, data)
    with pytest.raises(ValueError):
        register_catalog(catalog)


@pytest.mark.parametrize('case', ['item', 'scene', 'month', 'order', 'month_item', 'invalid_month', 'nan'])
def test_invalid_manifest_lists_are_rejected(catalog, case):
    data = json.loads(catalog.read_text(encoding='utf-8'))
    if case == 'item':
        data['items'].append(data['items'][0])
    elif case == 'scene':
        data['scenes'].append(data['scenes'][0])
    elif case == 'month':
        data['months'].append(data['months'][0])
    elif case == 'order':
        data['months'][0]['items'][1]['reward_order'] = 1
    elif case == 'month_item':
        data['months'][0]['items'].append({'item_id': 1001, 'reward_order': 3})
    elif case == 'invalid_month':
        data['months'][0]['month'] = '2026-13'
    else:
        data['scenes'][0]['slots']['desk']['x'] = float('nan')
    write_catalog(catalog, data)
    with pytest.raises(ValueError):
        register_catalog(catalog)


def test_duplicate_json_properties_are_rejected(catalog):
    catalog.write_text('{"items": [], "items": []}', encoding='utf-8')
    with pytest.raises(ValueError, match='JSON 속성 중복'):
        register_catalog(catalog)


def test_asset_files_are_checked_before_catalog_registration(catalog, tmp_path):
    root = tmp_path / 'missing-assets'
    root.mkdir()
    with pytest.raises(FileNotFoundError):
        import_minihome(catalog, assets_dir=root)
    assert not db.database_path().exists()
    data = json.loads(catalog.read_text(encoding='utf-8'))
    paths = [item['image_path'] for item in data['items']] + [data['scenes'][0]['background_image_path']]
    for path in paths:
        asset = root / path.lstrip('/')
        asset.parent.mkdir(parents=True, exist_ok=True)
        asset.write_bytes(b'image-file')
    assert import_minihome(catalog, assets_dir=root)['items'] == 2


def test_month_only_import_and_conflicting_reward_order(catalog):
    register_catalog(catalog)
    write_catalog(catalog, {'months': [{'month': '2027-02', 'items': [{'item_id': 1001, 'reward_order': 1}]}]})
    assert import_minihome(catalog)['monthly_items'] == 1
    write_catalog(catalog, {'months': [{'month': '2027-02', 'items': [{'item_id': 1002, 'reward_order': 1}]}]})
    with pytest.raises(ValueError, match="2027-02의 지급 순서 1번은 이미 아이템 1001에 쓰이고 있습니다"):
        register_catalog(catalog)
    with closing(db.connect()) as con:
        rows = con.execute("SELECT item_id, reward_order FROM tb_minihome_month_item WHERE month = '2027-02'").fetchall()
    assert [tuple(row) for row in rows] == [(1001, 1)]


@pytest.mark.parametrize('file_state', ['unchanged', 'changed', 'missing'])
def test_month_only_import_with_assets_dir_checks_archived_images(catalog, file_state):
    register_catalog(catalog)
    write_catalog(catalog, {'months': [{'month': '2027-02', 'items': [{'item_id': 1001, 'reward_order': 1}]}]})
    image = catalog.parent / 'public/minihome/items/desk-v1.png'
    if file_state == 'changed':
        image.write_bytes(b'changed-archive')
    elif file_state == 'missing':
        image.unlink()

    if file_state == 'unchanged':
        assert register_catalog(catalog)['monthly_items'] == 1
    else:
        error = ValueError if file_state == 'changed' else FileNotFoundError
        with pytest.raises(error):
            register_catalog(catalog)
    with closing(db.connect()) as con:
        assert con.execute(
            "SELECT count(*) FROM tb_minihome_month_item WHERE month = '2027-02'"
        ).fetchone()[0] == int(file_state == 'unchanged')
        assert con.execute('SELECT count(*) FROM tb_minihome_asset').fetchone()[0] == 3


@pytest.mark.parametrize('folder_state', ['missing', 'file'])
def test_month_only_import_rejects_invalid_explicit_assets_dir(catalog, folder_state):
    register_catalog(catalog)
    write_catalog(catalog, {'months': [{'month': '2027-02', 'items': [{'item_id': 1001, 'reward_order': 1}]}]})
    folder = catalog.parent / 'invalid-assets'
    if folder_state == 'file':
        folder.write_bytes(b'not-a-folder')
    error = ValueError if folder_state == 'file' else FileNotFoundError
    with pytest.raises(error):
        import_minihome(catalog, assets_dir=folder)
    with closing(db.connect()) as con:
        assert not con.execute("SELECT 1 FROM tb_minihome_month_item WHERE month = '2027-02'").fetchall()


def test_month_only_import_without_assets_dir_does_not_require_image_files(catalog):
    register_catalog(catalog)
    (catalog.parent / 'public/minihome/items/desk-v1.png').unlink()
    write_catalog(catalog, {'months': [{'month': '2027-02', 'items': [{'item_id': 1001, 'reward_order': 1}]}]})
    assert import_minihome(catalog) == {'items': 0, 'scenes': 0, 'monthly_items': 1}


def test_month_only_cli_reports_changed_archive_and_leaves_plan_unchanged(catalog):
    register_catalog(catalog)
    (catalog.parent / 'public/minihome/items/desk-v1.png').write_bytes(b'changed-archive')
    write_catalog(catalog, {'months': [{'month': '2027-02', 'items': [{'item_id': 1001, 'reward_order': 1}]}]})
    result = subprocess.run(
        [sys.executable, '-B', '-m', 'app.import_minihome', str(catalog), '--assets-dir', str(catalog.parent / 'public')],
        cwd=Path(__file__).parents[1], env={**os.environ, 'PYTHONIOENCODING': 'utf-8'},
        capture_output=True, text=True, encoding='utf-8', check=False,
    )
    assert result.returncode == 1
    assert '해시가 다릅니다' in result.stderr
    with closing(db.connect()) as con:
        assert not con.execute("SELECT 1 FROM tb_minihome_month_item WHERE month = '2027-02'").fetchall()


def test_concurrent_imports_do_not_duplicate_catalog(catalog):
    with ThreadPoolExecutor(max_workers=2) as pool:
        imports = [pool.submit(register_catalog, catalog) for _ in range(2)]
        for imported in imports:
            assert imported.result()['items'] == 2
    with closing(db.connect()) as con:
        assert con.execute('SELECT count(*) FROM tb_minihome_month_item').fetchone()[0] == 6


def test_command_line_entry_point(catalog):
    result = subprocess.run(
        [sys.executable, '-B', '-m', 'app.import_minihome', str(catalog), '--assets-dir', str(catalog.parent / 'public')],
        cwd=Path(__file__).parents[1], env={**os.environ, 'PYTHONIOENCODING': 'utf-8'},
        capture_output=True, text=True, encoding='utf-8', check=False,
    )
    assert result.returncode == 0, result.stderr
    assert '아이템 2개' in result.stdout
    assert '월별 지급 항목 6개' in result.stdout


@pytest.mark.parametrize('image', ['/minihome/items/desk-v1.png', '/minihome/rooms/room-v1.png'])
def test_overwritten_item_or_background_is_rejected(catalog, image):
    register_catalog(catalog)
    path = catalog.parent / 'public' / image.lstrip('/')
    original = path.read_bytes()
    with closing(db.connect()) as con:
        saved_hash = con.execute('SELECT sha256 FROM tb_minihome_asset WHERE image_path = ?', (image,)).fetchone()[0]
    assert saved_hash == sha256(original).hexdigest()
    previous_stat = path.stat()
    path.write_bytes(b'x' * len(original))
    os.utime(path, ns=(previous_stat.st_atime_ns, previous_stat.st_mtime_ns))
    with pytest.raises(ValueError, match='해시가 다릅니다'):
        register_catalog(catalog)
    with closing(db.connect()) as con:
        assert con.execute('SELECT sha256 FROM tb_minihome_asset WHERE image_path = ?', (image,)).fetchone()[0] == saved_hash
    path.write_bytes(original)
    assert register_catalog(catalog)['items'] == 2


def test_image_import_cannot_bypass_hash_check_by_omitting_assets_dir(catalog):
    with pytest.raises(ValueError, match='--assets-dir'):
        import_minihome(catalog)
    assert not db.database_path().exists()
    register_catalog(catalog)
    with pytest.raises(ValueError, match='--assets-dir'):
        import_minihome(catalog)


def test_new_version_with_overwritten_old_image_path_is_rejected(catalog):
    register_catalog(catalog)
    data = json.loads(catalog.read_text(encoding='utf-8'))
    data['items'][0]['version'] = 2
    write_catalog(catalog, data)
    (catalog.parent / 'public/minihome/items/desk-v1.png').write_bytes(b'new-content')
    with pytest.raises(ValueError, match='새 이미지 경로와 버전'):
        register_catalog(catalog)


def test_new_image_path_still_checks_archived_files(catalog):
    register_catalog(catalog)
    data = json.loads(catalog.read_text(encoding='utf-8'))
    data['items'][0].update(version=2, image_path='/minihome/items/desk-v2.png')
    write_catalog(catalog, data)
    (catalog.parent / 'public/minihome/items/desk-v1.png').write_bytes(b'overwritten-archive')
    with pytest.raises(ValueError, match='해시가 다릅니다'):
        register_catalog(catalog)


def test_failed_catalog_import_does_not_leave_new_image_hashes(catalog):
    register_catalog(catalog)
    data = json.loads(catalog.read_text(encoding='utf-8'))
    data['items'][0].update(version=2, image_path='/minihome/items/desk-v2.png')
    data['months'][-1]['items'].append({'item_id': 9999, 'reward_order': 3})
    write_catalog(catalog, data)
    with pytest.raises(ValueError, match='9999'):
        register_catalog(catalog)
    with closing(db.connect()) as con:
        assert not con.execute("SELECT 1 FROM tb_minihome_asset WHERE image_path LIKE '%desk-v2.png'").fetchall()
        assert not con.execute('SELECT 1 FROM tb_minihome_item_version WHERE item_id = 1001 AND version = 2').fetchall()


def test_file_change_during_registration_rolls_back(catalog, monkeypatch):
    from app import import_minihome as importer

    register_scene = importer._register_scene

    def register_then_overwrite(con, scene):
        register_scene(con, scene)
        (catalog.parent / 'public/minihome/items/desk-v1.png').write_bytes(b'changed-mid-import')

    monkeypatch.setattr(importer, '_register_scene', register_then_overwrite)
    with pytest.raises(ValueError, match='등록 도중'):
        register_catalog(catalog)
    with closing(db.connect()) as con:
        assert con.execute('SELECT count(*) FROM tb_minihome_asset').fetchone()[0] == 0
        assert con.execute('SELECT count(*) FROM tb_minihome_item').fetchone()[0] == 0


@pytest.mark.parametrize('acquired_by', ['PURCHASE', 'ATTENDANCE'])
def test_legacy_owned_item_id_cannot_be_claimed_by_import(catalog, acquired_by):
    db.init_db()
    with closing(db.connect()) as con, con:
        con.execute("INSERT INTO tb_user (user_id, email, password_hash) VALUES (1, 'legacy', 'hash')")
        con.execute("INSERT INTO tb_item (item_id, item_type, price, is_on_sale) VALUES (1001, 'FURNITURE', 5000, 1)")
        con.execute("INSERT INTO tb_user_item (user_id, item_id, acquired_by) VALUES (1, 1001, ?)", (acquired_by,))
    with pytest.raises(ValueError, match='기존 일반 품목의 ID'):
        register_catalog(catalog)
    with closing(db.connect()) as con:
        assert tuple(con.execute('SELECT item_type, price, is_on_sale FROM tb_item').fetchone()) == ('FURNITURE', 5000, 1)
        assert con.execute('SELECT acquired_by FROM tb_user_item').fetchone()[0] == acquired_by
        assert not con.execute('SELECT 1 FROM tb_minihome_item WHERE item_id = 1001').fetchall()
        assert con.execute('SELECT count(*) FROM tb_minihome_asset').fetchone()[0] == 0


def test_hash_registry_is_added_to_existing_catalog_without_guessing_hashes(catalog):
    register_catalog(catalog)
    with closing(db.connect()) as con, con:
        for name in ('trg_minihome_asset_no_replace', 'trg_minihome_asset_no_update', 'trg_minihome_asset_no_delete'):
            con.execute(f'DROP TRIGGER {name}')
        con.execute('DROP TABLE tb_minihome_asset')
    db.init_db()
    db.init_db()
    with closing(db.connect()) as con:
        assert con.execute('SELECT count(*) FROM tb_minihome_asset').fetchone()[0] == 0
        assert con.execute('SELECT count(*) FROM tb_minihome_item').fetchone()[0] == 2
    register_catalog(catalog)
    with closing(db.connect()) as con:
        assert con.execute('SELECT count(*) FROM tb_minihome_asset').fetchone()[0] == 3
        assert con.execute('PRAGMA foreign_key_check').fetchall() == []


@pytest.mark.parametrize('sql', [
    "UPDATE tb_minihome_asset SET sha256 = printf('%064d', 0)",
    "DELETE FROM tb_minihome_asset",
    "INSERT OR REPLACE INTO tb_minihome_asset SELECT image_path, printf('%064d', 0) FROM tb_minihome_asset",
])
def test_saved_hash_cannot_be_overwritten_or_deleted(catalog, sql):
    register_catalog(catalog)
    with closing(db.connect()) as con, pytest.raises(sqlite3.IntegrityError), con:
        con.execute(sql)
