const STORAGE_KEY = "mood-room-v1";

const ITEM_CATALOG = [
  { id: "bed", name: "포근한 침대", category: "가구" },
  { id: "sofa", name: "말랑 소파", category: "가구" },
  { id: "plant", name: "초록 화분", category: "식물" },
  { id: "desk", name: "작은 의자", category: "가구" },
  { id: "lamp", name: "별빛 조명", category: "조명" },
  { id: "bookshelf", name: "책장", category: "가구" },
  { id: "record", name: "레코드 플레이어", category: "음악" },
  { id: "guitar", name: "나무 기타", category: "음악" },
  { id: "keyboard", name: "작은 키보드", category: "음악" },
  { id: "flower", name: "꽃다발", category: "식물" },
  { id: "clock", name: "마음 시계", category: "데코" },
  { id: "cushion", name: "동그란 쿠션", category: "가구" },
  { id: "snowglobe", name: "작은 오르골", category: "데코" },
  { id: "armchair", name: "체크 안락의자", category: "가구" },
  { id: "writing-desk", name: "작은 책상", category: "가구" },
  { id: "tea-table", name: "원형 티 테이블", category: "가구" },
  { id: "record-shelf", name: "레코드 수납장", category: "가구" },
  { id: "sideboard", name: "꽃 장식 수납장", category: "가구" },
  { id: "dresser", name: "서랍장", category: "가구" },
  { id: "trolley", name: "이동식 선반", category: "가구" },
  { id: "check-rug", name: "체크 러그", category: "가구" },
  { id: "round-rug", name: "동그란 러그", category: "가구" },
  { id: "desktop", name: "레트로 컴퓨터", category: "전자" },
  { id: "laptop", name: "노트북", category: "전자" },
  { id: "monitor", name: "모니터", category: "전자" },
  { id: "computer-keyboard", name: "컴퓨터 키보드", category: "전자" },
  { id: "mouse", name: "마우스", category: "전자" },
  { id: "speakers", name: "스피커 세트", category: "전자" },
  { id: "headphones", name: "헤드폰", category: "전자" },
  { id: "headphone-stand", name: "헤드폰 거치대", category: "전자" },
  { id: "microphone", name: "마이크", category: "전자" },
  { id: "radio", name: "레트로 라디오", category: "전자" },
  { id: "camera", name: "즉석 카메라", category: "전자" },
  { id: "handheld", name: "휴대용 게임기", category: "전자" },
  { id: "television", name: "레트로 텔레비전", category: "전자" },
  { id: "digital-clock", name: "디지털 시계", category: "전자" },
  { id: "vinyl", name: "바이닐 음반", category: "음악" },
  { id: "record-crate", name: "음반 보관함", category: "음악" },
  { id: "electric-guitar", name: "일렉트릭 기타", category: "음악" },
  { id: "drums", name: "드럼 세트", category: "음악" },
  { id: "floor-lamp", name: "플로어 램프", category: "조명" },
  { id: "pendant", name: "펜던트 조명", category: "조명" },
  { id: "lantern", name: "손잡이 랜턴", category: "조명" },
  { id: "string-lights", name: "전구 가랜드", category: "조명" },
  { id: "candle", name: "별무늬 캔들", category: "조명" },
  { id: "shell-lamp", name: "조개 조명", category: "조명" },
  { id: "picture", name: "노을 액자", category: "데코" },
  { id: "photo-garland", name: "사진 가랜드", category: "데코" },
  { id: "standing-mirror", name: "스탠드 거울", category: "데코" },
  { id: "memo-grid", name: "메모 사진 보드", category: "데코" },
  { id: "ribbon-mirror", name: "리본 거울", category: "데코" },
  { id: "wreath", name: "꽃 리스", category: "데코" },
  { id: "hanging-plant", name: "행잉 화분", category: "식물" },
  { id: "hydrangea", name: "수국 화분", category: "식물" },
  { id: "tulips", name: "튤립 꽃병", category: "식물" },
  { id: "sunflowers", name: "해바라기 꽃병", category: "식물" },
  { id: "maple-vase", name: "단풍 꽃병", category: "식물" },
  { id: "cotton-vase", name: "목화 꽃병", category: "식물" },
  { id: "snowman", name: "목도리 눈사람", category: "계절", outdoor: true },
  { id: "holiday-tree", name: "크리스마스트리", category: "계절" },
  { id: "cherry-tree", name: "벚꽃나무", category: "계절", outdoor: true },
  { id: "surf-set", name: "서핑 보드와 야자수", category: "계절", outdoor: true },
  { id: "beach-chair", name: "파라솔과 비치 의자", category: "계절", outdoor: true },
  { id: "pinwheel", name: "바람개비 화분", category: "계절", outdoor: true },
  { id: "maple-leaves", name: "가을 낙엽", category: "계절", outdoor: true },
  { id: "snow-lantern", name: "눈 덮인 랜턴", category: "계절", outdoor: true },
  { id: "heart-pillow", name: "하트 쿠션", category: "가구" },
  { id: "step-stool", name: "원목 발판", category: "가구" },
  { id: "rocking-chair", name: "흔들의자", category: "가구" },
  { id: "gingham-ottoman", name: "체크 오토만", category: "가구" },
  { id: "mushroom-lamp", name: "버섯 무드등", category: "조명" },
  { id: "star-nightlight", name: "별 무드등", category: "조명" },
  { id: "moon-nightlight", name: "초승달 무드등", category: "조명" },
  { id: "paper-globe-lamp", name: "종이 구슬 조명", category: "조명" },
  { id: "succulent-pot", name: "다육이 화분", category: "식물" },
  { id: "cactus-pot", name: "꽃 선인장 화분", category: "식물" },
  { id: "ivy-stand", name: "아이비 화분 받침", category: "식물" },
  { id: "daisy-vase", name: "데이지 꽃병", category: "식물" },
  { id: "teddy-bear", name: "리본 곰 인형", category: "데코" },
  { id: "teacup-saucer", name: "꽃무늬 찻잔", category: "데코" },
  { id: "pastel-book-stack", name: "파스텔 책 더미", category: "데코" },
  { id: "heart-jewelry-box", name: "하트 보석함", category: "데코" },
  { id: "cassette-player", name: "휴대용 카세트", category: "음악" },
  { id: "cassette-tape", name: "장미 카세트 테이프", category: "음악" },
  { id: "jukebox", name: "핑크 주크박스", category: "음악" },
  { id: "violin", name: "작은 바이올린", category: "음악" },
  { id: "trumpet", name: "금빛 트럼펫", category: "음악" },
  { id: "accordion", name: "꽃무늬 아코디언", category: "음악" },
  { id: "heart-desk-fan", name: "하트 탁상 선풍기", category: "전자" },
  { id: "rotary-phone", name: "다이얼 전화기", category: "전자" },
  { id: "film-projector", name: "필름 영사기", category: "전자" },
  { id: "strawberry-shortcake", name: "딸기 쇼트케이크", category: "데코" },
  { id: "fern-terrarium", name: "고사리 테라리움", category: "식물" },
  { id: "sleepy-rabbit", name: "잠자는 토끼 인형", category: "데코" },
  { id: "umbrella-stand", name: "꽃무늬 우산꽂이", category: "계절" },
  { id: "pumpkin", name: "동글 호박", category: "계절" },
  { id: "gift-stack", name: "리본 선물 상자", category: "계절" },
  { id: "ski-set", name: "파스텔 스키 세트", category: "계절", outdoor: true },
  { id: "picnic-basket", name: "체크 피크닉 바구니", category: "계절", outdoor: true },
  { id: "lemonade-cart", name: "체리 레모네이드 카트", category: "계절", outdoor: true },
  { id: "espresso-machine", name: "홈카페 에스프레소 머신", category: "주방", retired: true },
  { id: "electric-kettle", name: "파스텔 전기 주전자", category: "주방", retired: true },
  { id: "bread-toaster", name: "식빵 토스터", category: "주방", retired: true },
  { id: "stand-mixer", name: "홈베이킹 반죽기", category: "주방", retired: true },
  { id: "mini-fridge", name: "레트로 미니 냉장고", category: "주방", retired: true },
  { id: "kitchen-hutch", name: "그릇 진열장", category: "주방", retired: true },
  { id: "washing-machine", name: "드럼 세탁기", category: "생활", retired: true },
  { id: "laundry-basket", name: "빨래 바구니", category: "생활", retired: true },
  { id: "upright-vacuum", name: "스틱 청소기", category: "생활", retired: true },
  { id: "sewing-machine", name: "작은 재봉틀", category: "취미", retired: true },
  { id: "clawfoot-tub", name: "발 달린 욕조", category: "욕실", retired: true },
  { id: "vanity-sink", name: "세면대 수납장", category: "욕실", retired: true },
  { id: "towel-rack", name: "수건 걸이", category: "욕실", retired: true },
  { id: "bath-scale", name: "욕실 체중계", category: "욕실", retired: true },
  { id: "soap-pump", name: "거품 비누 디스펜서", category: "욕실", retired: true },
  { id: "cat-tower", name: "고양이 캣타워", category: "반려동물" },
  { id: "pet-bed", name: "반려동물 방석", category: "반려동물", retired: true },
  { id: "aquarium", name: "작은 열대어 어항", category: "반려동물" },
  { id: "chess-set", name: "미니 체스 세트", category: "취미" },
  { id: "toy-blocks", name: "알록달록 장난감 블록", category: "취미" },
  { id: "artist-easel", name: "그림 이젤", category: "취미" },
  { id: "yarn-basket", name: "뜨개질 바구니", category: "취미" },
  { id: "telescope", name: "실내용 천체 망원경", category: "취미" },
  { id: "drawing-tablet", name: "펜 태블릿", category: "전자" },
  { id: "model-train", name: "미니어처 기차", category: "취미" },
  { id: "wardrobe", name: "옷장", category: "가구" },
  { id: "folding-screen", name: "패브릭 파티션", category: "가구" },
  { id: "vanity-table", name: "리본 화장대", category: "가구" },
  { id: "bedside-table", name: "침대 옆 협탁", category: "가구" },
  { id: "slipper-pair", name: "폭신한 실내 슬리퍼", category: "생활" },
  { id: "reading-bench", name: "창가 독서 벤치", category: "가구" },
  { id: "cloud-wall-shelf", name: "구름 벽 선반", category: "데코" },
  { id: "plaid-blanket", name: "체크 무릎담요", category: "데코" },
  { id: "stationery-organizer", name: "문구 정리함", category: "데코" },
  { id: "glass-display-case", name: "유리 수집품 장식장", category: "가구" },
  { id: "macrame-wall-hanging", name: "마크라메 벽 장식", category: "데코" },
  { id: "pressed-flower-frame", name: "압화 액자", category: "데코" },
  { id: "board-game-stack", name: "보드게임 상자 더미", category: "취미" },
  { id: "mini-arcade", name: "미니 아케이드 게임기", category: "전자" },
  { id: "hanging-egg-chair", name: "실내 행잉 체어", category: "가구" },
  { id: "upright-piano", name: "업라이트 피아노", category: "음악" },
  { id: "photo-album", name: "추억 사진 앨범", category: "데코" },
  { id: "moon-phase-mobile", name: "달의 위상 모빌", category: "데코" },
  { id: "painted-dollhouse", name: "미니어처 인형의 집", category: "취미" },
  { id: "desk-globe", name: "책상용 지구본", category: "데코" },
  { id: "calico-cat", name: "낮잠 자는 삼색 고양이", category: "반려동물" },
];
// Keep excluded items available to rooms that already contain them.
const ITEMS = ITEM_CATALOG.filter((item) => !item.outdoor && !item.retired);
const ACTIVE_ITEM_IDS = new Set(ITEMS.map((item) => item.id));
const ITEMS_BY_ID = new Map(ITEM_CATALOG.map((item) => [item.id, item]));

const SEASONS = {
  spring: { label: "봄 · 벚꽃", emoji: "🌸" },
  summer: { label: "여름 · 바다", emoji: "🌊" },
  autumn: { label: "가을 · 단풍", emoji: "🍂" },
  winter: { label: "겨울 · 눈 내리는 밤", emoji: "❄️" },
};

// 방 배경: 최종 배경 PNG가 등록되면 그 그림, 아직 없으면 방 구조 규격으로 그린 임시 배경(room-art.js)
const ROOM_ART = Object.fromEntries(Object.keys(SEASONS).map((season) => [season, globalThis.MoodRoomArt.roomArtUrl(season)]));

// 벽·바닥 계산, 벽/바닥 아이템 구분, 계절 아이템 그림 규칙은 room-surface.js에 있습니다(시험과 같이 씀).
// 아이템은 바닥 타일·벽 칸에 맞춰 놓습니다(작은 아이템 1칸, 큰 아이템 2칸). 칸 계산도 room-surface.js에 있습니다.
// 가구 방향(4방향 그림), 가구 위 소품, 러그 가운데 배치, 빛 내는 아이템, 앞뒤 순서 규칙도 room-surface.js에 있습니다.
const {
  FLAT_WALL_ITEMS, WALL_ITEMS, FLOOR_COVERINGS, ROOM_FLOOR_EDGE, ROOM_ASPECT, DIRECTION_LABELS, HOST_TOPS, SEAT_TOPS, LIGHT_ITEMS, ITEM_ART,
  roomSurface, itemCells, itemFootprint, itemLayout, itemLayer, rotateDirection, directionImageReady,
  itemSpots, gridSpots, snapToSpot, settlePlacements, canStackOn, occupiedCells, rugCenters, stackOrder, restack, windowDecorFit,
  itemSpritePath: directionalSpritePath,
} = globalThis.MoodRoomSurface;
// 아이템 크기·기준점은 room-surface.js의 itemLayout이 정함(차지하는 칸 수 × 아이템별 크기 표 × 그림에서 보이는 영역)
// 바닥에 세워 두는 아이템 아래의 옅은 접지 그림자(차지한 칸 모양). 끄려면 false
const CONTACT_SHADOWS = true;
// 빛 내는 아이템의 빛 세기: 밤인 겨울 방이 가장 밝게, 낮인 봄·여름 방은 은은하게
const GLOW_STRENGTH = { spring: 0.55, summer: 0.5, autumn: 0.8, winter: 1 };
// 침대·소파·의자 위 소품: 팔걸이·머리판에 걸리지 않게 가구 가운데 쪽으로 이만큼 당기고, 이만큼 작게 보임
const SEAT_PULL = 0.5;
const SEAT_RIDER_SCALE = 0.8;

const $ = (selector) => document.querySelector(selector);
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const embedded = window.parent !== window && new URLSearchParams(window.location.search).has("moodwave");
if (embedded) document.documentElement.classList.add("is-embedded");
let roomStorageKey = embedded ? null : STORAGE_KEY;
let state = roomStorageKey ? loadState() : emptyMonth(todayKey().slice(0, 7));
let selectedItemId = null;
let toastTimer;
let activeDrag = null;
// 방에서 고른(누른) 아이템: 방 아래 도구줄의 돌리기·좌우 반전·맨 위로·맨 아래로가 이 아이템을 다룸
let activePlacementId = null;
let recordedMonths = null;
let historyLoading = false;
let historyFailed = false;
// MoodWave 안에서 열면 방 배치를 브라우저가 아니라 계정(서버)에 저장합니다. 서버 값을 받기 전에는 저장하지 않습니다.
let serverRoomReady = false;

function todayKey() {
  return new Date(Date.now() + KST_OFFSET_MS).toISOString().slice(0, 10);
}

function seasonForMonth(month) {
  const monthNumber = Number(month.slice(5, 7));
  if ([3, 4, 5].includes(monthNumber)) return "spring";
  if ([6, 7, 8].includes(monthNumber)) return "summer";
  if ([9, 10, 11].includes(monthNumber)) return "autumn";
  return "winter";
}

function emptyMonth(month) {
  return {
    currentMonth: month,
    entries: [],
    inventory: {},
    placedItems: [],
    placementComplete: false,
    archives: [],
  };
}

// 저장된 방의 배치를 지금 방 구조의 칸에 맞춤: 방 구조가 바뀌어 예전 좌표가 같은 칸으로 모인 아이템만 가까운 빈칸으로 옮김
// (아이템·저장 형식은 그대로, 다음에 저장할 때 옮긴 좌표가 저장됨)
function settleRoom(room, month) {
  if (Array.isArray(room?.placedItems)) settlePlacements(seasonForMonth(month), room.placedItems);
  return room;
}

function settleState(next) {
  settleRoom(next, next.currentMonth);
  next.archives.forEach((archive) => settleRoom(archive, archive.month));
  return next;
}

function loadState(currentMonth = todayKey().slice(0, 7)) {
  try {
    const saved = localStorage.getItem(roomStorageKey);
    if (!saved) return emptyMonth(currentMonth);

    const parsed = JSON.parse(saved);
    if (!parsed || typeof parsed !== "object") return emptyMonth(currentMonth);

    const savedMonth = typeof parsed.currentMonth === "string" ? parsed.currentMonth : currentMonth;
    const archives = Array.isArray(parsed.archives) ? parsed.archives : [];

    if (savedMonth !== currentMonth) {
      const previousArchive = {
        month: savedMonth,
        entries: Array.isArray(parsed.entries) ? parsed.entries : [],
        inventory: parsed.inventory && typeof parsed.inventory === "object" ? parsed.inventory : {},
        placedItems: Array.isArray(parsed.placedItems) ? parsed.placedItems : [],
        placementComplete: parsed.placementComplete === true,
      };
      const next = emptyMonth(currentMonth);
      next.archives = [previousArchive, ...archives.filter((archive) => archive.month !== savedMonth)];
      localStorage.setItem(roomStorageKey, JSON.stringify(next));
      return settleState(next);
    }

    return settleState({
      ...emptyMonth(currentMonth),
      entries: Array.isArray(parsed.entries) ? parsed.entries : [],
      inventory: parsed.inventory && typeof parsed.inventory === "object" ? parsed.inventory : {},
      placedItems: Array.isArray(parsed.placedItems) ? parsed.placedItems : [],
      placementComplete: parsed.placementComplete === true,
      archives,
    });
  } catch (error) {
    console.error("미니홈피 데이터를 불러오지 못했습니다.", error);
    return emptyMonth(currentMonth);
  }
}

function saveState() {
  if (embedded) {
    if (!serverRoomReady) return;
    window.parent.postMessage({
      type: "moodwave:minihome-save-room",
      month: state.currentMonth,
      room: {
        // 방향·좌우 반전·앞뒤 순서는 기본값(정면, 반전 없음, 자동 순서)이면 보내지 않음
        placements: state.placedItems.map(({ itemId, x, y, flipped, direction, layer }) => ({
          itemId, x, y,
          ...(flipped ? { flipped: true } : {}),
          ...(direction ? { direction } : {}),
          ...(layer ? { layer } : {}),
        })),
        placementComplete: state.placementComplete,
      },
    }, window.location.origin);
    return;
  }
  if (!roomStorageKey) return;
  try {
    localStorage.setItem(roomStorageKey, JSON.stringify(state));
  } catch (error) {
    console.error("미니홈피 데이터를 저장하지 못했습니다.", error);
    showToast("저장 공간이 부족해요. 브라우저 저장 공간을 확인해 주세요.");
  }
}

function formatMonth(month) {
  if (typeof month !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    return "알 수 없는 달";
  }
  const [year, value] = month.split("-").map(Number);
  return `${year}년 ${value}월`;
}

function updateMonthIfNeeded() {
  const latestMonth = todayKey().slice(0, 7);
  if (latestMonth === state.currentMonth) return false;

  const archive = {
    month: state.currentMonth,
    entries: state.entries,
    inventory: state.inventory,
    placedItems: state.placedItems,
    placementComplete: state.placementComplete,
  };
  state = {
    ...emptyMonth(latestMonth),
    archives: [archive, ...state.archives.filter((item) => item.month !== archive.month)],
  };
  selectedItemId = null;
  activeDrag = null;
  saveState();
  return true;
}

function getItem(itemId) {
  return ITEMS_BY_ID.get(itemId);
}

function getInventoryCount(itemId) {
  return Math.max(0, Number(state.inventory[itemId]) || 0);
}

function totalInventory() {
  return ITEMS.reduce((total, item) => total + getInventoryCount(item.id), 0);
}

function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("is-visible");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), 3300);
}

function renderStats() {
  // 이번 달 저장한 기록 수는 방 기록용으로 받은 달별 기록 수에서 꺼냅니다(못 받았거나 단독 실행이면 —).
  $("#monthlyRecordCount").textContent = recordedMonths ? String(recordedMonths.get(state.currentMonth) ?? 0) : "—";
  const placed = state.placedItems.length;
  const activePlaced = state.placedItems.filter(({ itemId }) => ACTIVE_ITEM_IDS.has(itemId)).length;
  const totalEntries = state.entries.length;
  const totalItems = totalInventory();
  const hasTodayEntry = state.entries.some((entry) => entry.date === todayKey());
  const uniqueDates = new Set(state.entries.map((entry) => entry.date));

  $("#monthLabel").textContent = formatMonth(state.currentMonth);
  $("#rewardsCount").textContent = String(totalEntries);
  $("#itemsCount").textContent = String(totalItems + activePlaced);
  $("#placedCount").textContent = String(placed);
  $("#inventoryTotal").textContent = String(totalItems);
  $("#streakText").textContent = hasTodayEntry
    ? "오늘 MoodWave 기록 보상을 받았어요."
    : uniqueDates.size
      ? `${uniqueDates.size}일의 MoodWave 기록 보상을 받았어요.`
      : "MoodWave에서 오늘의 기록을 저장해 보세요.";
  $("#roomEmptyNote").classList.toggle("is-hidden", placed > 0);
  const season = seasonForMonth(state.currentMonth);
  $("#roomSeason").textContent = SEASONS[season].label;
  setRoomTheme($("#roomStage"), season);
}

function setRoomTheme(stage, season) {
  const selectedSeason = SEASONS[season] ? season : "spring";
  stage.className = `room-stage season-${selectedSeason} has-art`;
  stage.querySelector(".room-art").src = ROOM_ART[selectedSeason];
}

function itemSpritePath(itemId, season, direction = 0) {
  return directionalSpritePath(itemId, SEASONS[season] ? season : "spring", direction);
}

function renderInventory() {
  const season = seasonForMonth(state.currentMonth);
  const list = $("#inventoryList");
  list.replaceChildren();
  $("#inventoryCatalogCount").textContent = `전체 ${ITEMS.length}종`;

  const visibleItems = [...ITEMS].sort((first, second) =>
    Number(getInventoryCount(second.id) > 0) - Number(getInventoryCount(first.id) > 0));
  visibleItems.forEach((item) => {
    const count = getInventoryCount(item.id);
    const button = document.createElement("button");
    button.type = "button";
    button.className = `inventory-item${selectedItemId === item.id ? " is-selected" : ""}`;
    button.disabled = count < 1;
    button.setAttribute("aria-pressed", String(selectedItemId === item.id));
    button.setAttribute("aria-label", `${item.name}, ${count}개 보유`);
    button.innerHTML = `
      <img class="item-sprite inventory-sprite" src="${itemSpritePath(item.id, season)}" alt="" loading="lazy" draggable="false" />
      <span class="inventory-meta">
        <span class="inventory-name">${item.name}</span>
        <span class="inventory-qty">${item.category} · ${count}개</span>
      </span>
    `;
    button.addEventListener("click", (event) => {
      selectedItemId = selectedItemId === item.id ? null : item.id;
      renderInventory();
      renderGrid(selectedItemId);
      if (selectedItemId && event.detail > 0) {
        $("#roomEditor").scrollIntoView({ block: "start" });
      }
    });
    list.append(button);
  });

  $("#roomHint").textContent = selectedItemId
    ? `${getItem(selectedItemId).name}을(를) 놓고 싶은 칸을 눌러주세요. 키보드는 방에서 Enter를 누르면 가운데 빈 칸에 놓여요.`
    : state.placementComplete
      ? "배치 편집을 누르면 다시 꾸밀 수 있어요."
      : "아이템을 고른 뒤 방을 눌러 배치해 보세요.";
  renderPlacementStatus();
  $("#inventoryHelp").textContent = selectedItemId
    ? "방 안을 누르면 선택한 아이템이 배치돼요."
    : totalInventory()
      ? "아이템을 선택한 뒤 방 안에 놓아보세요."
      : "MoodWave에서 받은 아이템이 여기에 모여요.";
}

function enableInventoryDrag(list) {
  let drag = null;
  let suppressClick = false;

  list.addEventListener("pointerdown", (event) => {
    if (event.pointerType !== "mouse" || event.button !== 0 || drag) return;
    suppressClick = false;
    const contentRight = list.getBoundingClientRect().left + list.clientLeft + list.clientWidth;
    if (event.clientX >= contentRight || list.scrollHeight <= list.clientHeight) return;
    drag = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, scrollTop: list.scrollTop, started: false };
  });

  list.addEventListener("pointermove", (event) => {
    if (event.pointerId !== drag?.pointerId) return;
    const distance = event.clientY - drag.y;
    if (!drag.started) {
      if (Math.abs(distance) < 6 || Math.abs(distance) < Math.abs(event.clientX - drag.x)) return;
      drag.started = true;
      list.setPointerCapture(event.pointerId);
      list.classList.add("is-drag-scrolling");
      suppressClick = true;
    }
    event.preventDefault();
    list.scrollTop = drag.scrollTop - distance;
  });

  function endDrag(event) {
    if (event.pointerId !== drag?.pointerId) return;
    list.classList.remove("is-drag-scrolling");
    drag = null;
  }

  list.addEventListener("pointerup", endDrag);
  list.addEventListener("pointercancel", endDrag);
  list.addEventListener("lostpointercapture", endDrag);
  list.addEventListener("pointerleave", (event) => {
    if (!drag?.started) endDrag(event);
  });
  list.addEventListener("click", (event) => {
    if (!suppressClick || event.detail === 0) return;
    suppressClick = false;
    event.preventDefault();
    event.stopPropagation();
  }, true);
}

// 방의 가로:세로 비율. 아직 화면에 없으면(닫힌 창 안 미리보기) 미리 정한 비율을 씀
function roomAspect(element) {
  const room = element.parentElement;
  return room?.clientHeight ? room.clientWidth / room.clientHeight : Number(element.dataset.roomAspectRatio);
}

// 가구 방향(0 정면, 1 앞 측면, 2 뒤, 3 뒤 측면). 벽 아이템은 놓인 벽을 따르므로 늘 정면
function placementDirection(placement) {
  return WALL_ITEMS.has(placement.itemId) ? 0 : (placement.direction ?? 0);
}

// 저장된 위치(자리 가운데)에서 아이템의 자리를 찾음. 예전처럼 자유롭게 놓았던 위치는 가장 가까운 칸으로 맞춤
function placementSpot(placement, season) {
  return snapToSpot(season, placement.itemId, placement.x, placement.y, undefined, placementDirection(placement));
}

// 위에 소품을 올릴 수 있는 가구(책상·테이블·침대·소파·의자)가 차지한 바닥 칸: 칸 이름 -> { placement, spot }
function tableMap(placements, season, except = new Set()) {
  const tables = new Map();
  for (const placement of placements) {
    if (except.has(placement.id) || !HOST_TOPS[placement.itemId]) continue;
    const spot = placementSpot(placement, season);
    if (spot) spot.keys.forEach((key) => tables.set(key, { placement, spot }));
  }
  return tables;
}

// 이 자리에 놓인 작은 소품이 올라가 있는 가구(없으면 null)
function tableUnder(spot, itemId, tables) {
  if (!tables || spot.surface !== "floor" || !spot.keys.every((key) => tables.has(key))) return null;
  const table = tables.get(spot.keys[0]);
  return canStackOn(itemId, table.placement.itemId) ? table : null;
}

// 다른 아이템이 차지한 칸(except에 든 아이템은 뺌)과, 그때의 가구 윗면 칸
function roomOccupancy(season, except = new Set()) {
  const tables = tableMap(state.placedItems, season, except);
  const taken = new Set();
  for (const placement of state.placedItems) {
    if (except.has(placement.id)) continue;
    const spot = placementSpot(placement, season);
    if (spot) occupiedCells(spot, placement.itemId, tables).forEach((cell) => taken.add(cell));
  }
  return { taken, tables };
}

function spotIsFree(spot, itemId, { taken, tables }) {
  return occupiedCells(spot, itemId, tables).every((cell) => !taken.has(cell));
}

// 가구 위에 올라가 있는 소품들(가구를 옮기거나 돌리면 함께 움직임)
function ridersOf(tablePlacement, season) {
  if (!HOST_TOPS[tablePlacement.itemId]) return [];
  const tableSpot = placementSpot(tablePlacement, season);
  return state.placedItems.filter((placement) => {
    if (placement === tablePlacement || !canStackOn(placement.itemId, tablePlacement.itemId)) return false;
    const spot = placementSpot(placement, season);
    return spot && tableSpot.keys.includes(spot.keys[0]);
  });
}

// 가구가 from 자리에서 to 자리로 가면 위의 소품도 같은 순서의 칸으로 옮김
function carryRiders(riders, from, to, season) {
  for (const rider of riders) {
    const index = from.keys.indexOf(placementSpot(rider, season).keys[0]);
    const key = to.keys[index] ?? to.keys[0];
    const spot = itemSpots(season, rider.itemId).find((candidate) => candidate.keys[0] === key);
    if (spot) Object.assign(rider, spot.center);
  }
}

// 러그 위에 혼자 있는 1칸 아이템은 러그 한가운데에 보이게: 아이템 id -> 화면에서 옮길 양 { dx, dy }.
// 그 아이템 위에 올린 소품도 같이 옮김
function rugShifts(placements, season, tables) {
  const entries = [];
  for (const placement of placements) {
    const spot = placementSpot(placement, season);
    if (spot) entries.push({ id: placement.id, itemId: placement.itemId, spot, stacked: Boolean(tableUnder(spot, placement.itemId, tables)) });
  }
  const shifts = new Map();
  for (const [id, rug] of rugCenters(entries)) {
    const spot = entries.find((entry) => entry.id === id).spot;
    shifts.set(id, { dx: rug.center.x - spot.center.x, dy: rug.center.y - spot.center.y });
  }
  for (const entry of entries) {
    const table = entry.stacked && tableUnder(entry.spot, entry.itemId, tables);
    if (table && shifts.has(table.placement.id)) shifts.set(entry.id, shifts.get(table.placement.id));
  }
  return shifts;
}

function shiftSpot(spot, shift) {
  if (!shift) return spot;
  const move = (point) => ({ x: point.x + shift.dx, y: point.y + shift.dy });
  return {
    ...spot, center: move(spot.center), base: move(spot.base), front: move(spot.front ?? spot.base),
    polygon: spot.polygon.map(move),
  };
}

// 화면에 그릴 아이템 상자(방 %). 창문 자리는 창 규격대로, 나머지는 room-surface.js의 itemLayout
function windowLayout(spot, aspect) {
  const win = spot.window;
  // 가랜드가 창 높이 × drop보다 길게 내려오면 가로세로를 같은 비율로 줄임(가운데·위 끝은 그대로)
  const fit = windowDecorFit(win, spot.width * aspect);
  const width = spot.width * fit;
  const height = width * aspect;
  // 가랜드는 그림에서 보이는 위 끝이 창 윗틀 바로 아래에 오게
  const y = win.hangTop != null ? win.hangTop + (0.5 - win.contentTop) * height : spot.center.y;
  return { x: spot.center.x, y, width, height, ratio: 1, contentWidth: width };
}

// 아이템을 자리(spot: 바닥 타일 또는 벽 칸)에 맞춰 그립니다. 그림은 그대로 두고 위치·크기·앞뒤 순서만 정함
function showItemAt(element, spot, tables, shifts = null) {
  const { season, itemId } = element.dataset;
  const aspect = roomAspect(element);
  const flatArtwork = element.dataset.flatArtwork === "true";
  const covering = element.dataset.floorCovering === "true";
  const flipped = element.dataset.flipped === "true";
  // 가구 위의 소품은 가구 윗면 높이만큼 올려 그림
  const table = tableUnder(spot, itemId, tables);
  const onSeat = Boolean(table && SEAT_TOPS[table.placement.itemId]);
  const win = spot.window;
  const shift = shifts?.get(element.dataset.placementId);
  const tableSpot = table && shiftSpot(table.spot, shifts?.get(table.placement.id));
  spot = shiftSpot(spot, shift);
  if (onSeat) {
    spot = shiftSpot(spot, {
      dx: (tableSpot.center.x - spot.center.x) * SEAT_PULL, dy: (tableSpot.center.y - spot.center.y) * SEAT_PULL,
    });
  }
  // 크기·위치: 세워 두는 바닥 아이템은 보이는 그림의 아래 끝이 칸(또는 가구 윗면)에 닿게, 러그와 벽 장식은 칸 가운데에
  let box;
  if (win) {
    box = windowLayout(spot, aspect);
  } else {
    let target = null;
    if (table) {
      // 가구 윗면 높이: 가구 그림 높이 × 윗면 비율만큼 가구 바닥 기준점에서 위
      const host = table.placement;
      const hostBox = itemLayout(host.itemId, tableSpot, aspect, {
        direction: placementDirection(host), flipped: host.flipped === true,
      });
      // 새 규격 그림은 앞 꼭짓점이 그림 아래 끝이므로 거기서 잼(HOST_TOPS도 그 그림에 맞춰 다시 재야 함)
      const hostArt = ITEM_ART[host.itemId];
      const hostBottom = hostArt ? hostBox.ground.y : tableSpot.base.y;
      const topY = hostBottom - hostBox.height * (hostArt?.top ?? HOST_TOPS[host.itemId]);
      target = { x: spot.base.x, y: topY + (spot.base.y - tableSpot.base.y) * 0.35 };
    }
    box = itemLayout(itemId, spot, aspect, {
      direction: Number(element.dataset.direction) || 0,
      flipped: spot.surface === "floor" && flipped && !ITEM_ART[itemId],
      scale: onSeat ? SEAT_RIDER_SCALE : 1,
      target,
    });
  }
  const { x, y, width } = box;
  element.dataset.spot = spot.id;
  if (win) element.dataset.windowSlot = win.slot;
  else delete element.dataset.windowSlot;
  element.dataset.surface = spot.surface;
  element.toggleAttribute("data-on-table", Boolean(table));
  element.style.width = `${width}%`;
  element.style.aspectRatio = box.ratio === 1 ? "" : String(box.ratio);
  element.style.left = `${x}%`;
  element.style.top = `${y}%`;
  element.style.setProperty("--item-width", `${width}cqw`);
  element.style.setProperty("--item-anchor-x", `${x}cqw`);
  element.style.setProperty("--item-anchor-y", `${y}cqh`);
  placeContactShadow(element, spot, box, CONTACT_SHADOWS && spot.surface === "floor" && !covering && !table && !win);

  const onRight = spot.center.x >= ROOM_FLOOR_EDGE[season].cornerX;
  element.style.setProperty("--item-light-side", onRight ? "1" : "-1");
  element.style.setProperty("--glow-strength", String(GLOW_STRENGTH[season] ?? 0.7));
  if (spot.surface === "floor") {
    // 바닥 아이템: 그림은 똑바로 세운 채 좌우반전만 적용(기울이거나 뒤집지 않음)
    // 새 규격(아이소메트릭) 그림은 거울처럼 뒤집으면 차지한 칸의 방향이 바뀌므로 뒤집지 않음(돌리기로 바꿈)
    element.style.setProperty("--sprite-facing", (ITEM_ART[itemId] ? box.mirrored : flipped) ? "-1" : "1");
  } else {
    // 벽 아이템: 왼쪽·오른쪽 벽 중 놓인 벽면을 따라 자동으로 방향이 바뀜
    // 창문 장식은 창틀 윗변과 같은 기울기
    const slope = win ? win.slope : roomSurface(season, x, spot.center.y).slope;
    // Flat decorations follow the wall plane. Upright objects only turn slightly toward it.
    const wallSlope = flatArtwork ? slope : slope * 0.35;
    element.style.setProperty("--wall-angle", `${Math.atan(wallSlope / aspect)}rad`);
    const wallTurn = flatArtwork ? 30 : 11;
    element.style.setProperty("--sprite-turn", `${onRight ? -wallTurn : wallTurn}deg`);
    element.style.setProperty("--sprite-facing", "1");
  }
  // 앞뒤 순서: 자동으로는 벽 장식 < 러그 < 가구, 앞쪽일수록 위, 책상 위 소품은 그 책상 바로 위.
  // 사용자가 맨 위로/맨 아래로를 고르면 그 순서를 따름(이동·회전해도 그대로)
  // 같은 층에서는 차지한 칸의 앞 꼭짓점이 앞(아래)에 있을수록 위: 큰 가구 옆의 작은 소품도 앞뒤가 맞게
  const autoOrder = table
    ? itemLayer("floor", false, tableSpot.front.y) + 1
    : itemLayer(spot.surface, flatArtwork || covering, spot.front.y);
  element.style.setProperty("--item-layer", String(stackOrder(autoOrder, Number(element.dataset.layer) || 0)));
}

// 접지 그림자: 차지한 칸 모양(마름모 비율)의 옅은 타원. 보이는 그림 너비를 넘지 않게, 그림 아래 끝 바로 뒤에 둠
function placeContactShadow(element, spot, box, show) {
  const shadow = element.querySelector(".room-item-contact");
  if (!shadow) return;
  shadow.hidden = !show;
  if (!show) return;
  const xs = spot.polygon.map((p) => p.x);
  const ys = spot.polygon.map((p) => p.y);
  const footWidth = Math.max(...xs) - Math.min(...xs);
  const footHeight = Math.max(...ys) - Math.min(...ys);
  const width = Math.min(footWidth * 0.9, box.contentWidth * 1.05);
  const height = footHeight * (width / footWidth);
  const cx = spot.base.x;
  const cy = spot.base.y - height * 0.2;
  shadow.style.left = `${50 + ((cx - box.x) / box.width) * 100}%`;
  shadow.style.top = `${50 + ((cy - box.y) / box.height) * 100}%`;
  shadow.style.width = `${(width / box.width) * 100}%`;
  shadow.style.height = `${(height / box.height) * 100}%`;
}

// 편집 중 방 위에 칸을 보여 줌: 이 아이템이 놓이는 면의 칸, 이미 찬 칸, 놓일 자리(못 놓으면 빨간색)
function renderGrid(itemId, target = null, except = new Set()) {
  const grid = $("#roomGrid");
  const visible = Boolean(itemId) && !state.placementComplete;
  grid.classList.toggle("is-visible", visible);
  grid.replaceChildren();
  if (!visible) return;
  const season = seasonForMonth(state.currentMonth);
  const occupancy = roomOccupancy(season, except);
  const polygon = (spot, className) => {
    const shape = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
    shape.setAttribute("points", spot.polygon.map((p) => `${p.x},${p.y}`).join(" "));
    if (className) shape.setAttribute("class", className);
    grid.append(shape);
  };
  for (const spot of gridSpots(season, itemId)) {
    const classes = [spot.window ? "is-window" : "", spotIsFree(spot, itemId, occupancy) ? "" : "is-taken"];
    polygon(spot, classes.filter(Boolean).join(" "));
  }
  if (target) polygon(target, spotIsFree(target, itemId, occupancy) ? "is-target" : "is-target is-blocked");
}

function renderRoomItems(container, placements, season, readOnly, placementComplete) {
  container.classList.toggle("is-placement-complete", placementComplete);
  container.replaceChildren();
  const tables = tableMap(placements, season);
  const shifts = rugShifts(placements, season, tables);
  placements.forEach((placement) => {
    const item = getItem(placement.itemId);
    const spot = item && placementSpot(placement, season);
    if (!spot) return;

    const element = document.createElement("span");
    element.className = "placed-item";
    element.dataset.placementId = placement.id;
    element.dataset.itemId = item.id;
    element.dataset.season = season;
    element.dataset.cells = String(itemCells(item.id));
    element.dataset.roomAspectRatio = String(ROOM_ASPECT);
    const onWall = WALL_ITEMS.has(item.id);
    const covering = FLOOR_COVERINGS.has(item.id);
    const direction = placementDirection(placement);
    if (FLAT_WALL_ITEMS.has(item.id)) element.dataset.flatArtwork = "true";
    if (covering) element.dataset.floorCovering = "true";
    if (placement.flipped && !onWall) element.dataset.flipped = "true";
    element.dataset.direction = String(direction);
    if (placement.layer) element.dataset.layer = String(placement.layer);
    const editable = !readOnly && !placementComplete;
    element.classList.toggle("is-active", editable && placement.id === activePlacementId);
    element.title = editable ? `${item.name} · 끌어서 다른 칸으로 옮기기` : item.name;
    element.setAttribute("role", editable ? "group" : "img");
    element.setAttribute("aria-label", editable
      ? `${item.name}. 화살표 키로 한 칸씩 옮기고, R 키로 돌릴 수 있어요.` : item.name);

    const src = itemSpritePath(item.id, season, direction);
    const image = (className) => {
      const img = document.createElement("img");
      img.className = `item-sprite ${className}`;
      img.src = src;
      img.alt = "";
      img.loading = readOnly ? "lazy" : "eager";
      img.draggable = false;
      return img;
    };
    const art = document.createElement("span");
    art.className = "room-item-art";
    // 고해상도 새 그림은 부드럽게 줄여 보여 줌(픽셀 확대용 pixelated를 쓰지 않음)
    if (ITEM_ART[item.id]?.src) element.dataset.hires = "true";
    // 아이템은 그림 그대로(그림자·음영 없음). 빛 내는 아이템만 빛 효과를 겹침
    // 빛 내는 아이템: 바닥에 고인 빛·둘레로 퍼지는 빛(그림 뒤)과 빛나는 곳의 밝은 점(그림 위)
    // 화면·불빛이 앞에 있는 아이템(TV·주크박스)은 옆·뒤로 돌리면 빛이 안 보임
    // 새 그림(ITEM_ART)은 빛나는 곳을 그 그림에서 다시 잰 값(art.light)으로
    const light = direction && directionImageReady(item.id, direction) && !ITEM_ART[item.id]?.src ? null
      : LIGHT_ITEMS[item.id] && { ...LIGHT_ITEMS[item.id], ...ITEM_ART[item.id]?.light };
    if (light) {
      element.dataset.light = light.twinkle ? "twinkle" : "steady";
      element.style.setProperty("--light-x", `${light.x * 100}%`);
      element.style.setProperty("--light-y", `${light.y * 100}%`);
      element.style.setProperty("--light-size", String(light.size));
      element.style.setProperty("--light-color", light.color);
      const halo = document.createElement("span");
      halo.className = "room-item-halo";
      halo.setAttribute("aria-hidden", "true");
      art.prepend(halo);
      if (light.pool && !onWall) {
        const pool = document.createElement("span");
        pool.className = "room-item-pool";
        pool.setAttribute("aria-hidden", "true");
        art.prepend(pool);
      }
    }
    art.append(image("room-item-sprite"));
    // 빛나는 곳(전구·불꽃)만 그림 위에서 조금 더 밝게
    if (light) {
      const glow = document.createElement("span");
      glow.className = "room-item-glow";
      glow.setAttribute("aria-hidden", "true");
      art.append(glow);
    }
    // 접지 그림자(바닥에 세워 두는 아이템만 보임, 위치·크기는 showItemAt이 정함)
    const contact = document.createElement("span");
    contact.className = "room-item-contact";
    contact.setAttribute("aria-hidden", "true");
    contact.hidden = true;
    element.append(contact, art);
    container.append(element); // 방 비율을 재어 그리려면 먼저 방에 넣어야 함
    showItemAt(element, spot, tables, shifts);

    if (editable) {
      const controls = document.createElement("span");
      controls.className = "room-item-controls";
      const removeButton = document.createElement("button");
      removeButton.type = "button";
      removeButton.className = "remove-item";
      removeButton.textContent = "×";
      removeButton.setAttribute("aria-label", `${item.name} 보관함으로 돌려놓기`);
      removeButton.addEventListener("pointerdown", (event) => event.stopPropagation());
      removeButton.addEventListener("click", (event) => {
        event.stopPropagation();
        returnItemToInventory(placement.id);
      });
      controls.append(removeButton);
      element.append(controls);

      element.tabIndex = 0;
      element.addEventListener("focus", () => setActivePlacement(placement.id));
      element.addEventListener("keydown", (event) => moveWithKeyboard(event, element, placement));
      element.addEventListener("pointerdown", (event) => startDragging(event, element, placement));
      element.addEventListener("pointermove", moveDragging);
      element.addEventListener("pointerup", stopDragging);
      element.addEventListener("pointercancel", stopDragging);
      element.addEventListener("lostpointercapture", stopDragging);
    }
  });
}

// ---- 고른 아이템 도구줄(돌리기·좌우 반전·맨 위로·맨 아래로) ----
function activePlacement() {
  if (state.placementComplete) return null;
  return state.placedItems.find((placement) => placement.id === activePlacementId) ?? null;
}

function setActivePlacement(placementId) {
  if (activePlacementId === placementId) return;
  activePlacementId = placementId;
  document.querySelectorAll("#roomItems .placed-item").forEach((element) => {
    element.classList.toggle("is-active", element.dataset.placementId === placementId);
  });
  renderItemToolbar();
}

// 고른 아이템이 차지한 칸(바닥 마름모·벽 칸)을 방 위에 보여 줌. 끄는 동안에는 놓일 칸(renderGrid)이 대신 보임
function renderActiveFootprint() {
  const svg = $("#roomFootprint");
  if (!svg) return;
  svg.replaceChildren();
  const placement = activePlacement();
  if (!placement || activeDrag?.spot) return;
  const spot = placementSpot(placement, seasonForMonth(state.currentMonth));
  if (!spot) return;
  const shape = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
  shape.setAttribute("points", spot.polygon.map((p) => `${p.x},${p.y}`).join(" "));
  shape.setAttribute("class", spot.surface === "floor" ? "is-floor" : "is-wall");
  svg.append(shape);
}

function renderItemToolbar() {
  const toolbar = $("#itemToolbar");
  const placement = activePlacement();
  toolbar.hidden = !placement;
  renderActiveFootprint();
  if (!placement) return;
  const item = getItem(placement.itemId);
  const onWall = WALL_ITEMS.has(item.id);
  const direction = placementDirection(placement);
  $("#itemToolbarName").textContent = item.name;
  const ready = directionImageReady(item.id, direction);
  $("#itemToolbarDirection").textContent = onWall
    ? "벽 장식은 놓인 벽을 따라 방향이 정해져요"
    : `방향: ${DIRECTION_LABELS[direction]}${ready ? "" : " (이 방향 그림 준비 전 · 정면 그림으로 보여요)"}`;
  for (const id of ["#rotateLeftButton", "#rotateRightButton"]) $(id).hidden = onWall;
  $("#flipButton").hidden = onWall || Boolean(ITEM_ART[item.id]);
  $("#flipButton").setAttribute("aria-pressed", String(placement.flipped === true));
  const layer = placement.layer ?? 0;
  $("#layerUpButton").setAttribute("aria-pressed", String(layer > 0));
  $("#layerDownButton").setAttribute("aria-pressed", String(layer < 0));
}

// 도구줄로 바꾼 뒤 방을 다시 그리고, 고른 아이템을 계속 고른 상태로 둠
function refreshAfterEdit(message) {
  saveState();
  renderRoom();
  if (message) showToast(message);
}

// 수평 회전(정면 -> 앞 측면 -> 뒤 -> 뒤 측면). 크기와 바닥 위치는 그대로, 가로·깊이가 다른 가구(3×2·2×1 등)는
// 차지하는 칸의 가로·세로가 바뀜(정사각형 칸을 차지하는 가구는 자리 그대로)
function rotateItem(placement, step) {
  if (updateMonthIfNeeded()) return render();
  if (WALL_ITEMS.has(placement.itemId)) return;
  const season = seasonForMonth(state.currentMonth);
  const direction = rotateDirection(placementDirection(placement), step);
  const current = placementSpot(placement, season);
  const riders = ridersOf(placement, season);
  let target = current;
  if (itemFootprint(placement.itemId, direction).na !== current.footprint.na) {
    // 차지하는 칸이 바뀌므로 지금 자리에서 가장 가까운 빈 자리로(타일 한 장 너비보다 멀면 막힌 것으로 봄)
    const occupancy = roomOccupancy(season, new Set([placement.id, ...riders.map((rider) => rider.id)]));
    const aspect = $("#roomStage").clientWidth / $("#roomStage").clientHeight || 1.3;
    let bestDistance = Infinity;
    target = null;
    for (const spot of itemSpots(season, placement.itemId, direction)) {
      if (!spotIsFree(spot, placement.itemId, occupancy)) continue;
      const distance = Math.hypot((spot.center.x - current.center.x) * aspect, spot.center.y - current.center.y);
      if (distance < bestDistance) {
        target = spot;
        bestDistance = distance;
      }
    }
    if (!target || bestDistance > current.width * aspect) {
      showToast("옆 칸이 막혀 있어 돌릴 수 없어요. 빈 곳으로 옮긴 뒤 돌려 주세요.");
      return;
    }
  }
  if (direction) placement.direction = direction;
  else delete placement.direction;
  Object.assign(placement, target.center);
  carryRiders(riders, current, target, season);
  const ready = directionImageReady(placement.itemId, direction);
  refreshAfterEdit(`${getItem(placement.itemId).name} · ${DIRECTION_LABELS[direction]}${ready ? "" : " (그림 준비 전)"}`);
}

// 좌우 반전: 그림만 거울처럼 뒤집음(방향·자리·앞뒤 순서는 그대로)
function flipItem(placement) {
  if (updateMonthIfNeeded()) return render();
  if (WALL_ITEMS.has(placement.itemId)) return;
  if (placement.flipped) delete placement.flipped;
  else placement.flipped = true;
  refreshAfterEdit();
}

// 맨 위로 / 맨 아래로: 앞뒤 순서만 바꿈(방향·자리는 그대로)
function layerItem(placement, toTop) {
  if (updateMonthIfNeeded()) return render();
  restack(state.placedItems, placement.id, toTop);
  for (const other of state.placedItems) if (!other.layer) delete other.layer;
  refreshAfterEdit(`${getItem(placement.itemId).name}을(를) ${toTop ? "맨 위로" : "맨 아래로"} 옮겼어요.`);
}

// 방 바로 아래 안내: 보관함에서 아이템을 고르면 화면이 방으로 올라가므로, 무엇을 골랐고 어디를 누르면 되는지 여기서도 알려 줌
function renderPlacementStatus() {
  $("#roomPlacementStatus").textContent = selectedItemId
    ? `${getItem(selectedItemId).name}을(를) 골랐어요. 방에서 놓을 곳을 눌러주세요.`
    : state.placementComplete
      ? "아이템 배치를 마쳤어요."
      : "아이템을 끌어 다른 칸으로 옮기세요. 아이템을 누르면 방 아래에 돌리기·좌우 반전·맨 위로·맨 아래로 버튼이 나와요.";
}

function renderRoom() {
  renderRoomItems($("#roomItems"), state.placedItems, seasonForMonth(state.currentMonth), false, state.placementComplete);
  renderGrid(selectedItemId);
  renderItemToolbar();
  const placementButton = $("#roomPlacementButton");
  placementButton.disabled = state.placedItems.length === 0;
  placementButton.textContent = state.placementComplete ? "배치 편집" : "배치 완료";
  renderPlacementStatus();
  $("#roomEmptyNote").classList.toggle("is-hidden", state.placedItems.length > 0);
}

function renderArchives() {
  const list = $("#archiveList");
  list.replaceChildren();
  const rooms = new Map();
  for (const room of [...state.archives, { ...state, month: state.currentMonth }]) {
    if (room.entries.length || room.placedItems.length) rooms.set(room.month, room);
  }
  for (const month of recordedMonths?.keys() ?? []) {
    if (!rooms.has(month)) rooms.set(month, { ...emptyMonth(month), month });
  }
  const archives = [...rooms.values()].sort((a, b) => b.month.localeCompare(a.month));
  $("#archiveCount").textContent = String(archives.length);
  $("#archiveEmpty").hidden = archives.length > 0 || historyLoading || historyFailed;
  const status = $("#archiveStatus");
  status.hidden = !historyLoading && !historyFailed;
  status.textContent = historyLoading ? "기록한 달을 불러오는 중이에요."
    : historyFailed ? "기록한 달을 불러오지 못했어요. 방 기록을 다시 열어 주세요." : "";

  archives.forEach((archive) => {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "archive-card";
    const season = seasonForMonth(archive.month);
    const thumb = document.createElement("span");
    thumb.className = "archive-thumb";
    thumb.setAttribute("aria-hidden", "true");
    const background = document.createElement("img");
    background.className = "archive-thumb-art";
    background.src = ROOM_ART[season];
    background.alt = "";
    background.loading = "lazy";
    background.draggable = false;
    const items = document.createElement("span");
    items.className = "room-items";
    renderRoomItems(items, archive.placedItems, season, true, true);
    thumb.append(background, items);

    const meta = document.createElement("span");
    meta.className = "archive-meta";
    const current = archive.month === state.currentMonth;
    const title = document.createElement("strong");
    title.textContent = `${formatMonth(archive.month)}의 방${current ? " · 이번 달" : ""}`;
    const summary = document.createElement("span");
    summary.textContent = archiveSummary(archive);
    meta.append(title, summary);

    const arrow = document.createElement("span");
    arrow.className = "archive-arrow";
    arrow.setAttribute("aria-hidden", "true");
    arrow.textContent = "›";
    card.append(thumb, meta, arrow);
    // 이번 달 방은 지금 꾸미는 방이므로 보기 전용 창 대신 꾸미기 화면으로 돌아갑니다.
    card.addEventListener("click", () => (current ? returnToRoom() : openArchive(archive)));
    list.append(card);
  });
}

// 방 기록 문구는 "저장한 기록 N개 · 방에 둔 아이템 N개"로 맞춥니다. 기록 수를 모르면(불러오기 실패, 단독 실행) 아이템 수만 씁니다.
function archiveSummary(archive) {
  const items = `방에 둔 아이템 ${archive.placedItems.length}개`;
  if (!recordedMonths) return items;
  return `저장한 기록 ${recordedMonths.get(archive.month) ?? 0}개 · ${items}`;
}

function openArchive(archive) {
  $("#archiveRoomTitle").textContent = `${formatMonth(archive.month)}의 방`;
  $("#archiveRoomSummary").textContent = archiveSummary(archive);
  const season = seasonForMonth(archive.month);
  setRoomTheme($("#archiveStage"), season);
  renderRoomItems($("#archiveRoomItems"), archive.placedItems, season, true, archive.placementComplete === true);
  $("#archiveRoomEmptyNote").classList.toggle("is-hidden", archive.placedItems.length > 0);
  $("#archiveRoomDialog").showModal();
}

function returnToRoom() {
  $("#archivesDialog").close();
  const stage = $("#roomStage");
  stage.scrollIntoView({ block: "nearest" });
  stage.focus({ preventScroll: true });
}

function loadRoomHistory() {
  if (!embedded || !serverRoomReady || historyLoading || recordedMonths) return;
  historyLoading = true;
  historyFailed = false;
  window.parent.postMessage({ type: "moodwave:minihome-history-request" }, window.location.origin);
}

function render() {
  updateMonthIfNeeded();
  renderStats();
  renderInventory();
  renderRoom();
  renderArchives();
}

function returnItemToInventory(placementId) {
  if (updateMonthIfNeeded()) return render();
  const placementIndex = state.placedItems.findIndex((item) => item.id === placementId);
  if (placementIndex < 0) return;
  const [placement] = state.placedItems.splice(placementIndex, 1);
  state.inventory[placement.itemId] = getInventoryCount(placement.itemId) + 1;
  saveState();
  render();
  showToast(`${getItem(placement.itemId).name}을(를) 보관함에 돌려놓았어요.`);
}

function startDragging(event, element, placement) {
  if (event.button !== 0 || event.target.closest("button")) return;
  event.preventDefault();
  // 누른 아이템을 고른 아이템으로(아래 도구줄과 보관 버튼이 이 아이템을 다룸)
  element.focus({ preventScroll: true });
  setActivePlacement(placement.id);
  element.setPointerCapture(event.pointerId);
  const season = seasonForMonth(state.currentMonth);
  const riders = ridersOf(placement, season);
  const except = new Set([placement.id, ...riders.map((rider) => rider.id)]);
  activeDrag = {
    element,
    placement,
    riders,
    except,
    pointerId: event.pointerId,
    from: placementSpot(placement, season),
    spot: null,
    free: true,
    occupancy: roomOccupancy(season, except),
  };
}

function pointerInStage(event) {
  const stage = $("#roomStage").getBoundingClientRect();
  return {
    x: ((event.clientX - stage.left) / stage.width) * 100,
    y: ((event.clientY - stage.top) / stage.height) * 100,
    aspect: stage.width / stage.height,
  };
}

function moveDragging(event) {
  if (!activeDrag || event.pointerId !== activeDrag.pointerId) return;
  const { x, y, aspect } = pointerInStage(event);
  const { element, placement, occupancy } = activeDrag;
  const spot = snapToSpot(seasonForMonth(state.currentMonth), placement.itemId, x, y, aspect, placementDirection(placement));
  if (!spot || spot.id === activeDrag.spot?.id) return;
  activeDrag.spot = spot;
  activeDrag.free = spotIsFree(spot, placement.itemId, occupancy);
  // 끄는 동안만 다른 아이템 위로 올려 보여 줌(놓으면 원래 앞뒤 순서로 돌아감)
  element.classList.add("is-dragging");
  showItemAt(element, spot, occupancy.tables);
  element.classList.toggle("is-blocked", !activeDrag.free);
  renderGrid(placement.itemId, spot, activeDrag.except);
  renderActiveFootprint();
}

function stopDragging(event) {
  if (!activeDrag || event.pointerId !== activeDrag.pointerId) return;
  if (updateMonthIfNeeded()) return render();
  const { element, placement, spot, free, from, riders } = activeDrag;
  activeDrag = null;
  element.classList.remove("is-blocked", "is-dragging");
  renderGrid(null);
  if (!spot || spot.id === from?.id) {
    if (spot) renderRoom();
    return;
  }
  if (!free) {
    renderRoom();
    showToast("그 칸에는 이미 다른 아이템이 있어요. 빈 칸으로 옮겨 주세요.");
    return;
  }
  Object.assign(placement, spot.center);
  carryRiders(riders, from, spot, seasonForMonth(state.currentMonth));
  saveState();
  renderRoom();
}

function placeSelectedItem(event) {
  if (event.target.closest("button")) return;
  // 보관함에서 고른 아이템이 없으면, 방의 빈 곳을 눌렀을 때 고른 아이템을 풀어 줌
  if (!selectedItemId) {
    if (!event.target.closest(".placed-item")) setActivePlacement(null);
    return;
  }
  const { x, y, aspect } = pointerInStage(event);
  placeItemAt(x, y, aspect);
}

// 아이템을 고른 채로 방 위를 움직이면 놓일 칸을 미리 보여 줌
function previewSelectedItem(event) {
  if (!selectedItemId || state.placementComplete || activeDrag) return;
  const { x, y, aspect } = pointerInStage(event);
  renderGrid(selectedItemId, snapToSpot(seasonForMonth(state.currentMonth), selectedItemId, x, y, aspect));
}

// 키보드: 방에 초점을 두고 Enter나 스페이스를 누르면 고른 아이템을 방 가운데에서 가장 가까운 빈 칸에 놓습니다.
function placeWithKeyboard(event) {
  if (event.target !== event.currentTarget || !selectedItemId) return;
  if (event.key !== "Enter" && event.key !== " ") return;
  event.preventDefault();
  const season = seasonForMonth(state.currentMonth);
  const occupancy = roomOccupancy(season);
  const free = itemSpots(season, selectedItemId)
    .filter((spot) => spotIsFree(spot, selectedItemId, occupancy))
    .sort((a, b) => Math.hypot(a.center.x - 50, a.center.y - 65) - Math.hypot(b.center.x - 50, b.center.y - 65));
  if (!free.length) {
    showToast("빈 칸이 없어요. 다른 아이템을 보관함에 돌려놓아 주세요.");
    return;
  }
  placeItemAt(free[0].center.x, free[0].center.y);
}

const KEY_STEPS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
let keyboardSaveTimer;

// 키보드: 놓인 아이템에 초점을 두고 화살표로 그 방향의 가장 가까운 빈 칸으로 옮기고, R(Shift+R은 반대)로 돌립니다.
function moveWithKeyboard(event, element, placement) {
  if (event.target !== element) return;
  if (event.key === "r" || event.key === "R") {
    event.preventDefault();
    rotateItem(placement, event.shiftKey ? -1 : 1);
    focusPlacement(placement.id);
    return;
  }
  const step = KEY_STEPS[event.key];
  if (!step) return;
  event.preventDefault();
  const season = seasonForMonth(state.currentMonth);
  const aspect = roomAspect(element);
  const current = placementSpot(placement, season);
  const riders = ridersOf(placement, season);
  const occupancy = roomOccupancy(season, new Set([placement.id, ...riders.map((rider) => rider.id)]));
  let best = null;
  let bestScore = Infinity;
  for (const spot of itemSpots(season, placement.itemId, placementDirection(placement))) {
    if (spot.id === current.id || !spotIsFree(spot, placement.itemId, occupancy)) continue;
    const dx = (spot.center.x - current.center.x) * aspect;
    const dy = spot.center.y - current.center.y;
    const along = dx * step[0] + dy * step[1];
    const across = Math.abs(dx * step[1] - dy * step[0]);
    if (along <= 0.5 || across > along * 1.2) continue;
    const score = along + across * 2;
    if (score < bestScore) {
      best = spot;
      bestScore = score;
    }
  }
  if (!best) return;
  Object.assign(placement, best.center);
  carryRiders(riders, current, best, season);
  renderRoom();
  focusPlacement(placement.id);
  window.clearTimeout(keyboardSaveTimer);
  keyboardSaveTimer = window.setTimeout(saveState, 400);
}

function focusPlacement(placementId) {
  document.querySelector(`#roomItems [data-placement-id="${placementId}"]`)?.focus({ preventScroll: true });
}

function placeItemAt(x, y, aspect) {
  if (updateMonthIfNeeded()) return render();
  if (!selectedItemId) return;
  if (getInventoryCount(selectedItemId) < 1) {
    selectedItemId = null;
    render();
    return;
  }

  const item = getItem(selectedItemId);
  const season = seasonForMonth(state.currentMonth);
  const spot = snapToSpot(season, selectedItemId, x, y, aspect);
  if (!spot || !spotIsFree(spot, selectedItemId, roomOccupancy(season))) {
    showToast("그 칸에는 이미 다른 아이템이 있어요. 빈 칸을 눌러 주세요.");
    return;
  }
  state.inventory[selectedItemId] -= 1;
  state.placementComplete = false;
  const placementId = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  state.placedItems.push({ id: placementId, itemId: selectedItemId, ...spot.center });
  selectedItemId = null;
  activePlacementId = placementId;
  saveState();
  render();
  // 방금 놓은 아이템을 고른 상태로: 도구줄과 보관 버튼이 바로 보임
  focusPlacement(placementId);
  showToast(`${item.name}을(를) 방에 놓았어요. 끌어서 다른 칸으로 옮길 수 있어요.`);
}

function syncMonthOnReturn() {
  if (updateMonthIfNeeded()) render();
}

function scheduleKstMidnight() {
  const delay = DAY_MS - ((Date.now() + KST_OFFSET_MS) % DAY_MS);
  window.setTimeout(() => {
    if (updateMonthIfNeeded()) render();
    else renderStats();
    scheduleKstMidnight();
  }, delay);
}

$("#roomStage").addEventListener("click", placeSelectedItem);
$("#roomStage").addEventListener("pointermove", previewSelectedItem);
$("#roomStage").addEventListener("pointerleave", () => {
  if (!activeDrag) renderGrid(selectedItemId);
});
enableInventoryDrag($("#inventoryList"));
$("#inventoryToggle").addEventListener("click", (event) => {
  const inventory = $("#inventoryCard");
  const opening = inventory.hidden;
  inventory.hidden = !opening;
  event.currentTarget.setAttribute("aria-expanded", String(opening));
  if (opening) inventory.scrollIntoView({ block: "nearest" });
});
$("#roomStage").addEventListener("keydown", placeWithKeyboard);
// 고른 아이템 도구줄: 각 버튼은 방향·좌우·앞뒤 순서 중 하나만 바꿈
const withActive = (action) => () => {
  const placement = activePlacement();
  if (placement) action(placement);
};
$("#rotateLeftButton").addEventListener("click", withActive((placement) => rotateItem(placement, -1)));
$("#rotateRightButton").addEventListener("click", withActive((placement) => rotateItem(placement, 1)));
$("#flipButton").addEventListener("click", withActive(flipItem));
$("#layerUpButton").addEventListener("click", withActive((placement) => layerItem(placement, true)));
$("#layerDownButton").addEventListener("click", withActive((placement) => layerItem(placement, false)));
$("#roomPlacementButton").addEventListener("click", () => {
  if (updateMonthIfNeeded() || state.placedItems.length === 0) {
    render();
    return;
  }
  state.placementComplete = !state.placementComplete;
  selectedItemId = null;
  saveState();
  render();
});
$("#archivesButton").addEventListener("click", () => {
  if (updateMonthIfNeeded()) render();
  loadRoomHistory();
  renderArchives();
  $("#archivesDialog").showModal();
});
document.querySelectorAll("[data-close]").forEach((button) => {
  button.addEventListener("click", () => $(`#${button.dataset.close}`).close());
});
document.querySelectorAll("dialog").forEach((dialog) => {
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) syncMonthOnReturn();
});
window.addEventListener("focus", syncMonthOnReturn);
// 방 비율이 바뀌면(화면 회전·창 크기) 아이템 높이가 달라지므로 칸에 다시 맞춰 그림
let resizeTimer;
window.addEventListener("resize", () => {
  window.clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(() => {
    if (!activeDrag) renderRoom();
  }, 150);
});
window.addEventListener("pageshow", syncMonthOnReturn);

render();
scheduleKstMidnight();

if (embedded) {
  $("#recordLink").hidden = false;
  $("#storageNote").textContent = "방 꾸밈은 내 계정에 저장돼요. 다른 기기에서도 그대로 보여요.";
  // 예전 버전이 이 브라우저에 남긴 계정별 방 배치 사본을 지웁니다(이제 서버에 저장).
  try {
    Object.keys(localStorage).filter((key) => key.startsWith(`${STORAGE_KEY}:account:`))
      .forEach((key) => localStorage.removeItem(key));
  } catch {
    // 저장소를 쓸 수 없는 브라우저에서도 미니홈피는 열립니다.
  }
  window.addEventListener("message", (event) => {
    if (event.source !== window.parent || event.origin !== window.location.origin) return;
    if (event.data?.type === "moodwave:minihome-history") {
      historyLoading = false;
      historyFailed = !Array.isArray(event.data.months);
      if (!historyFailed) recordedMonths = new Map(event.data.months);
      renderStats();
      renderArchives();
      return;
    }
    if (event.data?.type === "moodwave:minihome-save-result") {
      if (!event.data.ok) showToast("방 배치를 저장하지 못했어요. 잠시 뒤 다시 옮겨 주세요.");
      return;
    }
    if (event.data?.type !== "moodwave:minihome-rewards") return;

    const { today, rewards, rooms: savedRooms = [] } = event.data.payload;
    state = emptyMonth(today.slice(0, 7));
    const rooms = new Map([[state.currentMonth, state]]);
    const roomFor = (month) => {
      let room = rooms.get(month);
      if (!room) {
        room = { ...emptyMonth(month), month };
        rooms.set(month, room);
        state.archives.push(room);
      }
      return room;
    };
    for (const reward of rewards) {
      if (!getItem(reward.itemId)) continue;
      const room = roomFor(reward.date.slice(0, 7));
      room.entries.push({ date: reward.date });
      room.inventory[reward.itemId] = 1;
    }
    for (const saved of savedRooms) {
      const room = roomFor(saved.month);
      room.placedItems = saved.placements.map(({ itemId, x, y, flipped, direction, layer }) => ({
        id: itemId, itemId, x, y,
        ...(flipped ? { flipped: true } : {}),
        ...(direction ? { direction } : {}),
        ...(layer ? { layer } : {}),
      }));
      room.placementComplete = saved.placementComplete === true;
    }
    for (const room of rooms.values()) {
      room.placedItems = room.placedItems.filter((item) => {
        if (!room.inventory[item.itemId]) return false;
        room.inventory[item.itemId] -= 1;
        return true;
      });
      settleRoom(room, room.month ?? room.currentMonth);
    }
    selectedItemId = null;
    serverRoomReady = true;
    loadRoomHistory();
    render();
  });
}
