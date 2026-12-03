-- 과거 방 조회는 placement.item_version과 room.scene_version을 사용합니다.
-- item의 현재 표시값이나 최신 방 규격을 조인하면 과거 모습이 바뀔 수 있습니다.
-- 파일을 읽을 수 없는 시작 시점에는 기존 경로의 해시를 추정하지 않습니다.
-- 등록 도구가 실제 파일을 검증한 시점에 기준 해시를 추가합니다.
CREATE TABLE IF NOT EXISTS tb_minihome_asset (
  image_path TEXT PRIMARY KEY NOT NULL,
  sha256     TEXT NOT NULL CHECK (
    length(sha256) = 64 AND sha256 NOT GLOB '*[^0-9a-f]*'
  )
);
CREATE TRIGGER IF NOT EXISTS trg_minihome_asset_no_replace
BEFORE INSERT ON tb_minihome_asset
WHEN EXISTS (SELECT 1 FROM tb_minihome_asset WHERE image_path = NEW.image_path)
BEGIN
  SELECT RAISE(ABORT, 'minihome_asset_immutable');
END;
CREATE TRIGGER IF NOT EXISTS trg_minihome_asset_no_update
BEFORE UPDATE ON tb_minihome_asset
BEGIN
  SELECT RAISE(ABORT, 'minihome_asset_immutable');
END;
CREATE TRIGGER IF NOT EXISTS trg_minihome_asset_no_delete
BEFORE DELETE ON tb_minihome_asset
BEGIN
  SELECT RAISE(ABORT, 'minihome_asset_immutable');
END;

CREATE TABLE IF NOT EXISTS tb_minihome_item_version (
  item_id    INTEGER NOT NULL REFERENCES tb_minihome_item (item_id),
  version    INTEGER NOT NULL CHECK (typeof(version) = 'integer' AND version >= 1),
  name       TEXT NOT NULL CHECK (length(trim(name)) > 0),
  image_path TEXT NOT NULL CHECK (length(trim(image_path)) > 0),
  PRIMARY KEY (item_id, version)
);

-- slots_json에 슬롯별 위치·크기·겹침 순서 등 화면 담당과 합의한 규격을 보관합니다.
-- 기본 1번은 디자인 미등록 상태입니다. 실제 디자인은 새 버전으로 등록합니다.
CREATE TABLE IF NOT EXISTS tb_minihome_scene_version (
  version               INTEGER PRIMARY KEY CHECK (version >= 1),
  background_image_path TEXT CHECK (
    background_image_path IS NULL OR length(trim(background_image_path)) > 0
  ),
  slots_json TEXT NOT NULL CHECK (
    CASE WHEN json_valid(slots_json) THEN json_type(slots_json) = 'object' ELSE 0 END
  )
);
INSERT INTO tb_minihome_scene_version (version, slots_json)
  SELECT 1, '{}' WHERE NOT EXISTS (SELECT 1 FROM tb_minihome_scene_version WHERE version = 1);

CREATE UNIQUE INDEX IF NOT EXISTS idx_minihome_placement_owned_item
  ON tb_minihome_placement (user_id, month, item_id);

CREATE TRIGGER IF NOT EXISTS trg_minihome_item_first_version
AFTER INSERT ON tb_minihome_item
BEGIN
  INSERT INTO tb_minihome_item_version (item_id, version, name, image_path)
    VALUES (NEW.item_id, 1, NEW.name, NEW.image_path);
END;

-- 표시 정보를 바꿀 때는 새 버전을 추가합니다.
-- REPLACE는 UPDATE 트리거를 거치지 않으므로 같은 버전의 재삽입도 차단합니다.
CREATE TRIGGER IF NOT EXISTS trg_minihome_item_version_no_replace
BEFORE INSERT ON tb_minihome_item_version
WHEN EXISTS (
  SELECT 1 FROM tb_minihome_item_version WHERE item_id = NEW.item_id AND version = NEW.version
)
BEGIN
  SELECT RAISE(ABORT, 'minihome_item_version_immutable');
END;
CREATE TRIGGER IF NOT EXISTS trg_minihome_scene_version_no_replace
BEFORE INSERT ON tb_minihome_scene_version
WHEN EXISTS (SELECT 1 FROM tb_minihome_scene_version WHERE version = NEW.version)
BEGIN
  SELECT RAISE(ABORT, 'minihome_scene_version_immutable');
END;
CREATE TRIGGER IF NOT EXISTS trg_minihome_item_version_immutable
BEFORE UPDATE ON tb_minihome_item_version
BEGIN
  SELECT RAISE(ABORT, 'minihome_item_version_immutable');
END;
CREATE TRIGGER IF NOT EXISTS trg_minihome_scene_version_immutable
BEFORE UPDATE ON tb_minihome_scene_version
BEGIN
  SELECT RAISE(ABORT, 'minihome_scene_version_immutable');
END;

-- ALTER TABLE로 열을 추가한 기존 DB에도 동일한 버전 참조 제약을 적용합니다.
CREATE TRIGGER IF NOT EXISTS trg_minihome_item_version_in_use
BEFORE DELETE ON tb_minihome_item_version
WHEN EXISTS (
  SELECT 1 FROM tb_minihome_placement
    WHERE item_id = OLD.item_id AND item_version = OLD.version
)
BEGIN
  SELECT RAISE(ABORT, 'minihome_item_version_in_use');
END;
CREATE TRIGGER IF NOT EXISTS trg_minihome_scene_version_in_use
BEFORE DELETE ON tb_minihome_scene_version
WHEN EXISTS (SELECT 1 FROM tb_minihome_room WHERE scene_version = OLD.version)
BEGIN
  SELECT RAISE(ABORT, 'minihome_scene_version_in_use');
END;

CREATE TRIGGER IF NOT EXISTS trg_minihome_placement_version_insert
BEFORE INSERT ON tb_minihome_placement
WHEN NOT EXISTS (
  SELECT 1 FROM tb_minihome_item_version
    WHERE item_id = NEW.item_id AND version = NEW.item_version
)
BEGIN
  SELECT RAISE(ABORT, 'minihome_item_version_missing');
END;
CREATE TRIGGER IF NOT EXISTS trg_minihome_placement_version_update
BEFORE UPDATE OF item_id, item_version ON tb_minihome_placement
WHEN NOT EXISTS (
  SELECT 1 FROM tb_minihome_item_version
    WHERE item_id = NEW.item_id AND version = NEW.item_version
)
BEGIN
  SELECT RAISE(ABORT, 'minihome_item_version_missing');
END;

CREATE TRIGGER IF NOT EXISTS trg_minihome_room_version_insert
BEFORE INSERT ON tb_minihome_room
BEGIN
  SELECT CASE WHEN typeof(NEW.layout_version) != 'integer' OR NEW.layout_version < 1
    THEN RAISE(ABORT, 'minihome_layout_version_invalid') END;
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM tb_minihome_scene_version WHERE version = NEW.scene_version
  ) THEN RAISE(ABORT, 'minihome_scene_version_missing') END;
END;
CREATE TRIGGER IF NOT EXISTS trg_minihome_room_version_update
BEFORE UPDATE OF layout_version, scene_version ON tb_minihome_room
BEGIN
  SELECT CASE WHEN typeof(NEW.layout_version) != 'integer' OR NEW.layout_version < 1
    THEN RAISE(ABORT, 'minihome_layout_version_invalid') END;
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM tb_minihome_scene_version WHERE version = NEW.scene_version
  ) THEN RAISE(ABORT, 'minihome_scene_version_missing') END;
END;

CREATE TRIGGER IF NOT EXISTS trg_minihome_reward_order_insert
BEFORE INSERT ON tb_minihome_month_item
WHEN typeof(NEW.reward_order) != 'integer' OR NEW.reward_order < 1
BEGIN
  SELECT RAISE(ABORT, 'minihome_reward_order_invalid');
END;
CREATE TRIGGER IF NOT EXISTS trg_minihome_reward_order_update
BEFORE UPDATE OF reward_order ON tb_minihome_month_item
WHEN typeof(NEW.reward_order) != 'integer' OR NEW.reward_order < 1
BEGIN
  SELECT RAISE(ABORT, 'minihome_reward_order_invalid');
END;
