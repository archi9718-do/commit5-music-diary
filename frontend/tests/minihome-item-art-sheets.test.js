import test from "node:test";
import assert from "node:assert/strict";
import {existsSync, readFileSync} from "node:fs";
import "../public/minihome/room-surface.js";
import "../public/minihome/item-art-v2.js";
import "../public/minihome/item-art-sheets.js";
import "../public/minihome/item-art-seasons.js";

const {ITEM_ART, SPRITE_BOUNDS, itemSpritePath, spriteSeason, WALL_ITEMS} = globalThis.MoodRoomSurface;
const SEASONS = ["spring", "summer", "autumn", "winter"];
const file = (path) => new URL(`../public/minihome/${path}`, import.meta.url);
const pngSize = (path) => {
  const buf = readFileSync(file(path));
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
};
// 미니홈피 아이템 목록(app.js ITEMS)의 id
const catalogIds = () => [...readFileSync(file("app.js"), "utf8").matchAll(/\{ id: "([a-z0-9-]+)", name: "/g)].map((m) => m[1]);

test("아이템 목록의 모든 아이템에 그림이 있다: 새 그림이 100종 이상, 나머지는 예전 48칸 그림", () => {
  const ids = catalogIds();
  const withArt = ids.filter((itemId) => ITEM_ART[itemId]?.src);
  assert.ok(withArt.length >= 100, `새 그림 ${withArt.length}종`);
  // 새 그림이 아직 없는 아이템(카탈로그 확장으로 들어온 것)은 예전 그림 파일과 보이는 영역 표가 있어야 화면에 맞게 그려짐
  for (const itemId of ids.filter((id) => !withArt.includes(id))) {
    assert.ok(SPRITE_BOUNDS[itemId], `${itemId} 보이는 영역`);
    for (const season of SEASONS) assert.ok(existsSync(file(itemSpritePath(itemId, season))), `${itemId} ${season}`);
  }
});

test("새 그림: 모든 계절 파일이 있고 캔버스·기준점·채움 값이 그림 크기와 맞는다", () => {
  for (const [itemId, art] of Object.entries(ITEM_ART)) {
    const paths = new Set(SEASONS.map((season) => itemSpritePath(itemId, season)));
    for (const path of paths) {
      assert.ok(existsSync(file(path)), `${itemId}: ${path} 없음`);
      assert.deepEqual(pngSize(path), art.canvas, `${itemId}: ${path} 크기`);
    }
    const [w, h] = art.canvas;
    assert.ok(art.tile > 0, `${itemId} tile`);
    // 벽 장식은 그림 가운데를 칸 가운데에 맞추므로 기준점이 없고, 바닥 아이템은 그림 안쪽 기준점과 채움 값이 있음
    if (WALL_ITEMS.has(itemId)) {
      assert.equal(art.anchor, undefined, `${itemId} 벽 장식 기준점`);
      continue;
    }
    assert.ok(art.anchor[0] > 0 && art.anchor[0] < w && art.anchor[1] > 0 && art.anchor[1] <= h, `${itemId} 기준점`);
    assert.ok(art.fill >= 0 && art.fill <= 1, `${itemId} fill`);
    if (art.top != null) assert.ok(art.top > 0 && art.top < 1, `${itemId} top`);
    assert.ok([0, 1].includes(art.direction), `${itemId} 방향`);
  }
});

test("계절 색 그림: 봄은 원본 그림을 쓰고, 여름·가을·겨울은 같은 폴더의 계절 그림을 쓴다", () => {
  const seasonal = Object.entries(ITEM_ART).filter(([, art]) => art.seasonal);
  assert.ok(seasonal.length > 0);
  for (const [itemId, art] of seasonal) {
    assert.equal(itemSpritePath(itemId, "spring"), art.src, itemId);
    for (const season of ["summer", "autumn", "winter"]) {
      if (spriteSeason(itemId, season) !== season) continue;
      assert.equal(itemSpritePath(itemId, season), art.src.replace(/\.png$/, `-${season}.png`), `${itemId} ${season}`);
    }
  }
  // 계절 표시가 없는 아이템은 네 계절 모두 같은 그림
  for (const [itemId, art] of Object.entries(ITEM_ART)) {
    if (art.seasonal || art.src.includes("{season}")) continue;
    for (const season of SEASONS) assert.equal(itemSpritePath(itemId, season), art.src, `${itemId} ${season}`);
  }
});

test("창문 가랜드 새 그림: 보이는 영역이 등록되고, 창 높이 × drop보다 길게 내려오지 않게 줄인다", () => {
  const {WINDOW_DECOR, WINDOWS, ROOM_ASPECT, windowSpots, windowDecorFit} = globalThis.MoodRoomSurface;
  for (const [itemId, decor] of Object.entries(WINDOW_DECOR)) {
    const art = ITEM_ART[itemId];
    // 보이는 영역은 그림 안쪽
    const [x0, y0, x1, y1] = art.content;
    assert.ok(0 <= x0 && x0 < x1 && x1 <= art.canvas[0] && 0 <= y0 && y0 < y1 && y1 <= art.canvas[1], `${itemId} content`);
    if (decor.slot !== "top") continue;
    for (const season of SEASONS) {
      for (const spot of windowSpots(season, itemId)) {
        const win = spot.window;
        assert.equal(win.contentTop, y0 / art.canvas[1], `${season} ${itemId} 위 끝`);
        assert.equal(win.contentBottom, y1 / art.canvas[1], `${season} ${itemId} 아래 끝`);
        // app.js windowLayout과 같은 계산: 정사각 그림을 창 너비로 그린 높이(방 높이 %)
        const full = spot.width * ROOM_ASPECT;
        const fit = windowDecorFit(win, full);
        const visible = full * fit * (win.contentBottom - win.contentTop);
        assert.ok(fit > 0 && fit <= 1, `${season} ${itemId} 비율`);
        assert.ok(visible <= decor.drop * win.height + 1e-9, `${season} ${itemId}: ${visible} > ${decor.drop * win.height}`);
        // 줄였다면 한도에 딱 맞음(필요 이상 줄이지 않음)
        if (fit < 1) assert.ok(Math.abs(visible - decor.drop * win.height) < 1e-9, `${season} ${itemId} 한도에 맞춤`);
        // 사진 가랜드 새 그림은 창 높이의 약 0.7~0.76배로 길어서 실제로 줄어듦
        if (itemId === "photo-garland") assert.ok(fit < 0.9, `${season} ${itemId} 줄지 않음: ${fit}`);
      }
    }
  }
});
