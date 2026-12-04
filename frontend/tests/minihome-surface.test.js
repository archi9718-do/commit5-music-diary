import test from "node:test";
import assert from "node:assert/strict";
import "../public/minihome/room-surface.js";
import {readFileSync} from "node:fs";
import {ITEM_SEASONS as APP_ITEM_SEASONS, itemSpriteSeason} from "../src/minihomeItems.js";

const {ROOM_FLOOR_EDGE, WALL_ITEMS, FLAT_WALL_ITEMS, FLOOR_COVERINGS, ITEM_SEASONS, ITEM_SCALES, roomSurface, itemSurface, fitToSurface, itemScale, spriteSeason, itemLayer} = globalThis.MoodRoomSurface;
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

test("경계선 바로 위·아래를 가른다(봄 방 왼쪽 끝 높이 73%)", () => {
  assert.equal(roomSurface("spring", 0, 72.9).surface, "left-wall");
  assert.equal(roomSurface("spring", 0, 73).surface, "floor");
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

test("서 있는 가구는 벽 위치에 놓아도 바닥으로 내려온다", () => {
  for (const season of SEASONS) {
    for (const [x, y] of [[10, 20], [50, 10], [90, 30], [20, 60]]) {
      const fitted = fitToSurface(season, "bookshelf", x, y);
      assert.equal(fitted.x, x);
      assert.equal(roomSurface(season, fitted.x, fitted.y).surface, "floor", `${season} ${x},${y}`);
    }
    // 이미 바닥이면 그대로
    assert.deepEqual(fitToSurface(season, "bed", 30, 90), {x: 30, y: 90});
  }
});

test("벽 장식은 바닥 위치에 놓아도 벽으로 올라간다", () => {
  for (const season of SEASONS) {
    for (const itemId of ["clock", "hanging-plant", "pendant"]) {
      for (const [x, y] of [[10, 90], [50, 70], [90, 92]]) {
        const fitted = fitToSurface(season, itemId, x, y);
        assert.notEqual(roomSurface(season, fitted.x, fitted.y).surface, "floor", `${season} ${itemId} ${x},${y}`);
        assert.ok(fitted.y >= 8, "방 위쪽 끝을 넘지 않음");
      }
    }
    assert.deepEqual(fitToSurface(season, "picture", 20, 30), {x: 20, y: 30});
  }
});

test("한 번 맞춘 위치는 다시 맞춰도 그대로다", () => {
  for (const season of SEASONS) {
    for (const itemId of ["sofa", "wreath"]) {
      const once = fitToSurface(season, itemId, 37, 55);
      assert.deepEqual(fitToSurface(season, itemId, once.x, once.y), once);
    }
  }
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

test("가구는 아래 끝이 벽과 바닥 경계에 닿을 때까지 벽에 붙일 수 있다", () => {
  for (const season of SEASONS) {
    const {floorY} = roomSurface(season, 50, 0);
    // 가운데에서 아래 끝까지 10%인 소파: 가운데는 경계보다 위(벽 쪽)에 있어도 됨
    const fitted = fitToSurface(season, "sofa", 50, 5, 10);
    assert.ok(Math.abs(fitted.y + 10 - (floorY + 1)) < 0.01, `${season} 아래 끝이 경계 바로 아래`);
    assert.ok(fitted.y < floorY, "가운데는 벽 쪽");
    // 그래도 면은 바닥
    assert.equal(itemSurface(season, "sofa", 50), "floor");
  }
});

test("벽 장식은 아래 끝이 바닥에 걸치지 않는다", () => {
  for (const season of SEASONS) {
    const {floorY} = roomSurface(season, 20, 0);
    const fitted = fitToSurface(season, "clock", 20, 95, 6);
    assert.ok(fitted.y + 6 <= floorY - 1 + 0.01, season);
    assert.equal(itemSurface(season, "clock", 20), "left-wall");
    assert.equal(itemSurface(season, "clock", 80), "right-wall");
  }
});
