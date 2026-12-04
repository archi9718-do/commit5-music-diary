// 방 배경에서 아이템이 왼쪽 벽·오른쪽 벽·바닥 중 어디에 있는지 가르는 계산.
// 미니홈피(app.js)는 일반 스크립트라 전역(MoodRoomSurface)으로 쓰고, 시험(frontend/tests)도 같은 파일을 불러옵니다.
(() => {
  // 계절별 방 배경에서 벽과 바닥이 만나는 세 점(%): 왼쪽 끝 높이, 모서리 위치, 오른쪽 끝 높이
  const ROOM_FLOOR_EDGE = {
    spring: { leftY: 73, cornerX: 50, cornerY: 42, rightY: 76 },
    summer: { leftY: 76, cornerX: 50, cornerY: 50, rightY: 81 },
    autumn: { leftY: 76, cornerX: 47, cornerY: 48, rightY: 80 },
    winter: { leftY: 71, cornerX: 50, cornerY: 46, rightY: 72 },
  };

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  // 그 위치의 면(surface)과, 벽 기울기 계산에 쓰는 값
  function roomSurface(season, x, y) {
    const { leftY, cornerX, cornerY, rightY } = ROOM_FLOOR_EDGE[season];
    const onRight = x >= cornerX;
    const slope = onRight ? (rightY - cornerY) / (100 - cornerX) : (cornerY - leftY) / cornerX;
    const floorY = cornerY + (x - cornerX) * slope;
    const surface = y >= floorY ? "floor" : onRight ? "right-wall" : "left-wall";
    const wallWidth = onRight ? 100 - cornerX : cornerX;
    const distanceFromCorner = clamp(Math.abs(x - cornerX) / wallWidth, 0, 1);
    return { surface, onRight, slope, floorY, distanceFromCorner };
  }

  // 겹침 순서: 벽 장식 < 바닥에 까는 것(러그 등) < 세워 두는 가구, 같은 층에서는 앞쪽(아래)일수록 위
  function itemLayer(surface, flatOnFloor, y) {
    const layer = surface === "floor" ? (flatOnFloor ? 1000 : 2000) : 0;
    return layer + Math.round(y * 10);
  }

  globalThis.MoodRoomSurface = { ROOM_FLOOR_EDGE, roomSurface, itemLayer };
})();
