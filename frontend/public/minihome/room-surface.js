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

  // 키보드로 처음 놓을 때 사용할 벽걸이 분류. 자유 배치의 각도는 실제 위치로 정합니다.
  const FLAT_WALL_ITEMS = new Set([
    "picture", "clock", "memo-grid", "photo-garland", "ribbon-mirror", "wreath", "string-lights",
    "cloud-wall-shelf", "macrame-wall-hanging", "pressed-flower-frame", "moon-phase-mobile",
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
  // 아이템별 기본 크기 비율(사용자가 고른 크기 50~150%에 곱함). 적지 않은 아이템은 1(화분·의자 정도)
  const ITEM_SCALES = {
    // 큰 가구·계절 소품
    bed: 1.4, sofa: 1.35, bookshelf: 1.35, "record-shelf": 1.3, sideboard: 1.3, dresser: 1.25, drums: 1.3,
    jukebox: 1.3, "holiday-tree": 1.35, "cherry-tree": 1.4, "surf-set": 1.3, "beach-chair": 1.3, "lemonade-cart": 1.3,
    "check-rug": 1.35, "round-rug": 1.25, "writing-desk": 1.25, armchair: 1.2, "rocking-chair": 1.2,
    "standing-mirror": 1.2, "floor-lamp": 1.2, "tea-table": 1.1, trolley: 1.1, snowman: 1.1, "ski-set": 1.1,
    // 보통보다 조금 작은 것
    desk: 0.9, hydrangea: 0.9, monitor: 0.85, microphone: 0.85, "film-projector": 0.85, "gingham-ottoman": 0.85,
    speakers: 0.8, record: 0.8, "record-crate": 0.8, "step-stool": 0.8, "paper-globe-lamp": 0.8, "teddy-bear": 0.7,
    "snow-lantern": 0.8, "gift-stack": 0.8, "umbrella-stand": 0.8,
    // 작은 소품
    flower: 0.75, sunflowers: 0.75, "maple-vase": 0.75, "cotton-vase": 0.75, cushion: 0.75, "heart-pillow": 0.75,
    laptop: 0.75, radio: 0.75, violin: 0.75, accordion: 0.75, "headphone-stand": 0.75, pumpkin: 0.65,
    pinwheel: 0.75, "picnic-basket": 0.75,
    lamp: 0.7, lantern: 0.7, "shell-lamp": 0.7, "mushroom-lamp": 0.7, tulips: 0.7, "fern-terrarium": 0.7,
    "computer-keyboard": 0.7, "cassette-player": 0.7, trumpet: 0.7, "heart-desk-fan": 0.7, "sleepy-rabbit": 0.7,
    "pastel-book-stack": 0.7,
    headphones: 0.65, "rotary-phone": 0.65, "cactus-pot": 0.65, "daisy-vase": 0.65, "star-nightlight": 0.65,
    "moon-nightlight": 0.65,
    candle: 0.6, snowglobe: 0.6, camera: 0.6, vinyl: 0.6, "digital-clock": 0.6, "succulent-pot": 0.6,
    "heart-jewelry-box": 0.6, "strawberry-shortcake": 0.6,
    "teacup-saucer": 0.55, handheld: 0.45, "cassette-tape": 0.45, mouse: 0.4,
    // 벽 장식(전구 가랜드는 길어서 1)
    picture: 0.8, clock: 0.7, "memo-grid": 0.85, "photo-garland": 0.9, "ribbon-mirror": 0.8, wreath: 0.8,
    "hanging-plant": 0.85, pendant: 0.85,
  };

  // 벽과 바닥 경계에서 이만큼(%) 떨어뜨려 어느 면인지 분명하게 함
  const SURFACE_GAP = 1;

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  // 그 위치의 면(surface)과, 벽 기울기 계산에 쓰는 값
  function roomSurface(season, x, y) {
    const { leftY, cornerX, cornerY, rightY } = ROOM_FLOOR_EDGE[season];
    const onRight = x >= cornerX;
    const leftSlope = (cornerY - leftY) / cornerX;
    const rightSlope = (rightY - cornerY) / (100 - cornerX);
    const slope = onRight ? rightSlope : leftSlope;
    const floorY = cornerY + (x - cornerX) * slope;
    const surface = y >= floorY ? "floor" : onRight ? "right-wall" : "left-wall";
    const wallWidth = onRight ? 100 - cornerX : cornerX;
    const distanceFromCorner = clamp(Math.abs(x - cornerX) / wallWidth, 0, 1);
    return { surface, onRight, cornerX, slope, leftSlope, rightSlope, floorY, distanceFromCorner };
  }

  // 아이템이 붙는 면은 위치가 아니라 종류로 정함: 벽 아이템은 왼쪽·오른쪽 벽, 나머지는 바닥
  function itemSurface(season, itemId, x) {
    if (!WALL_ITEMS.has(itemId)) return "floor";
    return x >= ROOM_FLOOR_EDGE[season].cornerX ? "right-wall" : "left-wall";
  }

  // 아이템이 놓일 수 있는 곳으로 위치(가운데 점)를 맞춤. baseOffset은 가운데에서 그림 아래 끝까지의 거리(%).
  // - 바닥 아이템: 아래 끝이 벽과 바닥 경계까지 올라갈 수 있음(가구를 벽에 딱 붙일 수 있음)
  // - 벽 아이템: 아래 끝이 경계 밑으로 내려가지 않음(벽 장식이 바닥에 걸치지 않음)
  function fitToSurface(season, itemId, x, y, baseOffset = 0) {
    const { floorY } = roomSurface(season, x, y);
    const fitted = WALL_ITEMS.has(itemId)
      ? Math.max(8, Math.min(y, floorY - SURFACE_GAP - baseOffset))
      : Math.max(y, floorY + SURFACE_GAP - baseOffset);
    return { x, y: Math.round(fitted * 100) / 100 };
  }

  function itemScale(itemId) {
    return ITEM_SCALES[itemId] ?? 1;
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
    ROOM_FLOOR_EDGE, FLAT_WALL_ITEMS, WALL_ITEMS, FLOOR_COVERINGS, ITEM_SEASONS, ITEM_SCALES,
    roomSurface, itemSurface, fitToSurface, itemScale, spriteSeason, itemLayer,
  };
})();
