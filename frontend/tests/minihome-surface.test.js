import test from "node:test";
import assert from "node:assert/strict";
import "../public/minihome/room-surface.js";
import "../public/minihome/room-art.js";
import {readFileSync, readdirSync} from "node:fs";
import {inflateSync} from "node:zlib";
import {ITEM_SEASONS as APP_ITEM_SEASONS, itemSpriteSeason} from "../src/minihomeItems.js";

const {
  ROOM_FLOOR_EDGE, WALL_ITEMS, FLAT_WALL_ITEMS, FLOOR_COVERINGS, ITEM_SEASONS, ITEM_SCALES, TWO_CELL_ITEMS,
  ITEM_SIZES, SPRITE_BOUNDS, ITEM_ART, itemSize, itemFootprint, itemLayout,
  roomSurface, itemSurface, itemScale, itemCells, spriteSeason, itemLayer,
  tileAt, tilePoint, itemSpots, snapToSpot, occupiedCells,
  DIRECTIONS, DIRECTION_LABELS, ITEM_DIRECTION_IMAGES, TABLE_TOPS,
  floorAxis, rotateDirection, directionImageReady, itemSpritePath, canStack, stackOrder, restack,
  SEAT_TOPS, SOFT_ITEMS, LIGHT_ITEMS, WALL_OBSTACLES, WINDOW_DECOR, WINDOWS, canStackOn, rugCenters,
  ROOM_LAYOUT, ROOM_ASPECT, WALL_HEIGHT, DOORS, ROOM_TILES, settlePlacements,
} = globalThis.MoodRoomSurface;
const {roomArtUrl, roomArtSvg, isPlaceholder, ROOM_BACKGROUND_FILES} = globalThis.MoodRoomArt;
const SEASONS = ["spring", "summer", "autumn", "winter"];

test("사계절 모두 벽과 바닥 경계가 정해져 있다", () => {
  assert.deepEqual(Object.keys(ROOM_FLOOR_EDGE), SEASONS);
  for (const season of SEASONS) {
    const {leftY, cornerX, cornerY, rightY} = ROOM_FLOOR_EDGE[season];
    // 모서리가 양쪽 끝보다 위(뒤)에 있어야 방 모양이 맞음
    assert.ok(cornerY < leftY && cornerY < rightY, season);
    assert.ok(cornerX > 0 && cornerX < 100, season);
  }
});

test("모서리 위쪽은 벽, 방 아래쪽은 바닥이고 모서리를 기준으로 왼쪽·오른쪽 벽이 나뉜다", () => {
  for (const season of SEASONS) {
    const {cornerX} = ROOM_FLOOR_EDGE[season];
    assert.equal(roomSurface(season, cornerX - 20, 20).surface, "left-wall", season);
    assert.equal(roomSurface(season, cornerX + 20, 20).surface, "right-wall", season);
    assert.equal(roomSurface(season, 20, 92).surface, "floor", season);
    assert.equal(roomSurface(season, 80, 92).surface, "floor", season);
  }
});

test("경계선 바로 위·아래를 가른다(왼쪽 끝 높이 71.65% ≈ (144 + 232 × 25/68) / 320px)", () => {
  assert.equal(roomSurface("spring", 0, 71.6).surface, "left-wall");
  assert.equal(roomSurface("spring", 0, 71.7).surface, "floor");
  // 모서리에서 멀수록 1에 가까움(벽 끝에서 아이템을 조금 더 크게 보이게 하는 값)
  assert.equal(roomSurface("spring", 50, 30).distanceFromCorner, 0);
  assert.equal(roomSurface("spring", 100, 30).distanceFromCorner, 1);
});

test("겹침 순서: 벽 < 러그 < 가구, 같은 층에서는 앞쪽이 위", () => {
  const wall = itemLayer("left-wall", false, 99);
  const rug = itemLayer("floor", true, 80);
  const chairBehind = itemLayer("floor", false, 60);
  const chairFront = itemLayer("floor", false, 90);
  assert.ok(wall < rug && rug < chairBehind && chairBehind < chairFront);
});

test("타일 좌표와 방 좌표는 서로 되돌아온다", () => {
  for (const season of SEASONS) {
    for (const [x, y] of [[20, 80], [50, 60], [85, 90]]) {
      const {a, b} = tileAt(season, x, y);
      const back = tilePoint(season, a, b);
      assert.ok(Math.abs(back.x - x) < 1e-6 && Math.abs(back.y - y) < 1e-6, `${season} ${x},${y}`);
    }
  }
});

test("계절마다 바닥 타일과 양쪽 벽에 놓을 칸이 넉넉하다", () => {
  for (const season of SEASONS) {
    assert.ok(itemSpots(season, "plant").length >= 30, `${season} 바닥 1칸`);
    // 바닥이 가장 좁은 여름 방에도 큰 가구(3×1·3×2)를 놓을 자리가 넉넉함
    assert.ok(itemSpots(season, "sofa").length >= 20, `${season} 바닥 3×1`);
    assert.ok(itemSpots(season, "bed").length >= 15, `${season} 바닥 3×2`);
    const wall = itemSpots(season, "clock");
    // 창문은 조금도 가리지 않으므로 창문이 크고 커튼이 늘어진 방(여름)은 벽 칸이 조금 적음
    assert.ok(wall.length >= 7, `${season} 벽 ${wall.length}칸`);
    assert.ok(wall.some((spot) => spot.surface === "left-wall") && wall.some((spot) => spot.surface === "right-wall"), season);
  }
});

test("바닥 아이템은 바닥 타일에, 벽 아이템은 벽 칸에만 놓인다", () => {
  for (const season of SEASONS) {
    for (const spot of itemSpots(season, "sofa")) {
      assert.equal(spot.surface, "floor");
      assert.equal(roomSurface(season, spot.center.x, spot.center.y).surface, "floor", `${season} ${spot.id}`);
      assert.ok(spot.center.x >= 5 && spot.center.x <= 95 && spot.center.y <= 95, `${season} ${spot.id} 방 안`);
    }
    for (const itemId of ["clock", "string-lights", "pendant"]) {
      for (const spot of itemSpots(season, itemId)) {
        assert.equal(roomSurface(season, spot.center.x, spot.center.y).surface, spot.surface, `${season} ${itemId} ${spot.id}`);
        // 칸 위 끝이 방 그림 안이고 벽 윗선(바닥 경계선에서 벽 높이만큼 위)보다 아래
        for (const p of spot.polygon.slice(0, 2)) {
          assert.ok(p.y >= 0 && p.y >= roomSurface(season, p.x, 0).floorY - WALL_HEIGHT - 0.01, `${season} ${itemId} ${spot.id} 벽 위`);
        }
      }
    }
  }
});

test("아이템은 크기 규격대로 칸을 차지한다: 소품 1×1, 중간 가구 2×1·2×2, 큰 가구 3×1·3×2, 벽 장식 가로 1~2칸·높이 1~2줄", () => {
  const app = readFileSync(new URL("../public/minihome/app.js", import.meta.url), "utf8");
  const catalog = [...app.matchAll(/\{ id: "([a-z0-9-]+)"/g)].map(match => match[1]);
  for (const itemId of Object.keys(ITEM_SIZES)) assert.ok(catalog.includes(itemId), `카탈로그에 없는 아이템: ${itemId}`);
  for (const itemId of TWO_CELL_ITEMS) assert.ok(itemCells(itemId) > 1, itemId);
  assert.equal(itemCells("plant"), 1);
  assert.equal(itemCells("mouse"), 1);
  assert.deepEqual(itemFootprint("bed"), {na: 2, nb: 3});
  assert.deepEqual(itemFootprint("bed", 1), {na: 3, nb: 2});
  assert.deepEqual(itemFootprint("drums", 1), {na: 2, nb: 2});
  assert.deepEqual(itemFootprint("ribbon-mirror"), {cols: 1, rows: 2});
  for (const itemId of catalog) {
    const {w, d} = itemSize(itemId);
    if (WALL_ITEMS.has(itemId)) assert.ok(w >= 1 && w <= 3 && d >= 1 && d <= 2, itemId);
    else assert.ok(w >= 1 && w <= 4 && d >= 1 && d <= 2, itemId);
  }
  for (const season of SEASONS) {
    for (const itemId of ["plant", "mouse", "clock", "bed", "sofa", "drums", "check-rug", "string-lights", "ribbon-mirror"]) {
      // 창문 자리(창문 장식)는 칸이 아니라 창문 하나를 차지함
      assert.ok(itemSpots(season, itemId).every((spot) => spot.window || spot.keys.length === itemCells(itemId)),
        `${season} ${itemId}`);
    }
    // 2줄 벽 장식은 같은 세로 칸의 위아래 두 줄
    for (const spot of itemSpots(season, "ribbon-mirror")) {
      const [[c1, r1], [c2, r2]] = spot.keys.map((key) => key.split(":").map(Number));
      assert.ok(c1 === c2 && r2 - r1 === 1, `${season} ${spot.id}`);
    }
  }
});

test("가로·깊이가 다른 가구는 정면·뒤 방향이면 가로가 왼쪽 벽과, 옆 방향이면 오른쪽 벽과 나란하다", () => {
  for (const season of SEASONS) {
    const {cornerX} = ROOM_FLOOR_EDGE[season];
    const cellsOf = (spot) => spot.keys.map((key) => key.split(":").map(Number));
    const span = (spot, index) => new Set(cellsOf(spot).map((cell) => cell[index])).size;
    const plain = itemSpots(season, "bed");
    const flipped = itemSpots(season, "bed", 1);
    assert.deepEqual(itemSpots(season, "bed", 2), plain);
    assert.deepEqual(itemSpots(season, "bed", 3), flipped);
    // 3×2 침대: 정면이면 b 방향 3칸·a 방향 2칸, 옆이면 반대
    for (const spot of plain) assert.ok(span(spot, 1) === 3 && span(spot, 0) === 2, `${season} ${spot.id}`);
    for (const spot of flipped) assert.ok(span(spot, 0) === 3 && span(spot, 1) === 2, `${season} ${spot.id}`);
    // 정사각형 칸(2×2)을 차지하는 가구는 돌려도 자리가 같음
    assert.deepEqual(itemSpots(season, "drums", 1).map((spot) => spot.id), itemSpots(season, "drums").map((spot) => spot.id));
    // 어느 방향이든 방 왼쪽과 오른쪽 모두에 놓을 수 있음
    for (const spots of [plain, flipped]) {
      assert.ok(spots.some((spot) => spot.center.x < cornerX) && spots.some((spot) => spot.center.x > cornerX), season);
    }
    // 1칸 아이템은 돌려도 자리가 같음
    assert.deepEqual(itemSpots(season, "plant", 1).map((spot) => spot.id), itemSpots(season, "plant").map((spot) => spot.id));
  }
});

test("바닥 자리는 타일 방향을 알려 준다", () => {
  for (const season of SEASONS) {
    const spot = itemSpots(season, "sofa")[0];
    // a 방향은 오른쪽 아래, b 방향은 왼쪽 아래로 내려감(방 그림의 타일 방향)
    assert.ok(spot.axisA.x > 0 && spot.axisA.y > 0, season);
    assert.ok(spot.axisB.x < 0 && spot.axisB.y > 0, season);
  }
});

test("누른 곳은 가장 가까운 칸으로 맞추고, 저장한 칸 가운데는 다시 맞춰도 같은 칸이다", () => {
  for (const season of SEASONS) {
    for (const itemId of ["plant", "sofa", "wreath", "photo-garland"]) {
      const spot = snapToSpot(season, itemId, 37, 75);
      assert.ok(spot, `${season} ${itemId}`);
      assert.equal(snapToSpot(season, itemId, spot.center.x, spot.center.y).id, spot.id);
      for (const direction of [0, 1, 2, 3]) {
        for (const other of itemSpots(season, itemId, direction)) {
          const again = snapToSpot(season, itemId, other.center.x, other.center.y, undefined, direction);
          assert.equal(again.id, other.id, `${season} ${itemId} ${direction} ${other.id}`);
        }
      }
    }
  }
});

test("같은 칸에 둘 수 없는 것: 가구끼리는 겹치지 않고 러그 위에는 가구를 놓을 수 있다", () => {
  const season = "spring";
  const rug = snapToSpot(season, "check-rug", 40, 80);
  const bed = snapToSpot(season, "bed", rug.center.x, rug.center.y);
  const cells = (spot, itemId) => new Set(occupiedCells(spot, itemId));
  const shares = (first, second) => [...first].some((cell) => second.has(cell));
  const plant = itemSpots(season, "plant").find((spot) => spot.keys.includes(bed.keys[0]));
  assert.ok(shares(cells(bed, "bed"), cells(plant, "plant")), "침대와 화분은 같은 칸 불가");
  assert.ok(!shares(cells(rug, "check-rug"), cells(bed, "bed")), "러그 위 침대는 가능");
  const clock = itemSpots(season, "clock")[0];
  assert.ok(!shares(cells(clock, "clock"), cells(plant, "plant")), "벽 칸과 바닥 칸은 따로");
});

test("벽 아이템·바닥 깔개 분류", () => {
  for (const itemId of FLAT_WALL_ITEMS) assert.ok(WALL_ITEMS.has(itemId), itemId);
  for (const itemId of FLOOR_COVERINGS) assert.ok(!WALL_ITEMS.has(itemId), itemId);
  assert.ok(WALL_ITEMS.has("string-lights") && FLOOR_COVERINGS.has("maple-leaves"));
});

test("계절 아이템은 방 계절과 상관없이 제 계절 그림을 쓴다", () => {
  assert.equal(spriteSeason("maple-leaves", "summer"), "autumn");
  assert.equal(spriteSeason("snowman", "spring"), "winter");
  assert.equal(spriteSeason("sofa", "summer"), "summer");
  // 앱의 보상 알림(src/minihomeItems.js)과 같은 규칙
  assert.deepEqual(APP_ITEM_SEASONS, {...ITEM_SEASONS});
  assert.equal(itemSpriteSeason("pumpkin", "winter"), "autumn");
  // 정한 계절 그림 파일이 실제로 있음
  for (const [itemId, season] of Object.entries(ITEM_SEASONS)) {
    readFileSync(new URL(`../public/minihome/assets/items/${itemId}-${season}.png`, import.meta.url));
  }
});

test("아이템별 기본 크기: 큰 가구는 크게, 작은 소품은 작게, 적지 않은 아이템은 1배", () => {
  const app = readFileSync(new URL("../public/minihome/app.js", import.meta.url), "utf8");
  const catalog = [...app.matchAll(/\{ id: "([a-z0-9-]+)"/g)].map(match => match[1]);
  for (const [itemId, scale] of Object.entries(ITEM_SCALES)) {
    assert.ok(catalog.includes(itemId), `카탈로그에 없는 아이템: ${itemId}`);
    assert.ok(scale >= 0.4 && scale <= 1.4, `${itemId} ${scale}`);
  }
  assert.ok(itemScale("bed") > itemScale("desk") && itemScale("desk") > itemScale("mouse"));
  assert.ok(itemScale("clock") < 1, "벽시계가 창문만 하지 않게");
  assert.equal(itemScale("plant"), 1);
});

test("아이템이 붙는 면은 종류로 정한다", () => {
  assert.equal(itemSurface("spring", "sofa", 20), "floor");
  assert.equal(itemSurface("spring", "clock", 20), "left-wall");
  assert.equal(itemSurface("spring", "clock", 80), "right-wall");
});

test("돌리기(Yaw)는 정면 → 앞 측면 → 뒤 → 뒤 측면 → 정면 순서이고 반대로도 돈다", () => {
  assert.deepEqual(DIRECTIONS, ["front", "front-side", "back", "back-side"]);
  assert.equal(DIRECTION_LABELS.length, 4);
  const forward = [0];
  for (let i = 0; i < 4; i += 1) forward.push(rotateDirection(forward.at(-1), 1));
  assert.deepEqual(forward, [0, 1, 2, 3, 0]);
  const backward = [0];
  for (let i = 0; i < 4; i += 1) backward.push(rotateDirection(backward.at(-1), -1));
  assert.deepEqual(backward, [0, 3, 2, 1, 0]);
  assert.deepEqual([0, 1, 2, 3].map(floorAxis), ["b", "a", "b", "a"]);
});

test("방향 그림이 없으면 다른 그림으로 바꾸지 않고 같은 아이템의 정면 그림을 쓴다", () => {
  for (const direction of [0, 1, 2, 3]) {
    assert.equal(itemSpritePath("plant", "spring", direction), "assets/items/plant-spring.png");
  }
  assert.equal(directionImageReady("plant", 0), true);
  // 등록한 방향 그림은 그 방향에서만 씀
  ITEM_DIRECTION_IMAGES.plant = ["back"];
  try {
    assert.equal(itemSpritePath("plant", "spring", 2), "assets/items/plant-spring-back.png");
    assert.equal(itemSpritePath("plant", "spring", 1), "assets/items/plant-spring.png");
  } finally {
    delete ITEM_DIRECTION_IMAGES.plant;
  }
  // 주요 가구는 세 방향 그림이 모두 있고, 파일이 실제로 있으며 정면과 같은 48칸 그림
  for (const itemId of ["sofa", "bed", "armchair", "desk", "bookshelf", "writing-desk", "television"]) {
    assert.deepEqual(ITEM_DIRECTION_IMAGES[itemId], ["front-side", "back", "back-side"], itemId);
  }
  assert.equal(itemSpritePath("sofa", "winter", 1), "assets/items/sofa-winter-front-side.png");
  for (const [itemId, directions] of Object.entries(ITEM_DIRECTION_IMAGES)) {
    for (const season of SEASONS) {
      for (const direction of directions) {
        const path = itemSpritePath(itemId, season, DIRECTIONS.indexOf(direction));
        const png = readFileSync(new URL(`../public/minihome/${path}`, import.meta.url));
        assert.equal(png.readUInt32BE(16), 48, path);
        assert.equal(png.readUInt32BE(20), 48, path);
      }
    }
  }
});

test("작은 소품은 책상 위에 올릴 수 있고, 가구·벽 아이템·러그는 올릴 수 없다", () => {
  const season = "spring";
  for (const itemId of Object.keys(TABLE_TOPS)) assert.ok(itemSpots(season, itemId).length, itemId);
  for (const itemId of ["bed", "sofa", "clock", "check-rug", "writing-desk"]) assert.equal(canStack(itemId), false, itemId);
  const small = ["plant", ...Object.keys(ITEM_SCALES)].find((itemId) => canStack(itemId));
  assert.ok(small, "올릴 수 있는 소품이 있음");
  const desk = itemSpots(season, "writing-desk")[0];
  const tableCells = new Set(desk.keys);
  const onDesk = itemSpots(season, small).find((spot) => spot.keys.every((key) => tableCells.has(key)));
  const deskCells = new Set(occupiedCells(desk, "writing-desk"));
  const smallCells = occupiedCells(onDesk, small, tableCells);
  assert.ok(smallCells.every((cell) => cell.startsWith("table-top/")), "책상 위 칸");
  assert.ok(smallCells.every((cell) => !deskCells.has(cell)), "책상과 겹치지 않음");
  // 책상이 없는 칸이면 보통 바닥 칸
  assert.ok(occupiedCells(onDesk, small, new Set()).every((cell) => cell.startsWith("floor/")));
  // 큰 가구는 책상 칸에 놓으면 책상과 겹침
  const chair = itemSpots(season, "armchair").find((spot) => spot.keys.every((key) => tableCells.has(key)));
  if (chair) assert.ok(occupiedCells(chair, "armchair", tableCells).some((cell) => deskCells.has(cell)));
});

test("맨 위로·맨 아래로: 고른 아이템만 순서가 바뀌고 나머지 사용자 순서는 차례를 지킨다", () => {
  assert.equal(stackOrder(42), 42);
  assert.ok(stackOrder(0, 1) > stackOrder(9000));
  assert.ok(stackOrder(0, -1) < stackOrder(0));
  assert.ok(stackOrder(0, -2) < stackOrder(0, -1));
  const placements = [
    {id: "desk", layer: 0}, {id: "lamp", layer: 0}, {id: "bed", layer: 2}, {id: "sofa", layer: 5}, {id: "rug", layer: -4},
  ];
  const layers = () => Object.fromEntries(placements.map((p) => [p.id, p.layer]));
  restack(placements, "lamp", true);
  assert.deepEqual(layers(), {desk: 0, lamp: 3, bed: 1, sofa: 2, rug: -1});
  restack(placements, "desk", false);
  assert.deepEqual(layers(), {desk: -2, lamp: 3, bed: 1, sofa: 2, rug: -1});
  restack(placements, "bed", true);
  assert.deepEqual(layers(), {desk: -2, lamp: 2, bed: 3, sofa: 1, rug: -1});
  // 맨 위로 보낸 조명은 책상(자동 순서)보다 항상 위
  const lamp = placements.find((p) => p.id === "lamp");
  assert.ok(stackOrder(1, lamp.layer) > stackOrder(9999, 0));
  restack(placements, "missing", true);
  assert.deepEqual(layers(), {desk: -2, lamp: 2, bed: 3, sofa: 1, rug: -1});
});

test("벽 장식은 창문을 가리지 않고 선반과 거의 겹치지 않는다", () => {
  const overlap = (spot, rect) => {
    const [left, right] = spot.edges;
    const ys = spot.polygon.map((p) => p.y);
    const w = Math.min(right, rect.x2) - Math.max(left, rect.x1);
    const h = Math.min(Math.max(...ys), rect.y2) - Math.max(Math.min(...ys), rect.y1);
    return w > 0 && h > 0 ? (w * h) / ((right - left) * (Math.max(...ys) - Math.min(...ys))) : 0;
  };
  // 벽 위 좌표(벽을 따라 칸 번호, 바닥 경계선에서 높이 px)로 창문·문과 겹치는지(맞닿는 것은 괜찮음)
  const coversWindow = (spot, opening) => {
    const {col, row, cols, rows} = spot.wall;
    const v0 = ROOM_LAYOUT.rowBase + row * ROOM_LAYOUT.rowHeight;
    const v1 = v0 + rows * ROOM_LAYOUT.rowHeight;
    return opening.side === spot.surface && Math.min(col + cols, opening.to) - Math.max(col, opening.from) > 1e-6
      && Math.min(v1, opening.top) - Math.max(v0, opening.bottom) > 1e-6;
  };
  for (const season of SEASONS) {
    assert.equal(WINDOWS[season].length, 2, season);
    const shelves = WALL_OBSTACLES[season].filter((rect) => !rect.window);
    for (const itemId of ["clock", "picture", "memo-grid", "ribbon-mirror", "hanging-plant", ...Object.keys(WINDOW_DECOR)]) {
      for (const spot of itemSpots(season, itemId).filter((candidate) => !candidate.window)) {
        assert.ok(ROOM_LAYOUT.windows.every((win) => !coversWindow(spot, win)), `${season} ${itemId} ${spot.id} 창문`);
        assert.ok(ROOM_LAYOUT.doors.every((door) => !coversWindow(spot, door)), `${season} ${itemId} ${spot.id} 문`);
        assert.ok(shelves.every((rect) => overlap(spot, rect) <= 0.2), `${season} ${itemId} ${spot.id} 선반`);
      }
    }
    // 창문 장식 말고는 창문 자리가 없음
    assert.ok(itemSpots(season, "picture").every((spot) => !spot.window), season);
  }
});

test("창문 장식은 창문마다 한 자리에 창 규격대로 걸린다", () => {
  for (const season of SEASONS) {
    for (const [itemId, decor] of Object.entries(WINDOW_DECOR)) {
      const spots = itemSpots(season, itemId).filter((spot) => spot.window);
      assert.equal(spots.length, WINDOWS[season].length, `${season} ${itemId}`);
      spots.forEach((spot, index) => {
        const win = WINDOWS[season][index];
        assert.equal(spot.surface, win.side);
        // 창 가운데, 창 너비에 맞춘 크기
        assert.ok(Math.abs(spot.center.x - (win.x1 + win.x2) / 2) < 0.01, `${season} ${itemId} 가운데`);
        assert.ok(Math.abs(spot.width - (win.x2 - win.x1) * decor.fill) < 1e-9, `${season} ${itemId} 크기`);
        const midTop = (win.top[0] + win.top[1]) / 2;
        const midBottom = (win.bottom[0] + win.bottom[1]) / 2;
        if (decor.slot === "top") {
          // 윗틀 바로 아래(틀 위 끝에서 1~3%)에 걸림
          assert.ok(spot.window.hangTop > midTop + 1 && spot.window.hangTop < midTop + 3, `${season} ${itemId} 높이`);
        } else {
          assert.ok(spot.center.y > midTop + 5 && spot.center.y < midBottom - 5, `${season} ${itemId} 높이`);
        }
        // 창틀 기울기를 따름
        assert.ok(Math.abs(spot.window.slope - (win.top[1] - win.top[0]) / (win.x2 - win.x1)) < 1e-9);
      });
      // 저장된 창문 자리 가운데를 다시 열면 같은 창문 자리로
      for (const spot of spots) assert.equal(snapToSpot(season, itemId, spot.center.x, spot.center.y).id, spot.id);
    }
  }
});

test("창문 가랜드 줄이기: 보이는 영역을 모르는 예전 그림과 리스는 그대로, 긴 그림만 창 높이 × drop에 맞춘다", () => {
  const {windowDecorFit} = globalThis.MoodRoomSurface;
  // 이 파일은 새 그림 등록(item-art-sheets.js)을 불러오지 않음: 예전 48칸 그림 기준
  for (const season of Object.keys(WINDOWS)) {
    for (const itemId of Object.keys(WINDOW_DECOR)) {
      for (const spot of itemSpots(season, itemId).filter((s) => s.window)) {
        assert.equal(spot.window.contentBottom, null, `${season} ${itemId}`);
        assert.equal(windowDecorFit(spot.window, 30), 1, `${season} ${itemId}`);
        assert.ok(spot.window.height > 0, `${season} ${itemId} 창 높이`);
      }
    }
  }
  const win = { drop: 0.5, height: 20, contentTop: 0.25, contentBottom: 0.75 };
  // 보이는 높이 = 높이 × 0.5, 한도 = 10
  assert.equal(windowDecorFit(win, 16), 1);
  assert.equal(windowDecorFit(win, 20), 1);
  assert.equal(windowDecorFit(win, 40), 0.5);
  assert.equal(windowDecorFit({ ...win, drop: null }, 40), 1);
  assert.equal(windowDecorFit(null, 40), 1);
});

test("침대·소파·의자 위에는 푹신하거나 가벼운 소품만, 책상 위에는 작은 소품 모두 올린다", () => {
  assert.equal(canStackOn("teddy-bear", "bed"), true);
  assert.equal(canStackOn("heart-pillow", "sofa"), true);
  assert.equal(canStackOn("lamp", "bed"), false);
  assert.equal(canStackOn("candle", "armchair"), false);
  assert.equal(canStackOn("lamp", "writing-desk"), true);
  assert.equal(canStackOn("teddy-bear", "writing-desk"), true);
  assert.equal(canStackOn("sofa", "bed"), false);
  assert.equal(canStackOn("cushion", "sofa"), false, "cushion 그림은 바닥용 방석 의자");
  for (const itemId of SOFT_ITEMS) assert.ok(canStack(itemId), itemId);
  for (const hostId of Object.keys(SEAT_TOPS)) assert.equal(canStack(hostId), false, hostId);
  // 모니터·데스크톱은 크기 기준보다 크지만 책상용 기기라 책상·테이블에만 올림
  const {DESK_ITEMS} = globalThis.MoodRoomSurface;
  for (const itemId of DESK_ITEMS) {
    assert.ok(canStack(itemId), itemId);
    for (const hostId of Object.keys(TABLE_TOPS)) assert.equal(canStackOn(itemId, hostId), true, `${itemId} ${hostId}`);
    for (const hostId of Object.keys(SEAT_TOPS)) assert.equal(canStackOn(itemId, hostId), false, `${itemId} ${hostId}`);
  }
  assert.equal(canStack("television"), false, "텔레비전은 바닥에 둠");
  const season = "winter";
  const bed = itemSpots(season, "bed")[0];
  const hosts = new Map(bed.keys.map((key) => [key, "bed"]));
  const onBed = itemSpots(season, "teddy-bear").find((spot) => bed.keys.includes(spot.keys[0]));
  assert.ok(occupiedCells(onBed, "teddy-bear", hosts).every((cell) => cell.startsWith("table-top/")), "곰인형은 침대 위");
  assert.ok(occupiedCells(onBed, "lamp", hosts).every((cell) => cell.startsWith("floor/")), "조명은 침대 칸에 못 놓음(침대와 겹침)");
});

test("2칸 러그 위에 1칸 아이템이 혼자 있으면 러그 한가운데에 보인다", () => {
  const season = "winter";
  const rug = itemSpots(season, "round-rug")[5];
  const cell = (index) => itemSpots(season, "tea-table").find((spot) => spot.keys[0] === rug.keys[index]);
  const entries = [
    {id: "rug", itemId: "round-rug", spot: rug},
    {id: "table", itemId: "tea-table", spot: cell(0)},
    {id: "cup", itemId: "teacup-saucer", spot: cell(0), stacked: true},
  ];
  assert.deepEqual([...rugCenters(entries)].map(([id, spot]) => [id, spot.id]), [["table", rug.id]]);
  // 둘이면 각자 제 칸에
  assert.equal(rugCenters([...entries, {id: "chair", itemId: "armchair", spot: cell(1)}]).size, 0);
  // 2칸 가구는 러그 가운데로 옮기지 않음
  const sofa = itemSpots(season, "sofa").find((spot) => spot.keys.join() === rug.keys.join());
  if (sofa) assert.equal(rugCenters([entries[0], {id: "sofa", itemId: "sofa", spot: sofa}]).size, 0);
  assert.equal(rugCenters([entries[1]]).size, 0, "러그가 없으면 그대로");
});

test("빛 내는 아이템은 그림 안의 빛나는 곳과 색을 가진다", () => {
  for (const [itemId, light] of Object.entries(LIGHT_ITEMS)) {
    assert.ok(light.x > 0 && light.x < 1 && light.y > 0 && light.y < 1, itemId);
    assert.ok(light.size > 0, itemId);
    assert.match(light.color, /^\d{1,3} \d{1,3} \d{1,3}$/, itemId);
    readFileSync(new URL(`../public/minihome/assets/items/${itemId}-${ITEM_SEASONS[itemId] ?? "winter"}.png`, import.meta.url));
  }
  assert.ok(itemScale("teddy-bear") < 0.7 && itemScale("gift-stack") < 0.8);
});

// 8비트 RGBA PNG(아이템 그림 형식)에서 알파가 24 넘는 픽셀의 영역 [x0, y0, x1, y1]
function pngBounds(path) {
  const png = readFileSync(path);
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  assert.equal(png[24], 8, path);
  assert.equal(png[25], 6, path);
  const chunks = [];
  for (let pos = 8; pos < png.length;) {
    const length = png.readUInt32BE(pos);
    if (png.toString("latin1", pos + 4, pos + 8) === "IDAT") chunks.push(png.subarray(pos + 8, pos + 8 + length));
    pos += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(chunks));
  const stride = width * 4;
  const rows = [];
  let prev = new Uint8Array(stride);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    const row = Uint8Array.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let i = 0; i < stride; i += 1) {
      const left = i >= 4 ? row[i - 4] : 0;
      const up = prev[i];
      const corner = i >= 4 ? prev[i - 4] : 0;
      const p = left + up - corner;
      const paeth = Math.abs(p - left) <= Math.abs(p - up) && Math.abs(p - left) <= Math.abs(p - corner) ? left
        : Math.abs(p - up) <= Math.abs(p - corner) ? up : corner;
      const add = [0, left, up, (left + up) >> 1, paeth][filter];
      row[i] = (row[i] + add) & 255;
    }
    rows.push(row);
    prev = row;
  }
  let [x0, y0, x1, y1] = [width, height, 0, 0];
  rows.forEach((row, y) => {
    for (let x = 0; x < width; x += 1) {
      if (row[x * 4 + 3] > 24) [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x + 1), Math.max(y1, y + 1)];
    }
  });
  return [x0, y0, x1, y1];
}

test("그림에서 보이는 영역 표(SPRITE_BOUNDS)는 실제 그림 파일과 같다(그림을 바꾸면 표도 다시 재야 함)", () => {
  const dir = new URL("../public/minihome/assets/items/", import.meta.url);
  const files = readdirSync(dir).filter((name) => name.endsWith(".png"));
  let checked = 0;
  for (const name of files) {
    const match = name.match(/^([a-z0-9-]+?)-(spring|summer|autumn|winter)(?:-(front-side|back-side|back))?\.png$/);
    if (!match) continue;
    const [, itemId, , direction] = match;
    const expected = direction ? SPRITE_BOUNDS[`${itemId}/${direction}`] ?? SPRITE_BOUNDS[itemId] : SPRITE_BOUNDS[itemId];
    assert.deepEqual(pngBounds(new URL(name, dir)), expected, name);
    checked += 1;
  }
  assert.ok(checked >= 500, `${checked}개`);
});

test("크기·기준점: 세워 두는 아이템은 보이는 아래 끝이 칸 기준점에, 벽 장식·러그는 보이는 가운데가 칸 가운데에", () => {
  const aspect = 1.3;
  const close = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 1e-9, `${message}: ${actual} ≠ ${expected}`);
  for (const season of SEASONS) {
    for (const [itemId, flipped] of [["bed", false], ["sofa", true], ["plant", false], ["floor-lamp", true]]) {
      const spot = itemSpots(season, itemId)[3];
      const box = itemLayout(itemId, spot, aspect, {flipped});
      const [x0, , x1, y1] = SPRITE_BOUNDS[itemId];
      const middle = flipped ? 48 - (x0 + x1) / 2 : (x0 + x1) / 2;
      close(box.x - box.width / 2 + (middle / 48) * box.width, spot.base.x, `${season} ${itemId} x`);
      close(box.y - box.height / 2 + (y1 / 48) * box.height, spot.base.y, `${season} ${itemId} 아래 끝`);
      // 기준점은 칸 가운데와 앞 꼭짓점 사이(칸 안)
      assert.ok(spot.base.y > spot.center.y && spot.base.y < spot.front.y, `${season} ${itemId}`);
    }
    for (const itemId of ["picture", "ribbon-mirror", "check-rug"]) {
      const spot = itemSpots(season, itemId)[0];
      const box = itemLayout(itemId, spot, aspect);
      const [x0, y0, x1, y1] = SPRITE_BOUNDS[itemId];
      close(box.x - box.width / 2 + ((x0 + x1) / 96) * box.width, spot.center.x, `${season} ${itemId} x`);
      close(box.y - box.height / 2 + ((y0 + y1) / 96) * box.height, spot.center.y, `${season} ${itemId} y`);
    }
  }
});

test("상대 크기: 같은 방에서 보이는 넓이가 침대 > 소파 > 안락의자 > 스탠드 > 마우스, 1칸 소품은 타일보다 좁다", () => {
  const aspect = 1.3;
  for (const season of SEASONS) {
    const width = (itemId) => itemLayout(itemId, itemSpots(season, itemId)[0], aspect).contentWidth;
    const area = (itemId) => {
      const [, y0, , y1] = SPRITE_BOUNDS[itemId];
      return width(itemId) * (y1 - y0) * itemLayout(itemId, itemSpots(season, itemId)[0], aspect).px;
    };
    const tile = itemSpots(season, "plant")[0].width;
    assert.ok(area("bed") > area("sofa") && area("sofa") > area("armchair"), season);
    assert.ok(area("armchair") > area("lamp") && area("lamp") > area("mouse"), season);
    for (const itemId of ["lamp", "mouse", "candle", "teacup-saucer", "plant", "armchair"]) {
      assert.ok(width(itemId) < tile, `${season} ${itemId}`);
    }
    // 크기 상자를 넘지 않음: 보이는 높이 ≤ boxH × 타일 너비
    for (const itemId of ["bed", "bookshelf", "floor-lamp", "holiday-tree"]) {
      const spot = itemSpots(season, itemId)[0];
      const box = itemLayout(itemId, spot, aspect);
      const [, y0, , y1] = SPRITE_BOUNDS[itemId];
      const unit = spot.width / ((spot.footprint.na + spot.footprint.nb) / 2);
      assert.ok((y1 - y0) * box.px <= itemSize(itemId).boxH * unit + 1e-9, `${season} ${itemId}`);
    }
  }
});

test("새 규격 그림(ITEM_ART)을 등록하면 타일 64px 규격으로 크기를 정하고 anchor를 칸 앞 꼭짓점에 맞춘다", () => {
  ITEM_ART.bed = {canvas: [176, 136], pad: [8, 4]};
  try {
    for (const season of SEASONS) {
      // 정면: a 방향 2칸(깊이) → 앞 꼭짓점 x = 8 + 2 × 32, 옆: a 방향 3칸(가로) → 8 + 3 × 32
      for (const [direction, anchorX] of [[0, 72], [1, 104]]) {
        const spot = itemSpots(season, "bed", direction)[0];
        const box = itemLayout("bed", spot, 1.3, {direction});
        // 3×2 칸 마름모 너비 = (3 + 2) × 32px
        assert.ok(Math.abs(box.px - spot.width / 160) < 1e-9, season);
        assert.ok(Math.abs(box.x - box.width / 2 + anchorX * box.px - spot.front.x) < 1e-9, `${season} ${direction}`);
        assert.ok(Math.abs(box.y - box.height / 2 + (132 / 136) * box.height - spot.front.y) < 1e-9, season);
        assert.equal(box.ratio, 176 / 136);
      }
    }
  } finally {
    delete ITEM_ART.bed;
  }
});

test("앞뒤 순서: 차지한 칸의 앞 꼭짓점이 앞에 있을수록 위(큰 가구 바로 앞 소품은 가구 위, 뒤 소품은 가구 아래)", () => {
  const season = "winter";
  const bed = snapToSpot(season, "bed", 40, 70);
  const [a, b] = bed.keys[0].split(":").map(Number);
  const cells = bed.keys.map((key) => key.split(":").map(Number));
  const maxA = Math.max(...cells.map((cell) => cell[0]));
  const maxB = Math.max(...cells.map((cell) => cell[1]));
  const plant = (ka, kb) => itemSpots(season, "plant").find((spot) => spot.keys[0] === `${ka}:${kb}`);
  const front = plant(maxA + 1, maxB);
  const behind = plant(a - 1, b);
  const order = (spot) => itemLayer("floor", false, spot.front.y);
  if (front) assert.ok(order(front) > order(bed));
  if (behind) assert.ok(order(behind) < order(bed));
  assert.ok(front || behind);
});

test("방 구조 규격: 화면 틀 464×320(방 안쪽을 당겨 보여 줌), 배경 그림에서 잰 68×25 타일 9×9, 네 계절이 같은 구조", () => {
  assert.deepEqual(ROOM_LAYOUT.canvas, [464, 320]);
  assert.deepEqual(ROOM_LAYOUT.tile, [68, 25]);
  assert.equal(ROOM_LAYOUT.tiles, 9);
  assert.equal(ROOM_ASPECT, 1.45);
  // 안쪽 모서리 (232, 144)px, 9×9 바닥의 좌우 끝·앞 꼭짓점은 틀 밖
  const near = (p, x, y) => Math.abs(p.x - x) < 1e-9 && Math.abs(p.y - y) < 1e-9;
  for (const season of SEASONS) {
    assert.ok(near(tilePoint(season, 0, 0), 50, 45), season);
    assert.ok(near(tilePoint(season, 9, 9), 50, ((144 + 9 * 25) / 320) * 100), season);
    const t = tilePoint(season, 1, 0);
    assert.ok(Math.abs(t.x - 50 - (34 / 464) * 100) < 1e-9 && Math.abs(t.y - 45 - (12.5 / 320) * 100) < 1e-9, season);
    assert.deepEqual(ROOM_TILES[season], ROOM_TILES.spring);
    assert.deepEqual(ROOM_FLOOR_EDGE[season], ROOM_FLOOR_EDGE.spring);
    assert.deepEqual(WINDOWS[season], WINDOWS.spring);
    assert.deepEqual(DOORS[season], DOORS.spring);
    assert.deepEqual(itemSpots(season, "plant").map((spot) => spot.id), itemSpots("spring", "plant").map((spot) => spot.id));
    // 칸 마름모가 화면 틀 안에 다 들어오는 59칸만 씀(앞 꼭짓점 a+b ≤ 12, 좌우 |a−b| ≤ 5)
    const spots = itemSpots(season, "plant");
    assert.equal(spots.length, 59, season);
    for (const spot of spots) {
      for (const p of spot.polygon) assert.ok(p.x >= -1e-6 && p.x <= 100 + 1e-6 && p.y <= 100 + 1e-6, `${season} ${spot.id}`);
    }
  }
  assert.ok(Math.abs(WALL_HEIGHT - 47.5) < 1e-9);
});

test("예전 방 좌표로 저장된 배치도 새 방의 가장 가까운 빈칸 자리로 옮겨진다(저장 형식은 그대로)", () => {
  // 예전 방(바닥 경계·타일이 계절마다 달랐음)에서 저장된 x·y(%) 예시
  const old = [["bed", 25, 62], ["sofa", 78, 80], ["plant", 20, 88], ["round-rug", 55, 78], ["clock", 60, 25],
    ["picture", 30, 28], ["string-lights", 78, 22], ["pendant", 50, 15], ["bookshelf", 12, 70], ["armchair", 95, 95]];
  for (const season of SEASONS) {
    for (const [itemId, x, y] of old) {
      for (const direction of [0, 1]) {
        const spot = snapToSpot(season, itemId, x, y, ROOM_ASPECT, direction);
        assert.ok(spot, `${season} ${itemId}`);
        assert.ok(itemSpots(season, itemId, direction).includes(spot));
        // 새 자리의 가운데를 다시 저장하면 같은 자리로 돌아옴
        assert.equal(snapToSpot(season, itemId, spot.center.x, spot.center.y, ROOM_ASPECT, direction), spot);
      }
    }
  }
});

test("방 배경: 네 계절 모두 최종 PNG(1392×960, 방 틀 비율)를 쓰고, 임시 SVG 배경도 방 구조 규격으로 그릴 수 있다", () => {
  for (const season of SEASONS) {
    assert.equal(ROOM_BACKGROUND_FILES[season], `assets/rooms/room-${season}.png`, season);
    assert.ok(!isPlaceholder(season));
    assert.equal(roomArtUrl(season), ROOM_BACKGROUND_FILES[season]);
    const file = readFileSync(new URL(`../public/minihome/${ROOM_BACKGROUND_FILES[season]}`, import.meta.url));
    assert.deepEqual([file.readUInt32BE(16), file.readUInt32BE(20)], [1392, 960], season);
    const svg = roomArtSvg(season);
    assert.ok(svg.includes('viewBox="0 0 464 320"'), season);
    // 바닥 타일(틀 밖까지 12×12장) + 벽 아래 그늘
    assert.equal((svg.match(/<polygon /g) ?? []).length, 144 + 1, season);
  }
});

test("예전 좌표가 같은 칸으로 모이면 겹친 아이템만 가까운 빈칸으로 옮기고 아무것도 지우지 않는다", () => {
  const spot = itemSpots("winter", "plant").find((s) => s.id === "floor/4:4");
  const desk = itemSpots("winter", "writing-desk").find((s) => s.id === "floor/2:6,2:7");
  const placements = [
    {id: "a", itemId: "plant", x: spot.center.x, y: spot.center.y},
    {id: "b", itemId: "floor-lamp", x: spot.center.x + 0.3, y: spot.center.y + 0.2},
    {id: "c", itemId: "round-rug", x: spot.center.x, y: spot.center.y},
    {id: "lamp", itemId: "lamp", x: desk.center.x, y: desk.center.y},
    {id: "desk", itemId: "writing-desk", x: desk.center.x, y: desk.center.y, flipped: true},
  ];
  const before = JSON.parse(JSON.stringify(placements));
  const moved = settlePlacements("winter", placements);
  assert.equal(moved, 1);
  assert.equal(placements.length, 5);
  // 먼저 저장된 화분은 그대로, 같은 칸의 플로어 램프만 옆 칸으로. 러그 위·책상 위는 겹침이 아님
  assert.deepEqual(placements[0], before[0]);
  assert.notDeepEqual([placements[1].x, placements[1].y], [before[1].x, before[1].y]);
  assert.deepEqual(placements.slice(2), before.slice(2));
  const keys = placements.slice(0, 2).map((p) => snapToSpot("winter", p.itemId, p.x, p.y).keys[0]);
  assert.notEqual(keys[0], keys[1]);
  // 다시 맞춰도 더 옮기지 않음
  assert.equal(settlePlacements("winter", placements), 0);
});
