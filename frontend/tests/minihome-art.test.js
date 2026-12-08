import test from "node:test";
import assert from "node:assert/strict";
import {CORE_ART, FLOOR_SLOPE, ART_PX_PER_M, decodePng, encodePng, removeBackground, contentBounds} from "../scripts/minihome-art.mjs";

const {itemFootprint, ITEM_SIZES} = globalThis.MoodRoomSurface;

test("핵심 10종 규격은 크기 표의 차지 칸을 따르고 캔버스에 그림이 들어간다", () => {
  assert.deepEqual(Object.keys(CORE_ART).sort(), [
    "armchair", "bed", "bookshelf", "desk", "floor-lamp", "record-shelf", "round-rug", "sofa", "tea-table", "writing-desk",
  ]);
  for (const [itemId, spec] of Object.entries(CORE_ART)) {
    assert.ok(ITEM_SIZES[itemId], itemId);
    const {na, nb} = itemFootprint(itemId, 0);
    // 그림 예상 높이 + 아래 여백 4 + 위 여백 4 이상이 캔버스 안, 캔버스 높이는 8의 배수
    assert.ok(spec.height + 8 <= spec.canvasH && spec.canvasH % 8 === 0, itemId);
    // 바닥 마름모(방 타일 68×25 비율)가 그림 높이 안에 들어감(러그는 납작해서 마름모보다 낮음)
    if (spec.fit !== "center") assert.ok(spec.height > (na + nb) * 32 * FLOOR_SLOPE, itemId);
  }
});

test("예상 높이는 새 바닥 비율과 실제 높이로 계산한다: 책장 > 침대 > 램프, 1m는 타일 64 기준 약 52.7px", () => {
  assert.ok(Math.abs(FLOOR_SLOPE - 25 / 68) < 1e-12);
  assert.ok(Math.abs(ART_PX_PER_M - (56 * 64) / 68) < 1e-9);
  assert.equal(CORE_ART.bed.height, Math.round(5 * 32 * (25 / 68) + ART_PX_PER_M));
  assert.ok(CORE_ART.bookshelf.height > CORE_ART.bed.height && CORE_ART["floor-lamp"].height > CORE_ART.armchair.height);
});

test("PNG 쓰기·읽기, 단색 배경 제거, 보이는 영역 재기", () => {
  const w = 20;
  const h = 10;
  const rgba = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i += 1) rgba.set([255, 0, 255, 255], i * 4);
  for (let y = 3; y < 8; y += 1) for (let x = 5; x < 12; x += 1) rgba.set([10, 20, 30, 255], (y * w + x) * 4);
  const img = decodePng(encodePng(w, h, rgba));
  assert.equal(img.width, w);
  assert.deepEqual([...img.rgba], [...rgba]);
  const clean = removeBackground(img);
  assert.deepEqual(contentBounds(clean), [5, 3, 12, 8]);
  assert.equal(clean.rgba[3], 0);
});
