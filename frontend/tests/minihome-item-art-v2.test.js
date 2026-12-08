import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import "../public/minihome/room-surface.js";
import "../public/minihome/item-art-v2.js";

const {ITEM_ART, itemLayout, itemSpots, itemSpritePath, itemFootprint} = globalThis.MoodRoomSurface;
const CORE = ["bed", "sofa", "bookshelf", "writing-desk", "desk", "armchair", "tea-table", "record-shelf", "floor-lamp", "round-rug"];
const pngSize = (path) => {
  const buf = readFileSync(new URL(`../public/minihome/${path}`, import.meta.url));
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
};

test("핵심 10종 새 그림: 파일이 있고 캔버스·기준점이 그림 크기와 맞는다", () => {
  assert.deepEqual(Object.keys(ITEM_ART).sort(), [...CORE].sort());
  for (const itemId of CORE) {
    const art = ITEM_ART[itemId];
    assert.equal(itemSpritePath(itemId, "winter", 1), art.src, itemId);
    assert.deepEqual(pngSize(art.src), art.canvas, itemId);
    assert.ok(art.anchor[0] > 0 && art.anchor[0] < art.canvas[0] && art.anchor[1] > 0 && art.anchor[1] <= art.canvas[1], itemId);
    assert.ok(art.fill >= 0 && art.fill <= 1, itemId);
  }
});

test("새 그림의 기준점은 칸 앞 꼭짓점(작은 그림은 칸 가운데 쪽)에 닿고, 엇갈린 방향은 좌우 반전된다", () => {
  const aspect = 1.44;
  for (const itemId of CORE) {
    const art = ITEM_ART[itemId];
    for (const direction of [0, 1, 2, 3]) {
      const spot = itemSpots("spring", itemId, direction)[10];
      const box = itemLayout(itemId, spot, aspect, {direction});
      const mirrored = Math.abs(direction - art.direction) % 2 === 1;
      assert.equal(box.mirrored, mirrored, `${itemId} ${direction}`);
      const ax = mirrored ? art.canvas[0] - art.anchor[0] : art.anchor[0];
      const anchorX = box.x - box.width / 2 + (ax / art.canvas[0]) * box.width;
      const anchorY = box.y - box.height / 2 + (art.anchor[1] / art.canvas[1]) * box.height;
      const expected = {
        x: spot.center.x + (spot.front.x - spot.center.x) * art.fill,
        y: spot.center.y + (spot.front.y - spot.center.y) * art.fill,
      };
      assert.ok(Math.abs(anchorX - expected.x) < 1e-6 && Math.abs(anchorY - expected.y) < 1e-6, `${itemId} ${direction}`);
      // 그림 밀도가 같음: 타일 한 칸 너비가 칸 마름모 너비와 같게 보임
      const {na, nb} = itemFootprint(itemId, direction);
      assert.ok(Math.abs(box.px * art.tile * (na + nb) / 2 - spot.width) < 1e-6, `${itemId} 크기`);
    }
  }
});

test("가구끼리 자연스러운 크기 순서: 침대 > 소파 > 안락의자 > 의자, 책장이 가장 높다", () => {
  const room = (itemId) => {
    const spot = itemSpots("spring", itemId)[10];
    const box = itemLayout(itemId, spot, 1.44);
    return {w: box.width, h: box.height};
  };
  assert.ok(room("bed").w > room("sofa").w && room("sofa").w > room("armchair").w && room("armchair").w > room("desk").w);
  for (const itemId of CORE) if (itemId !== "bookshelf") assert.ok(room("bookshelf").h >= room(itemId).h, itemId);
});

test("2차 그림(새 바닥 비율): 9종은 items-v3, 2차를 받지 못한 티 테이블은 1차 그림", () => {
  for (const itemId of CORE) {
    const folder = itemId === "tea-table" ? "items-v2" : "items-v3";
    assert.equal(ITEM_ART[itemId].src, `assets/${folder}/${itemId}.png`, itemId);
  }
});
