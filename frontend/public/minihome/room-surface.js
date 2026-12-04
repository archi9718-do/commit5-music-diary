// 방 배경에서 아이템이 왼쪽 벽·오른쪽 벽·바닥 중 어디에 있는지 가르는 계산과 아이템별 규칙.
// 미니홈피(app.js)는 일반 스크립트라 전역(MoodRoomSurface)으로 쓰고, 시험(frontend/tests)도 같은 파일을 불러옵니다.
(() => {
  // 계절별 방 배경에서 벽과 바닥이 만나는 세 점(%): 왼쪽 끝 높이, 모서리 위치, 오른쪽 끝 높이
  const ROOM_FLOOR_EDGE = {
    spring: { leftY: 73, cornerX: 50, cornerY: 42, rightY: 76 },
    summer: { leftY: 76, cornerX: 50, cornerY: 50, rightY: 81 },
    autumn: { leftY: 76, cornerX: 47, cornerY: 48, rightY: 80 },
    winter: { leftY: 71, cornerX: 50, cornerY: 46, rightY: 72 },
  };

  // 벽에 거는 아이템: 벽에만 놓임(앞의 7종은 벽에 납작하게 붙고, 행잉 화분·펜던트 조명은 매달림). 나머지는 바닥에만 놓임
  const FLAT_WALL_ITEMS = new Set([
    "picture", "clock", "memo-grid", "photo-garland", "ribbon-mirror", "wreath", "string-lights",
  ]);
  const WALL_ITEMS = new Set([...FLAT_WALL_ITEMS, "hanging-plant", "pendant"]);
  // 바닥에 까는 것: 그림자 없이 세워 두는 가구보다 아래에 그림
  const FLOOR_COVERINGS = new Set(["check-rug", "round-rug", "maple-leaves"]);
  // 계절이 정해진 아이템은 방 계절과 상관없이 제 계절 그림을 씀(여름 방의 가을 낙엽이 청록색이 되지 않게)
  const ITEM_SEASONS = {
    "cherry-tree": "spring", pinwheel: "spring", "umbrella-stand": "spring", "picnic-basket": "spring",
    "surf-set": "summer", "beach-chair": "summer", "lemonade-cart": "summer",
    "maple-leaves": "autumn", pumpkin: "autumn", "maple-vase": "autumn",
    snowman: "winter", "holiday-tree": "winter", "snow-lantern": "winter", "gift-stack": "winter", "ski-set": "winter",
  };
  // 벽과 바닥 경계에서 이만큼(%) 떨어뜨려 어느 면인지 분명하게 함
  const SURFACE_GAP = 1;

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

  // 아이템이 놓일 수 있는 면으로 위치를 맞춤: 벽 아이템은 경계 위로, 나머지는 경계 아래로
  function fitToSurface(season, itemId, x, y) {
    const { floorY } = roomSurface(season, x, y);
    const fitted = WALL_ITEMS.has(itemId) ? Math.min(y, floorY - SURFACE_GAP) : Math.max(y, floorY + SURFACE_GAP);
    return { x, y: Math.round(fitted * 100) / 100 };
  }

  function spriteSeason(itemId, season) {
    return ITEM_SEASONS[itemId] ?? season;
  }

  // 겹침 순서: 벽 장식 < 바닥에 까는 것(러그 등) < 세워 두는 가구, 같은 층에서는 앞쪽(아래)일수록 위
  function itemLayer(surface, flatOnFloor, y) {
    const layer = surface === "floor" ? (flatOnFloor ? 1000 : 2000) : 0;
    return layer + Math.round(y * 10);
  }

  globalThis.MoodRoomSurface = {
    ROOM_FLOOR_EDGE, FLAT_WALL_ITEMS, WALL_ITEMS, FLOOR_COVERINGS, ITEM_SEASONS,
    roomSurface, fitToSurface, spriteSeason, itemLayer,
  };
})();
