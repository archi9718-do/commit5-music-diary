// 방 배경에서 아이템이 왼쪽 벽·오른쪽 벽·바닥 중 어디에 있는지 가르는 계산과 아이템별 규칙.
// 미니홈피(app.js)는 일반 스크립트라 전역(MoodRoomSurface)으로 쓰고, 시험(frontend/tests)도 같은 파일을 불러옵니다.
(() => {
  const SEASON_KEYS = ["spring", "summer", "autumn", "winter"];
  // 방 구조 규격(네 계절 공통). 배경 그림 1장의 원본 크기(px) 기준이며, 화면에서는 방 %로 바꿔 씀.
  // - 바닥: 2:1 아이소메트릭 타일(64×32px) 9×9칸. a는 오른쪽 벽을 따라 오른쪽 아래로, b는 왼쪽 벽을 따라 왼쪽 아래로 커짐
  // - 안쪽 모서리(a=0, b=0)가 corner, 왼쪽 끝(b=9)·오른쪽 끝(a=9)이 그림 좌우 끝, 앞 꼭짓점(a=b=9)이 그림 아래 끝
  // - 벽 높이 wallHeight(px, 바닥 경계선에서 위로). 벽 칸은 바닥 타일 줄과 같은 너비, 줄은 rowBase부터 rowHeight씩 rows줄
  // - 창문·문: 놓인 벽(side), 벽을 따라 차지하는 타일 구간(from~to), 바닥 경계선에서 잰 아래·위 높이(px)
  // 계절마다 다른 것은 배경 그림의 색·창밖 풍경·분위기뿐이고, 칸·창문·문 자리는 모두 같음
  // 화면 틀(canvas)은 9×9 바닥 전체가 아니라 방 안쪽을 당겨 보여 주는 크기(목업처럼 바닥이 화면 아래를 채우고 앞·양 끝은 틀 밖으로).
  // 틀 밖으로 잘리는 칸은 놓을 수 없음(floorCellUsable)
  // 값은 최종 배경 그림(assets/rooms/room-*.png, ChatGPT 제작)에서 잰 것: 바닥 체크무늬 한 칸이 68×25(그림 그대로의 납작한 비율),
  // 모서리는 벽 밑 바닥 타일 꼭짓점, 창문·문은 네 계절 그림의 창틀·문틀을 모두 덮는 범위(벽 칸 단위·바닥에서의 높이)
  const ROOM_LAYOUT = {
    canvas: [464, 320],
    tile: [68, 25],
    tiles: 9,
    corner: [232, 144],
    wallHeight: 152,
    rowBase: 12,
    rowHeight: 32,
    rows: 3,
    windows: [
      { side: "left-wall", from: 3, to: 6.5, bottom: 56, top: 150 },
      { side: "right-wall", from: 2, to: 5, bottom: 52, top: 140 },
    ],
    doors: [{ side: "right-wall", from: 4.7, to: 7, bottom: 0, top: 116 }],
  };
  const [ROOM_W, ROOM_H] = ROOM_LAYOUT.canvas;
  const HALF_TW = ROOM_LAYOUT.tile[0] / 2;
  const HALF_TH = ROOM_LAYOUT.tile[1] / 2;
  // 방 가로:세로 비율(배경 그림과 방 화면이 모두 이 비율)
  const ROOM_ASPECT = ROOM_W / ROOM_H;
  // 타일 좌표(a, b) -> 원본 px
  const layoutPx = (a, b) => [
    ROOM_LAYOUT.corner[0] + (a - b) * HALF_TW,
    ROOM_LAYOUT.corner[1] + (a + b) * HALF_TH,
  ];
  const pctX = (px) => (px / ROOM_W) * 100;
  const pctY = (px) => (px / ROOM_H) * 100;
  const bySeason = (make) => Object.fromEntries(SEASON_KEYS.map((season) => [season, make(season)]));

  // 벽과 바닥이 만나는 세 점(%): 왼쪽 끝 높이, 모서리 위치, 오른쪽 끝 높이(계절 공통 값을 계절별 이름으로도 둠)
  // 벽·바닥 경계선이 그림 왼쪽 끝(x=0)·오른쪽 끝(x=W)에 닿는 높이(경계선 기울기는 타일 높이 ÷ 너비)
  const EDGE_SLOPE = ROOM_LAYOUT.tile[1] / ROOM_LAYOUT.tile[0];
  const FLOOR_EDGE = {
    leftY: pctY(ROOM_LAYOUT.corner[1] + ROOM_LAYOUT.corner[0] * EDGE_SLOPE),
    cornerX: pctX(ROOM_LAYOUT.corner[0]),
    cornerY: pctY(ROOM_LAYOUT.corner[1]),
    rightY: pctY(ROOM_LAYOUT.corner[1] + (ROOM_W - ROOM_LAYOUT.corner[0]) * EDGE_SLOPE),
  };
  const ROOM_FLOOR_EDGE = bySeason(() => FLOOR_EDGE);
  // 벽 높이(방 높이 %)
  const WALL_HEIGHT = pctY(ROOM_LAYOUT.wallHeight);

  // 벽에 거는 아이템: 벽에만 놓임(앞의 11종은 벽에 납작하게 붙고, 행잉 화분·펜던트 조명은 매달림). 나머지는 바닥에만 놓임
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
  // 방 % 좌표(x, y) -> 타일 좌표(a, b) 변환(원근 변환 8개 값 형식, 아이소메트릭이라 마지막 두 값은 0). 정수 a·b가 타일 경계선.
  // a = (X - cx)/tw + (Y - cy)/th, b = (Y - cy)/th - (X - cx)/tw (X·Y는 원본 px, tw·th는 타일 너비·높이)
  const TILE_MATRIX = (() => {
    const [tw, th] = ROOM_LAYOUT.tile;
    const [cx, cy] = ROOM_LAYOUT.corner;
    const ax = ROOM_W / 100 / tw;
    const ay = ROOM_H / 100 / th;
    return [ax, ay, -cx / tw - cy / th, -ax, ay, cx / tw - cy / th, 0, 0];
  })();
  const ROOM_TILES = bySeason(() => TILE_MATRIX);
  // 아이템 크기 규격: [w, d, boxW, boxH]
  // - 바닥 아이템: w×d는 차지하는 타일 수(w는 정면에서 본 가로, d는 깊이). 정면·뒤 방향이면 w칸이 왼쪽 벽과 나란히(b 방향),
  //   옆 방향이면 오른쪽 벽과 나란히(a 방향) 놓임. boxW·boxH는 화면에 보이는 그림의 최대 가로·세로(타일 마름모 너비 = 1)
  // - 벽 아이템: w×d는 벽 칸 가로 수 × 높이 줄 수. boxW·boxH의 단위는 벽 칸 한 칸 너비
  // - 바닥에 까는 것(러그): boxW만 씀(차지한 칸에 맞춰 깖)
  // 지금 그림(48×48)은 모두 긴 변이 캔버스를 꽉 채우게 그려져 있어 그림만으로는 크기를 알 수 없으므로, 크기는 이 표가 정함.
  // 표에 없는 아이템: 기본 크기 비율(ITEM_SCALES)이 1이면 [1, 1, 0.85, 1.2], 1보다 작으면 [1, 1, 0.78×비율, 0.78×비율]
  const ITEM_SIZES = {
    // 큰 가구(3×2·3×1)
    bed: [3, 2, 2.2, 1.7], sofa: [3, 1, 2.0, 1.2], "check-rug": [3, 2, 2.3, 9],
    // 중간 가구(2×1·2×2)
    bookshelf: [2, 1, 1.3, 2.0], "record-shelf": [2, 1, 1.4, 1.4], sideboard: [2, 1, 1.5, 1.2],
    dresser: [2, 1, 1.35, 1.45], "writing-desk": [2, 1, 1.6, 1.3], drums: [2, 2, 1.6, 1.3],
    "holiday-tree": [2, 2, 1.5, 2.3], "cherry-tree": [2, 2, 2.0, 2.3], "surf-set": [2, 1, 1.5, 1.6],
    "beach-chair": [2, 1, 1.5, 1.2], "lemonade-cart": [2, 1, 1.6, 1.6], "round-rug": [2, 2, 1.85, 9],
    // 1칸이지만 키가 크거나 넓은 가구
    jukebox: [1, 1, 0.95, 1.5], armchair: [1, 1, 0.95, 1.1], "rocking-chair": [1, 1, 0.95, 1.15],
    "standing-mirror": [1, 1, 0.8, 1.7], "floor-lamp": [1, 1, 0.8, 1.8], "tea-table": [1, 1, 0.95, 0.7],
    trolley: [1, 1, 0.8, 1.0], snowman: [1, 1, 0.95, 1.35], "ski-set": [1, 1, 0.8, 1.7], desk: [1, 1, 0.9, 1.3],
    television: [1, 1, 0.95, 0.95], plant: [1, 1, 0.8, 1.25], "ivy-stand": [1, 1, 0.85, 1.4],
    guitar: [1, 1, 0.5, 1.2], "electric-guitar": [1, 1, 0.5, 1.2], microphone: [1, 1, 0.5, 1.4],
    keyboard: [1, 1, 0.95, 0.8], desktop: [1, 1, 0.8, 0.75], "paper-globe-lamp": [1, 1, 0.65, 1.1],
    "umbrella-stand": [1, 1, 0.5, 0.95], "maple-leaves": [1, 1, 0.9, 9],
    // 벽 장식(가로 칸 × 높이 줄)
    picture: [1, 1, 0.95, 0.95], clock: [1, 1, 0.7, 0.7], "memo-grid": [1, 1, 1.0, 0.8],
    "photo-garland": [2, 1, 1.9, 0.8], "string-lights": [2, 1, 2.0, 0.8], "ribbon-mirror": [1, 2, 0.9, 1.8],
    wreath: [1, 1, 0.85, 0.85], "hanging-plant": [1, 2, 0.85, 1.7], pendant: [1, 2, 0.7, 1.8],
    // 카탈로그 확장 46종: 실물 크기가 비슷한 기존 아이템을 기준으로 정함(새 그림 items-v4도 이 크기에 맞춰짐)
    wardrobe: [2, 1, 1.3, 2.0], "upright-piano": [2, 1, 1.5, 1.5], "reading-bench": [2, 1, 1.5, 1.1],
    "folding-screen": [2, 1, 1.5, 1.5], "vanity-table": [2, 1, 1.4, 1.5], "kitchen-hutch": [2, 1, 1.35, 1.9],
    "clawfoot-tub": [2, 1, 1.7, 1.1], "glass-display-case": [1, 1, 0.9, 1.7], "cat-tower": [1, 1, 0.85, 1.6],
    "hanging-egg-chair": [1, 1, 0.9, 1.6], "artist-easel": [1, 1, 0.75, 1.5], telescope: [1, 1, 0.8, 1.4],
    "mini-arcade": [1, 1, 0.85, 1.4], "vanity-sink": [1, 1, 0.9, 1.35], "washing-machine": [1, 1, 0.95, 1.1],
    "mini-fridge": [1, 1, 0.85, 1.2], "upright-vacuum": [1, 1, 0.5, 1.3], "towel-rack": [1, 1, 0.75, 1.3],
    "bedside-table": [1, 1, 0.8, 0.85],
    "cloud-wall-shelf": [1, 1, 1.0, 0.65], "macrame-wall-hanging": [1, 2, 0.8, 1.6], "moon-phase-mobile": [1, 2, 0.85, 1.5],
  };
  // 2칸 이상 차지하는 아이템(예전 이름 그대로 둠: 시험·문서가 씀)
  const TWO_CELL_ITEMS = new Set(Object.keys(ITEM_SIZES).filter((id) => ITEM_SIZES[id][0] * ITEM_SIZES[id][1] > 1));
  // 바닥 아이템의 그림 아래 끝이 닿는 점: 차지한 칸 가운데에서 앞 꼭짓점 쪽으로 이 비율만큼(지금 그림은 정면 그림이라
  // 앞 꼭짓점까지 내리면 칸보다 앞으로 튀어나와 보임). 아이소메트릭 새 그림(ITEM_ART)은 앞 꼭짓점에 맞춤
  const FLOOR_ANCHOR_DEPTH = 0.8;
  // 그림(48×48)에서 실제로 보이는 영역 [x0, y0, x1, y1](px, 끝은 포함 안 함). 계절별 그림은 모양이 같음.
  // "아이템/방향"은 그 방향 그림이 정면과 다를 때만. 그림을 바꾸면 다시 재야 함(문서 MINIHOME_ASSET_SPEC.md 참고)
  const SPRITE_BOUNDS = {
    "accordion": [2,11,45,37], "armchair": [2,4,45,44], "beach-chair": [2,2,45,45], "bed": [2,5,44,44],
    "bookshelf": [6,3,40,44], "cactus-pot": [10,2,38,45], "camera": [2,4,45,44], "candle": [6,2,42,45],
    "cassette-player": [2,5,45,43], "cassette-tape": [2,9,45,39], "check-rug": [2,13,45,34],
    "cherry-tree": [2,4,45,44], "clock": [4,5,43,44], "computer-keyboard": [2,14,45,33], "cotton-vase": [5,2,42,45],
    "cushion": [3,9,43,39], "daisy-vase": [7,2,41,45], "desk": [9,3,37,43], "desktop": [2,8,45,39],
    "digital-clock": [2,11,45,36], "dresser": [4,2,43,45], "drums": [2,6,45,42], "electric-guitar": [12,2,36,45],
    "fern-terrarium": [5,2,43,45], "film-projector": [2,4,45,44], "floor-lamp": [9,2,38,45], "flower": [3,4,41,43],
    "gift-stack": [2,2,45,45], "gingham-ottoman": [2,6,45,41], "guitar": [12,2,36,44], "handheld": [3,2,44,45],
    "hanging-plant": [9,2,38,45], "headphone-stand": [8,2,39,45], "headphones": [2,3,45,44],
    "heart-desk-fan": [4,2,43,45], "heart-jewelry-box": [5,2,43,45], "heart-pillow": [2,6,45,42],
    "holiday-tree": [6,2,41,45], "hydrangea": [3,2,44,45], "ivy-stand": [2,2,45,45], "jukebox": [6,2,42,45],
    "keyboard": [3,11,42,36], "lamp": [7,4,40,44], "lantern": [10,2,38,45], "laptop": [2,9,45,39],
    "lemonade-cart": [2,3,45,44], "maple-leaves": [2,6,45,41], "maple-vase": [5,2,43,45], "memo-grid": [2,8,45,39],
    "microphone": [12,2,36,45], "monitor": [2,6,45,42], "moon-nightlight": [5,2,42,45], "mouse": [4,2,43,45],
    "mushroom-lamp": [4,2,44,45], "paper-globe-lamp": [5,2,42,45], "pastel-book-stack": [2,6,45,42],
    "pendant": [6,2,41,45], "photo-garland": [2,14,45,34], "picnic-basket": [2,6,45,42], "picture": [2,3,45,45],
    "pinwheel": [11,2,36,45], "plant": [6,4,41,44], "pumpkin": [2,5,45,43], "radio": [2,5,45,42],
    "record": [3,5,44,43], "record-crate": [2,6,45,42], "record-shelf": [4,2,43,45], "ribbon-mirror": [4,2,43,45],
    "rocking-chair": [5,2,43,45], "rotary-phone": [2,7,45,40], "round-rug": [2,8,45,40], "shell-lamp": [2,6,45,41],
    "sideboard": [5,2,43,45], "ski-set": [5,2,43,45], "sleepy-rabbit": [2,10,45,37], "snow-lantern": [2,3,45,44],
    "snowglobe": [4,5,43,44], "snowman": [2,3,45,44], "sofa": [3,11,44,36], "speakers": [3,9,45,39],
    "standing-mirror": [5,2,43,45], "star-nightlight": [5,2,42,45], "step-stool": [2,3,45,44],
    "strawberry-shortcake": [2,6,45,42], "string-lights": [2,15,45,32], "succulent-pot": [5,2,43,45],
    "sunflowers": [6,2,42,45], "surf-set": [2,5,45,42], "tea-table": [2,5,45,43], "teacup-saucer": [2,8,45,40],
    "teddy-bear": [5,2,42,45], "television": [2,2,45,45], "trolley": [9,2,40,45], "trumpet": [2,12,45,35],
    "tulips": [8,2,39,45], "umbrella-stand": [13,2,35,45], "vinyl": [2,2,45,45], "violin": [4,2,44,45],
    "wreath": [2,3,45,44], "writing-desk": [2,5,45,42], "armchair/back": [3,4,46,44],
    "armchair/back-side": [8,6,40,42], "armchair/front-side": [8,6,40,42], "bed/back": [4,4,46,44],
    "bed/back-side": [4,3,44,43], "bed/front-side": [4,3,44,43], "bookshelf/back": [6,3,42,44],
    "bookshelf/back-side": [14,3,36,44], "bookshelf/front-side": [12,3,34,44], "desk/back": [11,3,39,43],
    "desk/back-side": [11,5,36,43], "desk/front-side": [12,5,37,43], "dresser/back": [4,2,44,45],
    "dresser/back-side": [14,2,34,45], "dresser/front-side": [14,2,34,45], "jukebox/back-side": [14,2,34,45],
    "jukebox/front-side": [14,2,34,45], "record-shelf/back": [4,2,44,45], "record-shelf/back-side": [13,2,38,45],
    "record-shelf/front-side": [10,2,35,45], "sideboard/back-side": [14,2,34,45],
    "sideboard/front-side": [14,2,34,45], "sofa/back": [4,11,45,36], "sofa/back-side": [10,11,38,38],
    "sofa/front-side": [10,11,38,38], "television/back": [2,2,46,45], "television/back-side": [8,2,40,45],
    "television/front-side": [8,2,40,45], "writing-desk/back": [2,5,46,42], "writing-desk/back-side": [7,5,41,41],
    "writing-desk/front-side": [7,5,41,41],
    // 카탈로그 확장(4018f89)으로 들어온 46종의 예전 48칸 그림(assets/items). 화면은 새 그림(ITEM_ART)을 쓰지만 파일이 남아 있어 표도 둠
    "aquarium": [3,5,45,43], "artist-easel": [9,3,38,45], "bath-scale": [6,5,41,42], "bedside-table": [5,3,43,45],
    "board-game-stack": [3,5,45,42], "bread-toaster": [5,4,42,44], "calico-cat": [3,8,45,39], "cat-tower": [6,2,41,46],
    "chess-set": [3,7,45,41], "clawfoot-tub": [2,4,46,44], "cloud-wall-shelf": [3,11,45,37], "desk-globe": [9,3,38,45],
    "drawing-tablet": [3,6,45,41], "electric-kettle": [7,5,40,43], "espresso-machine": [7,3,40,45],
    "folding-screen": [4,3,43,45], "glass-display-case": [6,3,41,45], "hanging-egg-chair": [10,3,38,45],
    "kitchen-hutch": [8,2,40,46], "laundry-basket": [3,3,45,44], "macrame-wall-hanging": [8,3,40,45],
    "mini-arcade": [6,3,41,45], "mini-fridge": [6,2,41,46], "model-train": [3,4,45,43],
    "moon-phase-mobile": [3,3,44,44], "painted-dollhouse": [3,3,44,45], "pet-bed": [3,8,45,40],
    "photo-album": [3,9,45,39], "plaid-blanket": [3,8,45,40], "pressed-flower-frame": [6,3,42,45],
    "reading-bench": [5,3,43,45], "sewing-machine": [3,3,45,45], "slipper-pair": [4,9,44,39], "soap-pump": [13,7,34,41],
    "stand-mixer": [5,3,42,45], "stationery-organizer": [3,5,45,42], "telescope": [6,3,41,45],
    "towel-rack": [3,3,45,45], "toy-blocks": [5,4,43,44], "upright-piano": [3,3,45,45], "upright-vacuum": [11,3,36,45],
    "vanity-sink": [6,3,42,45], "vanity-table": [8,3,40,45], "wardrobe": [8,2,39,46], "washing-machine": [6,3,41,45],
    "yarn-basket": [5,3,43,45],
  };
  // 새 규격(아이소메트릭, 바닥 타일 64×32px)으로 다시 그린 그림. 등록하면 크기는 표(ITEM_SIZES)의 boxW·boxH 대신
  // 타일 규격으로 정하고, 차지한 칸의 앞 꼭짓점이 그림에서 있는 점을 방의 칸 앞 꼭짓점에 맞춤.
  // canvas: [너비, 높이], pad: [좌우 여백, 아래 여백](px). 바닥 그림의 캔버스 너비 = (w + d) × 32 + 좌우 여백 × 2,
  // 앞 꼭짓점 = (좌우 여백 + a 방향 칸 수 × 32, 높이 − 아래 여백): 정면·뒤는 a 방향이 깊이 d, 옆 방향은 가로 w.
  // 벽 그림은 캔버스 가운데를 벽 칸 가운데에 맞춤(벽 칸 한 칸 = 가로 32px).
  // 예: bed: { canvas: [176, 136], pad: [8, 4] }  (3×2: 5 × 32 + 16 = 176. 모든 방향·계절 그림이 같은 캔버스)
  const ITEM_ART = {};
  // 새 규격 그림의 바닥 타일 마름모 너비(px). 벽 칸 한 칸은 그 절반
  const ART_TILE_PX = 64;
  // 벽 칸: 바닥 타일 줄에 맞춘 세로 칸 × 높이 줄(방 높이 %). WALL_ROW_BASE는 맨 아래 줄 가운데가 바닥 경계선에서 떨어진 높이
  const WALL_ROW_HEIGHT = pctY(ROOM_LAYOUT.rowHeight);
  const WALL_ROW_BASE = pctY(ROOM_LAYOUT.rowBase) + WALL_ROW_HEIGHT / 2;
  const WALL_ROWS = ROOM_LAYOUT.rows;
  // 벽을 따라 k번째 타일 경계의 바닥 경계점(px)
  const wallFootPx = (side, k) => (side === "right-wall" ? layoutPx(k, 0) : layoutPx(0, k));
  // 창문·문 틀(방 %): 세로변은 곧고 가로변은 벽을 따라 기운 평행사변형.
  // x1·x2는 틀 바깥 왼쪽·오른쪽, top·bottom은 [왼쪽 끝 높이, 오른쪽 끝 높이](윗틀 위 끝, 아래 끝)
  function openingRect(opening) {
    const ends = [wallFootPx(opening.side, opening.from), wallFootPx(opening.side, opening.to)]
      .sort((p, q) => p[0] - q[0]);
    return {
      side: opening.side,
      x1: pctX(ends[0][0]),
      x2: pctX(ends[1][0]),
      top: ends.map(([, y]) => pctY(y - opening.top)),
      bottom: ends.map(([, y]) => pctY(y - opening.bottom)),
    };
  }
  const WINDOWS = bySeason(() => ROOM_LAYOUT.windows.map(openingRect));
  const DOORS = bySeason(() => ROOM_LAYOUT.doors.map(openingRect));
  // 창문·문 아닌 장애물(선반·커튼 등, 방 %). 벽 장식이 이것과 OBSTACLE_OVERLAP 넘게 겹치지 않게 함.
  // 새 방 구조는 벽에 고정 선반을 그리지 않으므로 비어 있음(배경 그림에 선반을 넣는다면 여기에 적음)
  const WALL_SHELVES = bySeason(() => []);
  // 창문·문·선반을 감싼 네모(예전 형식, 시험·문서용)
  const WALL_OBSTACLES = bySeason((season) => [
    ...WINDOWS[season].map((win) => ({
      x1: win.x1, x2: win.x2, y1: Math.min(...win.top), y2: Math.max(...win.bottom), window: true,
    })),
    ...DOORS[season].map((door) => ({
      x1: door.x1, x2: door.x2, y1: Math.min(...door.top), y2: Math.max(...door.bottom), window: true, door: true,
    })),
    ...WALL_SHELVES[season],
  ]);
  // 창문에 거는 장식과 거는 자리: top은 윗틀 바로 아래에 창 너비로(가랜드), center는 창 한가운데(리스).
  // 그림 안에서 실제로 보이는 부분(48칸 그림 기준 위 끝 비율 contentTop)을 창 규격에 맞춤.
  // 새 그림(ITEM_ART)은 등록된 보이는 영역(content)을 쓰고, 가랜드는 보이는 높이가 창 높이 × drop을 넘으면
  // 가로세로를 같은 비율로 줄임(예전 48칸 그림은 창 높이의 약 0.53배까지 내려왔음)
  const WINDOW_DECOR = {
    "string-lights": { slot: "top", fill: 1.0, contentTop: 15 / 48, drop: 0.55 },
    "photo-garland": { slot: "top", fill: 1.0, contentTop: 14 / 48, drop: 0.55 },
    wreath: { slot: "center", fill: 0.56 },
  };
  // 선반과 이 비율 넘게 겹치면 그 칸에는 걸지 않음(선반 끝에 살짝 닿는 정도만 괜찮음). 창문은 조금도 가리지 않음
  const OBSTACLE_OVERLAP = 0.2;
  // 자리를 찾는 타일 범위(바닥 a·b, 벽 세로 칸 모두 0 ~ tiles - 1)
  const TILE_RANGE = [0, ROOM_LAYOUT.tiles - 1];

  // 가구 방향(수평 회전). 회전 버튼 한 번에 다음 방향으로: 정면 -> 앞 측면 -> 뒤 -> 뒤 측면 -> 정면
  const DIRECTIONS = ["front", "front-side", "back", "back-side"];
  const DIRECTION_LABELS = ["정면", "앞 측면", "뒤", "뒤 측면"];
  // 방향별 그림이 준비된 아이템: { 아이템: ["front-side", "back", "back-side"] }.
  // 그림 파일은 assets/items/{아이템}-{계절}-{방향}.webp(정면은 지금처럼 {아이템}-{계절}.webp, 원본 PNG 옆). 투명 배경, 정면과 같은 48×48 칸에
  // 같은 크기·바닥 위치로 그림. 여기에 없는 방향은 그 아이템의 정면 그림으로 보여 줌(다른 아이템 그림으로 바꾸지 않음)
  const ALL_SIDES = ["front-side", "back", "back-side"];
  const ITEM_DIRECTION_IMAGES = {
    sofa: ALL_SIDES,
    bed: ALL_SIDES,
    armchair: ALL_SIDES,
    desk: ALL_SIDES,
    bookshelf: ALL_SIDES,
    "record-shelf": ALL_SIDES,
    sideboard: ALL_SIDES,
    dresser: ALL_SIDES,
    "writing-desk": ALL_SIDES,
    television: ALL_SIDES,
    jukebox: ALL_SIDES,
  };

  // 위에 소품을 올릴 수 있는 가구와, 그림 높이 대비 윗면 높이(그림 아래 끝에서 잰 비율)
  const TABLE_TOPS = {
    "writing-desk": 0.57, "tea-table": 0.43, dresser: 0.57, sideboard: 0.55, "record-shelf": 0.6, trolley: 0.62,
  };
  // 침대·소파·의자 윗면(앉는 곳) 높이. 여기에는 푹신하거나 가벼운 소품(SOFT_ITEMS)만 올림(cushion 그림은 바닥용 방석 의자라 뺌)
  const SEAT_TOPS = { bed: 0.38, sofa: 0.38, armchair: 0.36, "rocking-chair": 0.29 };
  const SOFT_ITEMS = new Set([
    "heart-pillow", "teddy-bear", "sleepy-rabbit", "handheld", "headphones", "pastel-book-stack", "laptop",
    "calico-cat", "plaid-blanket", "photo-album",
  ]);
  const HOST_TOPS = { ...TABLE_TOPS, ...SEAT_TOPS };
  // 크기 기준(itemScale ≤ 0.75)보다 크지만 책상 위에 두는 기기. 책상·테이블(TABLE_TOPS)에만 올리고, 침대·소파 위에는 안 됨
  const DESK_ITEMS = new Set(["desktop", "monitor"]);

  // 빛을 내는 아이템: 그림 안의 빛나는 곳(x·y는 그림 너비·높이 대비 비율), 빛 크기(그림 너비 대비), 색,
  // pool이면 바닥에도 빛이 고임, twinkle이면 천천히 반짝임
  const LIGHT_ITEMS = {
    lamp: { x: 0.66, y: 0.47, size: 1.5, color: "255 214 140", pool: true },
    "floor-lamp": { x: 0.37, y: 0.33, size: 1.8, color: "255 214 140", pool: true },
    lantern: { x: 0.46, y: 0.65, size: 1.4, color: "255 200 120", pool: true },
    "snow-lantern": { x: 0.48, y: 0.58, size: 1.5, color: "255 205 130", pool: true },
    "shell-lamp": { x: 0.47, y: 0.55, size: 1.3, color: "255 225 170", pool: true },
    "mushroom-lamp": { x: 0.47, y: 0.53, size: 1.3, color: "255 220 160", pool: true },
    "paper-globe-lamp": { x: 0.48, y: 0.4, size: 1.7, color: "255 210 150", pool: true },
    "star-nightlight": { x: 0.46, y: 0.36, size: 1.3, color: "255 230 150" },
    "moon-nightlight": { x: 0.43, y: 0.43, size: 1.3, color: "235 225 255" },
    candle: { x: 0.51, y: 0.22, size: 1.1, color: "255 190 110", twinkle: true },
    "holiday-tree": { x: 0.5, y: 0.47, size: 1.2, color: "255 225 160", twinkle: true },
    "string-lights": { x: 0.5, y: 0.47, size: 1.1, color: "255 225 150", twinkle: true },
    pendant: { x: 0.46, y: 0.78, size: 1.6, color: "255 214 140" },
    jukebox: { x: 0.5, y: 0.45, size: 1.1, color: "255 190 210" },
    television: { x: 0.45, y: 0.54, size: 1.2, color: "170 200 255" },
  };

  // 아이템별 기본 크기 비율. 1칸 아이템이 칸 안에서 얼마나 크게 보일지 정함(작은 소품은 칸보다 작게). 적지 않은 아이템은 1
  const ITEM_SCALES = {
    // 큰 가구·계절 소품
    bed: 1.4, sofa: 1.35, bookshelf: 1.35, "record-shelf": 1.3, sideboard: 1.3, dresser: 1.25, drums: 1.3,
    jukebox: 1.3, "holiday-tree": 1.35, "cherry-tree": 1.4, "surf-set": 1.3, "beach-chair": 1.3, "lemonade-cart": 1.3,
    "check-rug": 1.35, "round-rug": 1.25, "writing-desk": 1.25, armchair: 1.2, "rocking-chair": 1.2,
    "standing-mirror": 1.2, "floor-lamp": 1.2, "tea-table": 1.1, trolley: 1.1, snowman: 1.1, "ski-set": 1.1,
    // 보통보다 조금 작은 것
    desk: 0.9, hydrangea: 0.9, monitor: 0.85, microphone: 0.85, "film-projector": 0.85, "gingham-ottoman": 0.85,
    speakers: 0.8, record: 0.8, "record-crate": 0.8, "step-stool": 0.8, "paper-globe-lamp": 0.8, "teddy-bear": 0.6,
    "snow-lantern": 0.8, "gift-stack": 0.7, "umbrella-stand": 0.8,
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
    // 카탈로그 확장 46종. 0.75 이하인 1칸 소품은 책상·테이블에 올릴 수 있음(canStack)
    wardrobe: 1.35, "upright-piano": 1.3, "reading-bench": 1.25, "folding-screen": 1.25, "vanity-table": 1.25,
    "kitchen-hutch": 1.3, "clawfoot-tub": 1.3, "glass-display-case": 1.2, "cat-tower": 1.2, "hanging-egg-chair": 1.2,
    "artist-easel": 1.1, telescope: 1.1, "mini-arcade": 1.1, "vanity-sink": 1.1, "washing-machine": 1.1,
    "painted-dollhouse": 0.9, aquarium: 0.9, "bedside-table": 0.9, "upright-vacuum": 0.9, "towel-rack": 0.9,
    "pet-bed": 0.8, "laundry-basket": 0.8,
    "model-train": 0.75, "sewing-machine": 0.75, "chess-set": 0.7, "board-game-stack": 0.7, "plaid-blanket": 0.7,
    "calico-cat": 0.7, "yarn-basket": 0.7, "espresso-machine": 0.7, "stand-mixer": 0.7, "desk-globe": 0.65,
    "toy-blocks": 0.65, "drawing-tablet": 0.65, "photo-album": 0.6, "stationery-organizer": 0.6, "electric-kettle": 0.6,
    "bread-toaster": 0.6, "bath-scale": 0.6, "slipper-pair": 0.55, "soap-pump": 0.45,
    "pressed-flower-frame": 0.8,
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

  // 아이템이 붙는 면은 위치가 아니라 종류로 정함: 벽 아이템은 왼쪽·오른쪽 벽, 나머지는 바닥
  function itemSurface(season, itemId, x) {
    if (!WALL_ITEMS.has(itemId)) return "floor";
    return x >= ROOM_FLOOR_EDGE[season].cornerX ? "right-wall" : "left-wall";
  }

  function itemScale(itemId) {
    return ITEM_SCALES[itemId] ?? 1;
  }

  // 크기 규격 { w, d, boxW, boxH } (표 설명은 ITEM_SIZES)
  function itemSize(itemId) {
    const size = ITEM_SIZES[itemId];
    if (size) return { w: size[0], d: size[1], boxW: size[2], boxH: size[3] };
    const scale = itemScale(itemId);
    if (WALL_ITEMS.has(itemId)) return { w: 1, d: 1, boxW: 0.9 * scale, boxH: 0.9 * scale };
    if (scale >= 1) return { w: 1, d: 1, boxW: 0.85, boxH: 1.2 };
    return { w: 1, d: 1, boxW: 0.78 * scale, boxH: 0.78 * scale };
  }

  // 차지하는 칸 수(가로×깊이 또는 벽 칸×줄)
  function itemCells(itemId) {
    const { w, d } = itemSize(itemId);
    return w * d;
  }

  // 방향에 따라 차지하는 칸: 바닥은 { na, nb }(a·b 방향 칸 수), 벽은 { cols, rows }.
  // 정면·뒤는 가로(w)가 b 방향(왼쪽 벽과 나란히), 옆 방향은 a 방향(오른쪽 벽과 나란히)
  function itemFootprint(itemId, direction = 0) {
    const { w, d } = itemSize(itemId);
    if (WALL_ITEMS.has(itemId)) return { cols: w, rows: d };
    return direction % 2 === 1 ? { na: w, nb: d } : { na: d, nb: w };
  }

  // 그림에서 보이는 영역 [x0, y0, x1, y1]과 캔버스 [너비, 높이](px)
  function spriteBounds(itemId, direction = 0) {
    const art = ITEM_ART[itemId];
    if (art) return { canvas: art.canvas, bounds: art.bounds ?? [0, 0, ...art.canvas], pad: art.pad ?? [0, 0], iso: true, art };
    const key = direction && directionImageReady(itemId, direction) ? `${itemId}/${DIRECTIONS[direction]}` : itemId;
    return { canvas: [48, 48], bounds: SPRITE_BOUNDS[key] ?? SPRITE_BOUNDS[itemId] ?? [0, 0, 48, 48], iso: false };
  }

  // 아이템을 자리에 그릴 위치·크기(방 %): 그림 상자의 가운데(x, y), 너비(방 너비 %), 높이(방 높이 %),
  // px(그림 1px이 방 너비 몇 %인지), 보이는 그림의 가로(contentWidth, 방 너비 %).
  // - 바닥에 세우는 것: 보이는 그림의 아래 끝 가운데를 target(기본은 칸의 base)에
  // - 러그·벽 장식: 보이는 그림의 가운데를 target(기본은 칸 가운데)에
  // - 새 규격 그림(ITEM_ART): 그림의 anchor를 칸의 앞 꼭짓점(벽은 칸 가운데)에, 크기는 타일 규격대로
  // aspect: 방 가로÷세로, scale: 추가 배율(소파 위 소품 등), flipped: 좌우 반전
  function itemLayout(itemId, spot, aspect, { direction = 0, flipped = false, scale = 1, target = null } = {}) {
    const { canvas, bounds, pad, iso, art } = spriteBounds(itemId, direction);
    const wall = spot.surface !== "floor";
    const covering = FLOOR_COVERINGS.has(itemId);
    const fp = spot.footprint ?? (wall ? { cols: 1, rows: 1 } : { na: 1, nb: 1 });
    const [x0, y0, x1, y1] = bounds;
    let px;
    let anchor;
    let point;
    let mirrored = false;
    if (iso) {
      // tile: 그림에서 바닥 타일 한 칸의 마름모 너비(px). 고해상도 그림은 64보다 큼
      const tile = art.tile ?? ART_TILE_PX;
      px = spot.width / (wall ? fp.cols * (tile / 2) : ((fp.na + fp.nb) * tile) / 2);
      // 그림 한 장(art.src)만 있는 아이템: 그린 방향(art.direction)과 칸 방향이 엇갈리면(정면↔옆) 좌우 반전해서 보여 줌
      mirrored = !wall && Boolean(art.src) && art.direction != null && Math.abs(direction - art.direction) % 2 === 1;
      if (art.anchor) {
        anchor = [mirrored ? canvas[0] - art.anchor[0] : art.anchor[0], art.anchor[1]];
        // 기준점이 닿는 곳: 칸 가운데에서 앞 꼭짓점 쪽으로 fill만큼(그림이 칸보다 작으면 칸 가운데 쪽)
        const fill = art.fill ?? 1;
        point = target ?? (wall ? spot.center : {
          x: spot.center.x + (spot.front.x - spot.center.x) * fill,
          y: spot.center.y + (spot.front.y - spot.center.y) * fill,
        });
      } else {
        anchor = wall ? [canvas[0] / 2, canvas[1] / 2] : [pad[0] + (fp.na * tile) / 2, canvas[1] - pad[1]];
        point = target ?? (wall ? spot.center : spot.front);
      }
    } else {
      // 단위 길이: 바닥은 타일 마름모 너비, 벽은 벽 칸 너비
      const unit = wall ? spot.width / fp.cols : spot.width / ((fp.na + fp.nb) / 2);
      const { boxW, boxH } = itemSize(itemId);
      px = Math.min((boxW * unit) / (x1 - x0), (boxH * unit) / (y1 - y0));
      const middle = wall || covering;
      anchor = [(x0 + x1) / 2, middle ? (y0 + y1) / 2 : y1];
      point = target ?? (middle ? spot.center : spot.base);
    }
    px *= scale;
    // 새 규격 그림은 좌우 반전 버튼으로 뒤집지 않음(뒤집으면 차지한 칸의 방향이 바뀜). 방향에 따른 반전(mirrored)은 위에서 처리
    const ax = flipped && !iso ? canvas[0] - anchor[0] : anchor[0];
    return {
      mirrored,
      // 그림 기준점이 닿은 곳(방 %): 가구 윗면 높이를 여기서 잼
      ground: { x: point.x, y: point.y },
      x: point.x + (canvas[0] / 2 - ax) * px,
      y: point.y + (canvas[1] / 2 - anchor[1]) * px * aspect,
      width: canvas[0] * px,
      height: canvas[1] * px * aspect,
      ratio: canvas[0] / canvas[1],
      px,
      contentWidth: (x1 - x0) * px,
    };
  }

  // ---- 타일 칸 ----
  const project = (m, x, y) => {
    const d = m[6] * x + m[7] * y + 1;
    return [(m[0] * x + m[1] * y + m[2]) / d, (m[3] * x + m[4] * y + m[5]) / d];
  };
  function invert(m) {
    const [h0, h1, h2, h3, h4, h5, h6, h7] = m;
    const adj = [
      h4 - h5 * h7, -(h1 - h2 * h7), h1 * h5 - h2 * h4,
      -(h3 - h5 * h6), h0 - h2 * h6, -(h0 * h5 - h2 * h3),
      h3 * h7 - h4 * h6, -(h0 * h7 - h1 * h6), h0 * h4 - h1 * h3,
    ];
    return adj.slice(0, 8).map((value) => value / adj[8]);
  }
  const FROM_TILES = Object.fromEntries(Object.entries(ROOM_TILES).map(([season, m]) => [season, invert(m)]));

  // 방 % 좌표 -> 타일 좌표
  function tileAt(season, x, y) {
    const [a, b] = project(ROOM_TILES[season], x, y);
    return { a, b };
  }

  // 타일 좌표 -> 방 % 좌표
  function tilePoint(season, a, b) {
    const [x, y] = project(FROM_TILES[season], a, b);
    return { x, y };
  }

  const round2 = (value) => Math.round(value * 100) / 100;
  const centerOf = (points) => ({
    x: points.reduce((sum, p) => sum + p.x, 0) / points.length,
    y: points.reduce((sum, p) => sum + p.y, 0) / points.length,
  });

  // 바닥 칸(a, b)이 쓸 수 있는지: 9×9 바닥 안이고, 칸 마름모가 화면 틀 안에 다 들어옴(앞 꼭짓점이 아래 끝 위, 좌우 꼭짓점이 틀 안)
  function floorCellUsable(season, a, b) {
    if (a < 0 || b < 0 || a >= ROOM_LAYOUT.tiles || b >= ROOM_LAYOUT.tiles) return false;
    const [leftX] = layoutPx(a, b + 1);
    const [rightX] = layoutPx(a + 1, b);
    const [, frontY] = layoutPx(a + 1, b + 1);
    return leftX >= -0.01 && rightX <= ROOM_W + 0.01 && frontY <= ROOM_H + 0.01;
  }

  // 바닥 자리: a0·b0 칸에서 시작해 a 방향 na칸 × b 방향 nb칸
  function floorSpot(season, a0, b0, na = 1, nb = 1) {
    const a1 = a0 + na;
    const b1 = b0 + nb;
    const polygon = [[a0, b0], [a1, b0], [a1, b1], [a0, b1]].map(([a, b]) => tilePoint(season, a, b));
    const ca = (a0 + a1) / 2;
    const cb = (b0 + b1) / 2;
    const center = tilePoint(season, ca, cb);
    // 앞 꼭짓점(화면에서 가장 아래 점): 앞뒤 순서와 새 규격 그림의 기준점
    const front = polygon.reduce((low, p) => (p.y > low.y ? p : low));
    const keys = [];
    for (let a = a0; a < a1; a += 1) for (let b = b0; b < b1; b += 1) keys.push(`${a}:${b}`);
    const xs = polygon.map((p) => p.x);
    // 자리 가운데에서 타일 한 장만큼 a·b 방향으로 갈 때 화면에서 움직이는 양(%): 아이템을 바닥 방향에 맞춰 기울이고 두께를 줄 때 씀
    const step = (from, to) => ({ x: to.x - from.x, y: to.y - from.y });
    return {
      surface: "floor", keys, polygon, center, front: { x: front.x, y: front.y }, footprint: { na, nb },
      // 세워 두는 아이템의 그림 아래 끝이 닿는 점: 칸 가운데에서 앞 꼭짓점 쪽으로 조금
      base: { x: center.x, y: center.y + (front.y - center.y) * FLOOR_ANCHOR_DEPTH },
      width: Math.max(...xs) - Math.min(...xs),
      axisA: step(tilePoint(season, ca - 0.5, cb), tilePoint(season, ca + 0.5, cb)),
      axisB: step(tilePoint(season, ca, cb - 0.5), tilePoint(season, ca, cb + 0.5)),
    };
  }

  // 벽 자리: side 벽의 col번째 세로 칸(바닥 타일 줄과 같은 너비)부터 cells칸, 높이 row줄
  function wallColumnEdges(season, side, col) {
    const corner = tileAt(season, ROOM_FLOOR_EDGE[season].cornerX, ROOM_FLOOR_EDGE[season].cornerY);
    const point = (k) => (side === "right-wall" ? tilePoint(season, k, corner.b) : tilePoint(season, corner.a, k));
    return [point(col).x, point(col + 1).x];
  }

  // 벽 자리: side 벽의 col번째 세로 칸부터 cols칸, row번째 줄부터 위로 rows줄
  function wallSpot(season, side, col, row, cols = 1, rows = 1) {
    const edges = [];
    for (let k = col; k < col + cols; k += 1) edges.push(...wallColumnEdges(season, side, k));
    const left = Math.min(...edges);
    const right = Math.max(...edges);
    const x = (left + right) / 2;
    const { floorY } = roomSurface(season, x, 0);
    const half = WALL_ROW_HEIGHT / 2;
    // 맨 아래 줄 가운데 높이와 맨 위 줄 위 끝
    const bottomRow = (px) => roomSurface(season, px, 0).floorY - WALL_ROW_BASE - row * WALL_ROW_HEIGHT;
    const top = (px) => bottomRow(px) - (rows - 1) * WALL_ROW_HEIGHT - half;
    const height = rows * WALL_ROW_HEIGHT;
    const y = floorY - WALL_ROW_BASE - row * WALL_ROW_HEIGHT - ((rows - 1) * WALL_ROW_HEIGHT) / 2;
    const polygon = [
      { x: left, y: top(left) }, { x: right, y: top(right) },
      { x: right, y: top(right) + height }, { x: left, y: top(left) + height },
    ];
    const keys = [];
    for (let k = col; k < col + cols; k += 1) for (let r = row; r < row + rows; r += 1) keys.push(`${k}:${r}`);
    return {
      surface: side, keys, polygon, center: { x, y }, base: { x, y }, front: { x, y }, width: right - left,
      edges: [left, right], footprint: { cols, rows }, wall: { col, row, cols, rows },
    };
  }

  // 창문 틀의 위·아래 끝 높이(x 위치에서, 방 %)
  const lerp = (pair, t) => pair[0] + (pair[1] - pair[0]) * t;
  function windowEdgesAt(win, x) {
    const t = (x - win.x1) / (win.x2 - win.x1);
    return { top: lerp(win.top, t), bottom: lerp(win.bottom, t) };
  }

  // 벽 칸이 창문·문을 조금이라도 가리거나(틀에 맞닿는 것은 괜찮음) 선반과 OBSTACLE_OVERLAP 넘게 겹치는지
  function wallSpotBlocked(season, spot) {
    const [left, right] = spot.edges;
    const ys = spot.polygon.map((p) => p.y);
    const top = Math.min(...ys);
    const bottom = Math.max(...ys);
    const area = (right - left) * (bottom - top);
    // 창문·문과 겹치는지는 벽 위 좌표(벽을 따라 칸 번호, 바닥 경계선에서 높이 px)로 잼: 둘 다 같은 벽의 평행사변형이라
    // 가로·세로 구간이 함께 겹칠 때만 겹침(맞닿는 것은 괜찮음)
    const { col, row, cols, rows } = spot.wall;
    const v0 = ROOM_LAYOUT.rowBase + row * ROOM_LAYOUT.rowHeight;
    const v1 = v0 + rows * ROOM_LAYOUT.rowHeight;
    const hitsWindow = [...ROOM_LAYOUT.windows, ...ROOM_LAYOUT.doors].some((opening) => opening.side === spot.surface
      && Math.min(col + cols, opening.to) - Math.max(col, opening.from) > 1e-6
      && Math.min(v1, opening.top) - Math.max(v0, opening.bottom) > 1e-6);
    return hitsWindow || WALL_SHELVES[season].some((rect) => {
      const w = Math.min(right, rect.x2) - Math.max(left, rect.x1);
      const h = Math.min(bottom, rect.y2) - Math.max(top, rect.y1);
      return w > 0 && h > 0 && (w * h) / area > OBSTACLE_OVERLAP;
    });
  }

  function wallSpotUsable(season, spot) {
    const { cornerX } = ROOM_FLOOR_EDGE[season];
    const [left, right] = spot.edges;
    const onSide = spot.surface === "right-wall" ? left >= cornerX - 0.5 && right <= 100.01 : right <= cornerX + 0.5 && left >= -0.01;
    // 칸 위 끝이 벽 윗선(바닥 경계선에서 벽 높이만큼 위) 아래이고 방 그림 안
    const underTop = spot.polygon.slice(0, 2).every((p) => p.y >= roomSurface(season, p.x, 0).floorY - WALL_HEIGHT - 0.01 && p.y >= 0);
    // 문은 창문처럼 조금도 가리지 않음(wallSpotBlocked)
    return onSide && underTop && !wallSpotBlocked(season, spot);
  }

  // 창문 장식 자리: 창문마다 한 자리(윗틀 아래 또는 한가운데). 크기는 창 너비에 맞춤
  function windowSpots(season, itemId) {
    const decor = WINDOW_DECOR[itemId];
    if (!decor) return [];
    return WINDOWS[season].map((win, index) => {
      const cx = (win.x1 + win.x2) / 2;
      const mid = windowEdgesAt(win, cx);
      const width = (win.x2 - win.x1) * decor.fill;
      // 틀 안쪽 사각형(윗틀·창턱 두께를 빼고)
      const inset = (x, which) => {
        const edge = windowEdgesAt(win, x);
        return which === "top" ? edge.top + 2 : edge.bottom - 3;
      };
      const polygon = decor.slot === "top"
        ? [{ x: win.x1, y: lerp(win.top, 0) }, { x: win.x2, y: lerp(win.top, 1) },
          { x: win.x2, y: lerp(win.top, 1) + 6 }, { x: win.x1, y: lerp(win.top, 0) + 6 }]
        : [{ x: win.x1, y: inset(win.x1, "top") }, { x: win.x2, y: inset(win.x2, "top") },
          { x: win.x2, y: inset(win.x2, "bottom") }, { x: win.x1, y: inset(win.x1, "bottom") }];
      const center = decor.slot === "top"
        ? { x: cx, y: mid.top + 3 }
        : { x: cx, y: (mid.top + 2 + mid.bottom - 3) / 2 };
      // 보이는 영역(그림 높이 대비 비율): 새 그림은 등록된 content, 예전 그림은 위 끝(contentTop)만 앎
      const art = ITEM_ART[itemId];
      const content = art?.content && art.canvas ? art.content : null;
      return {
        surface: win.side, keys: [`window${index}-${decor.slot}`], polygon, center, base: center, front: center, width,
        edges: [win.x1, win.x2],
        window: {
          index, slot: decor.slot, slope: (win.top[1] - win.top[0]) / (win.x2 - win.x1),
          // 가랜드는 그림에서 보이는 위 끝이 윗틀 바로 아래(틀 두께 1.6%)에 오게
          hangTop: decor.slot === "top" ? mid.top + 1.6 : null,
          contentTop: content ? content[1] / art.canvas[1] : decor.contentTop ?? null,
          contentBottom: content ? content[3] / art.canvas[1] : null,
          // 창 높이(방 높이 %)와 가랜드가 내려올 수 있는 한도(창 높이 대비)
          height: mid.bottom - mid.top, drop: decor.drop ?? null,
        },
      };
    });
  }

  // 창문 장식을 줄일 비율(≤ 1). height: 정사각 그림을 창 자리 너비로 그린 높이(방 높이 %).
  // 보이는 높이(아래 끝 - 위 끝)가 창 높이 × drop보다 크면 그만큼 줄이고, 보이는 영역을 모르면 줄이지 않음
  function windowDecorFit(win, height) {
    if (!win?.drop || win.contentBottom == null || win.contentTop == null || !(height > 0)) return 1;
    const visible = height * (win.contentBottom - win.contentTop);
    return visible > 0 ? Math.min(1, (win.drop * win.height) / visible) : 1;
  }

  // 바닥 2칸 아이템이 차지하는 방향: 정면·뒤는 왼쪽 벽과 나란히(b 방향), 앞 측면·뒤 측면은 오른쪽 벽과 나란히(a 방향)
  function floorAxis(direction = 0) {
    return direction % 2 === 1 ? "a" : "b";
  }

  function rotateDirection(direction = 0, step = 1) {
    return (((direction + step) % 4) + 4) % 4;
  }

  // 새 그림 한 장(art.src)만 있는 아이템은 정면·앞 측면(좌우 반전)까지만 맞는 모습이고, 뒤·뒤 측면 그림은 아직 없음
  function directionImageReady(itemId, direction = 0) {
    if (ITEM_ART[itemId]?.src) return direction < 2;
    return direction === 0 || (ITEM_DIRECTION_IMAGES[itemId] ?? []).includes(DIRECTIONS[direction]);
  }

  // 방향에 맞는 그림 경로. 아직 없는 방향은 같은 아이템의 정면 그림
  function itemSpritePath(itemId, season, direction = 0) {
    // 새 그림 한 장(art.src)을 쓰는 아이템: {season}이 있으면 계절 그림
    const art = ITEM_ART[itemId];
    // seasonal: 봄은 원본 {아이템}.webp, 나머지 계절은 {아이템}-{계절}.webp(item-art-seasons.js가 표시)
    if (art?.src) {
      const artSeason = spriteSeason(itemId, season);
      if (art.seasonal && artSeason !== "spring") return art.src.replace(/\.webp$/, `-${artSeason}.webp`);
      return art.src.replace("{season}", artSeason);
    }
    const suffix = direction && directionImageReady(itemId, direction) ? `-${DIRECTIONS[direction]}` : "";
    return `assets/items/${itemId}-${spriteSeason(itemId, season)}${suffix}.webp`;
  }

  // 이 아이템을 놓을 수 있는 모든 자리(계절·칸 수·벽/바닥·방향별로 한 번만 계산)
  const spotCache = new Map();
  function itemSpots(season, itemId, direction = 0) {
    const wall = WALL_ITEMS.has(itemId);
    return withWindows(season, itemId, spotsFor(season, wall, itemFootprint(itemId, wall ? 0 : direction)));
  }

  // 편집 중 보여 줄 칸(이 아이템이 놓이는 면의 1칸짜리 자리들)
  function gridSpots(season, itemId) {
    const wall = WALL_ITEMS.has(itemId);
    return withWindows(season, itemId, spotsFor(season, wall, wall ? { cols: 1, rows: 1 } : { na: 1, nb: 1 }));
  }

  // 창문 장식은 벽 칸에 더해 창문 자리에도 걸 수 있음
  function withWindows(season, itemId, spots) {
    if (!WINDOW_DECOR[itemId]) return spots;
    const cacheKey = `${season}:window:${itemId}`;
    if (!spotCache.has(cacheKey)) {
      const extra = windowSpots(season, itemId).map((spot) => ({
        ...spot, center: { x: round2(spot.center.x), y: round2(spot.center.y) }, id: `${spot.surface}/${spot.keys[0]}`,
      }));
      spotCache.set(cacheKey, [...spots, ...extra]);
    }
    return spotCache.get(cacheKey);
  }

  // footprint: 바닥 { na, nb } 또는 벽 { cols, rows }
  function spotsFor(season, wall, footprint) {
    const cacheKey = wall
      ? `${season}:wall:${footprint.cols}x${footprint.rows}`
      : `${season}:floor:${footprint.na}x${footprint.nb}`;
    if (spotCache.has(cacheKey)) return spotCache.get(cacheKey);
    const spots = [];
    const [from, to] = TILE_RANGE;
    if (wall) {
      for (const side of ["left-wall", "right-wall"]) {
        for (let col = from; col <= to; col += 1) for (let row = 0; row + footprint.rows <= WALL_ROWS; row += 1) {
          const spot = wallSpot(season, side, col, row, footprint.cols, footprint.rows);
          if (wallSpotUsable(season, spot)) spots.push(spot);
        }
      }
    } else {
      for (let a = from; a <= to; a += 1) for (let b = from; b <= to; b += 1) {
        const spot = floorSpot(season, a, b, footprint.na, footprint.nb);
        const usable = spot.keys.every((key) => {
          const [ka, kb] = key.split(":").map(Number);
          return floorCellUsable(season, ka, kb);
        });
        if (usable) spots.push(spot);
      }
    }
    for (const spot of spots) {
      spot.center = { x: round2(spot.center.x), y: round2(spot.center.y) };
      spot.id = `${spot.surface}/${spot.keys.join(",")}`;
    }
    spotCache.set(cacheKey, spots);
    return spots;
  }

  // 누른 곳(또는 저장된 위치)에서 가장 가까운 자리. 저장된 위치가 자리 가운데라면 그 자리가 그대로 나옴
  function snapToSpot(season, itemId, x, y, aspect = 1.3, direction = 0) {
    let best = null;
    let bestDistance = Infinity;
    for (const spot of itemSpots(season, itemId, direction)) {
      const distance = Math.hypot((spot.center.x - x) * aspect, spot.center.y - y);
      if (distance < bestDistance) {
        best = spot;
        bestDistance = distance;
      }
    }
    return best;
  }

  // 책상·테이블 위에 올릴 수 있는 작은 소품: 바닥에 세워 두는 1칸 아이템 중 기본 크기 비율이 0.75 이하
  function canStack(itemId) {
    return !WALL_ITEMS.has(itemId) && !FLOOR_COVERINGS.has(itemId) && !HOST_TOPS[itemId]
      && itemCells(itemId) === 1 && (itemScale(itemId) <= 0.75 || DESK_ITEMS.has(itemId));
  }

  // 이 소품을 이 가구 위에 올릴 수 있는지: 책상·테이블에는 작은 소품 모두, 침대·소파·의자에는 푹신하거나 가벼운 소품만
  function canStackOn(itemId, hostId) {
    if (!canStack(itemId)) return false;
    if (TABLE_TOPS[hostId]) return true;
    return Boolean(SEAT_TOPS[hostId]) && SOFT_ITEMS.has(itemId);
  }

  // tableCells 값에서 가구 이름 꺼내기: 이름 문자열 또는 { placement: { itemId } }
  const hostIdOf = (value) => (typeof value === "string" ? value : value?.placement?.itemId);

  // 같은 칸에 둘 수 없는 것끼리 묶는 칸 이름(러그 위에는 가구를, 가구 위에는 작은 소품을 놓을 수 있음).
  // tableCells: 위에 올릴 수 있는 가구가 차지한 바닥 칸. Map(칸 이름 -> 가구) 또는 Set(칸 이름, 책상·테이블로 봄)
  function occupiedCells(spot, itemId, tableCells = null) {
    let layer = spot.surface === "floor" ? (FLOOR_COVERINGS.has(itemId) ? "floor-cover" : "floor") : spot.surface;
    if (layer === "floor" && tableCells && spot.keys.every((key) => tableCells.has(key))) {
      const ok = tableCells instanceof Map
        ? spot.keys.every((key) => canStackOn(itemId, hostIdOf(tableCells.get(key))))
        : canStack(itemId);
      if (ok) layer = "table-top";
    }
    return spot.keys.map((key) => `${layer}/${key}`);
  }

  // 러그 가운데에 놓이는 아이템: 2칸 러그 위에 1칸 아이템이 혼자 있으면 그 아이템은 러그 한가운데에 보임
  // (저장 위치는 그대로 칸 가운데). entries: [{ id, itemId, spot, stacked }] -> Map(id -> 러그 자리)
  function rugCenters(entries) {
    const centered = new Map();
    for (const rug of entries) {
      if (!FLOOR_COVERINGS.has(rug.itemId) || rug.spot.keys.length < 2) continue;
      const on = entries.filter((entry) => entry !== rug && entry.spot.surface === "floor" && !entry.stacked
        && !FLOOR_COVERINGS.has(entry.itemId) && entry.spot.keys.some((key) => rug.spot.keys.includes(key)));
      if (on.length === 1 && on[0].spot.keys.length === 1) centered.set(on[0].id, rug.spot);
    }
    return centered;
  }

  // 저장된 배치를 방 칸에 맞출 때 서로 겹치는 아이템만 가장 가까운 빈자리로 옮김(방 구조가 바뀌어 예전 좌표가
  // 같은 칸으로 모일 때). 겹치지 않는 아이템은 그대로 두고, 아이템을 지우지 않음(빈자리가 없으면 그 자리 그대로).
  // 바닥에 까는 것 -> 위에 올릴 수 있는 가구 -> 나머지 순서로 자리를 잡음(같은 무리 안에서는 저장된 순서).
  // placements의 x·y를 바꿈. 옮긴 아이템 수를 돌려줌
  function settlePlacements(season, placements, aspect) {
    const rank = (p) => (FLOOR_COVERINGS.has(p.itemId) ? 0 : HOST_TOPS[p.itemId] ? 1 : 2);
    const ordered = placements.map((p, index) => [p, index])
      .sort(([p, i], [q, j]) => rank(p) - rank(q) || i - j).map(([p]) => p);
    const tables = new Map();
    const taken = new Set();
    let moved = 0;
    for (const placement of ordered) {
      const { itemId } = placement;
      if (typeof itemId !== "string" || !Number.isFinite(placement.x) || !Number.isFinite(placement.y)) continue;
      const direction = WALL_ITEMS.has(itemId) ? 0 : (placement.direction ?? 0);
      let spot = snapToSpot(season, itemId, placement.x, placement.y, aspect, direction);
      if (!spot) continue;
      const free = (candidate) => occupiedCells(candidate, itemId, tables).every((cell) => !taken.has(cell));
      if (!free(spot)) {
        const ratio = aspect ?? 1.3;
        const distance = (s) => Math.hypot((s.center.x - placement.x) * ratio, s.center.y - placement.y);
        const other = [...itemSpots(season, itemId, direction)].sort((p, q) => distance(p) - distance(q)).find(free);
        if (other) {
          spot = other;
          placement.x = spot.center.x;
          placement.y = spot.center.y;
          moved += 1;
        }
      }
      occupiedCells(spot, itemId, tables).forEach((cell) => taken.add(cell));
      if (HOST_TOPS[itemId] && spot.surface === "floor") spot.keys.forEach((key) => tables.set(key, itemId));
    }
    return moved;
  }

  // 사용자가 정한 앞뒤 순서(layer): 0이면 자동(앞쪽에 있을수록 위), 양수는 모든 자동 아이템보다 위(클수록 위),
  // 음수는 모든 자동 아이템보다 아래(작을수록 아래)
  function stackOrder(autoOrder, layer = 0) {
    if (layer > 0) return 10000 + layer;
    if (layer < 0) return layer;
    return autoOrder;
  }

  // 맨 위로(toTop) 또는 맨 아래로: 고른 아이템만 순서를 바꾸고, 나머지 사용자가 정한 순서는 차례를 지킨 채 1, 2, 3…으로 다시 매김
  function restack(placements, placementId, toTop) {
    const target = placements.find((placement) => placement.id === placementId);
    if (!target) return;
    const above = placements.filter((p) => p !== target && p.layer > 0).sort((a, b) => a.layer - b.layer);
    const below = placements.filter((p) => p !== target && p.layer < 0).sort((a, b) => b.layer - a.layer);
    if (toTop) above.push(target);
    else below.push(target);
    above.forEach((placement, index) => { placement.layer = index + 1; });
    below.forEach((placement, index) => { placement.layer = -(index + 1); });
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
    ROOM_LAYOUT, ROOM_ASPECT, WALL_HEIGHT, DOORS, ROOM_FLOOR_EDGE, ROOM_TILES, FLAT_WALL_ITEMS, WALL_ITEMS, FLOOR_COVERINGS, ITEM_SEASONS, ITEM_SCALES, TWO_CELL_ITEMS,
    DIRECTIONS, DIRECTION_LABELS, ITEM_DIRECTION_IMAGES, TABLE_TOPS, SEAT_TOPS, SOFT_ITEMS, DESK_ITEMS, HOST_TOPS, LIGHT_ITEMS,
    WALL_OBSTACLES, WINDOW_DECOR, WINDOWS, windowDecorFit, windowSpots,
    ITEM_SIZES, SPRITE_BOUNDS, ITEM_ART, ART_TILE_PX, FLOOR_ANCHOR_DEPTH,
    itemSize, itemFootprint, spriteBounds, itemLayout, floorSpot, wallSpot,
    roomSurface, itemSurface, itemScale, itemCells, spriteSeason, itemLayer,
    tileAt, tilePoint, floorAxis, rotateDirection, directionImageReady, itemSpritePath,
    itemSpots, gridSpots, snapToSpot, settlePlacements, canStack, canStackOn, occupiedCells, rugCenters, stackOrder, restack,
  };
})();
