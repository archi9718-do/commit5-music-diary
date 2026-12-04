import test from "node:test";
import assert from "node:assert/strict";
import "../public/minihome/room-surface.js";

const {ROOM_FLOOR_EDGE, roomSurface, itemLayer} = globalThis.MoodRoomSurface;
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
