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

const ROOM_ART = {
  spring: "assets/room-spring.png",
  summer: "assets/room-summer.png",
  autumn: "assets/room-autumn.png",
  winter: "assets/room-winter.png",
};

const {
  FLAT_WALL_ITEMS, FLOOR_COVERINGS, roomSurface, fitToSurface, itemScale, spriteSeason, itemLayer,
} = globalThis.MoodRoomSurface;
const DIRECTIONAL_FURNITURE = new Set([
  "bed", "sofa", "desk", "armchair", "writing-desk", "step-stool", "rocking-chair", "gingham-ottoman", "beach-chair",
]);
const spriteContacts = new Map();
const ITEM_SIZE_MIN = 50;
const ITEM_SIZE_MAX = 150;
const ITEM_SIZE_STEP = 10;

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
      return next;
    }

    return {
      ...emptyMonth(currentMonth),
      entries: Array.isArray(parsed.entries) ? parsed.entries : [],
      inventory: parsed.inventory && typeof parsed.inventory === "object" ? parsed.inventory : {},
      placedItems: Array.isArray(parsed.placedItems) ? parsed.placedItems : [],
      placementComplete: parsed.placementComplete === true,
      archives,
    };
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
        placements: state.placedItems.map(({ itemId, x, y, rotation = 0, size = 100 }) => ({ itemId, x, y, rotation, size })),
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

function itemSpritePath(itemId, season) {
  return `assets/items/${itemId}-${spriteSeason(itemId, SEASONS[season] ? season : "spring")}.png`;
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
      if (selectedItemId && event.detail > 0) {
        $("#roomEditor").scrollIntoView({ block: "start" });
      }
    });
    list.append(button);
  });

  $("#roomHint").textContent = selectedItemId
    ? `${getItem(selectedItemId).name}을(를) 놓고 싶은 곳을 눌러주세요. 키보드는 방에서 Enter를 누르면 가운데에 놓여요.`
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

function setRoomItemPosition(element, x, y) {
  const { season, itemId } = element.dataset;
  element.style.left = `${x}%`;
  element.style.top = `${y}%`;
  element.style.setProperty("--item-anchor-x", `${x}cqw`);
  element.style.setProperty("--item-anchor-y", `${y}cqh`);

  const { surface, cornerX, slope, leftSlope, rightSlope, floorY, distanceFromCorner } = roomSurface(season, x, y);
  const aspectRatio = Number(element.dataset.roomAspectRatio);
  const flatOnFloor = FLAT_WALL_ITEMS.has(itemId) || FLOOR_COVERINGS.has(itemId);
  const standing = surface === "floor" && !flatOnFloor;
  const floorDepth = clamp((y - floorY) / (100 - floorY), 0, 1);
  element.dataset.surface = surface;
  element.toggleAttribute("data-standing", standing);
  const lightOffset = clamp((x - cornerX) / 24, -1, 1);
  element.style.setProperty("--light-offset", String(lightOffset));
  element.style.setProperty("--surface-scale", String(surface === "floor"
    ? 0.87 + 0.24 * floorDepth : 0.9 + 0.12 * distanceFromCorner));

  // Every item on a wall follows its seam; flat floor items follow both seams.
  const diagonal = Math.SQRT1_2;
  const wallWidthScale = 0.87;
  const projection = surface !== "floor"
    ? [wallWidthScale, wallWidthScale * slope / aspectRatio, 0, 1]
    : standing ? [1, 0, 0, 1]
      : [diagonal, diagonal * rightSlope / aspectRatio, -diagonal, -diagonal * leftSlope / aspectRatio];
  element.style.setProperty("--item-plane", `matrix(${projection.join(", ")}, 0, 0)`);

  element.style.setProperty("--item-layer", String(itemLayer(surface, flatOnFloor, y)));
  updateItemOrientation(element, getItem(itemId), Number(element.dataset.rotation));
  return { x, y };
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function updateItemOrientation(element, item, angle) {
  element.dataset.rotation = String(angle);
  element.style.setProperty("--item-rotation", `${angle}deg`);

  const standing = element.hasAttribute("data-standing");
  const directional = DIRECTIONAL_FURNITURE.has(item.id);
  const turn = (angle + (standing && directional ? 16 * Number(element.style.getPropertyValue("--light-offset")) : 0)) * Math.PI / 180;
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  // An item may declare side/back artwork with the same seasonal variants as its front.
  const view = Math.abs(cos) < Math.SQRT1_2 ? "side" : cos < 0 ? "back" : "front";
  const viewId = standing ? item.views?.[view] : undefined;
  // Keep a visible side at quarter turns when only the front sprite is available.
  const width = 0.36 + 0.64 * Math.abs(cos);
  const facing = viewId ? (view === "side" && sin < 0 ? -1 : 1) : (cos < 0 ? -1 : 1);
  element.style.setProperty("--standing-width", String(viewId ? facing : width * facing));
  element.style.setProperty("--standing-lean", `${viewId ? 0 : sin * 15}deg`);
  element.style.setProperty("--standing-side-offset", `${sin * 12}%`);
  element.style.setProperty("--standing-light", String(viewId ? 1 : 0.91 + 0.09 * cos));
  const source = itemSpritePath(viewId ?? item.id, element.dataset.season);
  for (const image of element.querySelectorAll(".room-item-sprite")) {
    if (image.getAttribute("src") !== source) image.src = source;
  }
}

function setSpriteContact(element, sprite) {
  if (!sprite.naturalWidth) return;
  let contact = spriteContacts.get(sprite.src);
  if (contact === undefined) {
    const canvas = document.createElement("canvas");
    canvas.width = sprite.naturalWidth;
    canvas.height = sprite.naturalHeight;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.drawImage(sprite, 0, 0);
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    let lastRow = canvas.height - 1;
    for (; lastRow > 0; lastRow -= 1) {
      const start = lastRow * canvas.width * 4;
      if (data.subarray(start, start + canvas.width * 4).some((value, i) => i % 4 === 3 && value >= 128)) break;
    }
    contact = (lastRow + 1) / canvas.height;
    spriteContacts.set(sprite.src, contact);
  }
  element.style.setProperty("--sprite-contact", String(contact));
}

function createRotateButton(element, controls, placement, item) {
  const itemName = item.name;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "rotate-item";
  button.setAttribute("aria-label", `${itemName} 회전. 둘레를 드래그하거나 화살표 키로 각도를 조절하세요.`);
  const symbol = document.createElement("span");
  symbol.className = "rotate-item-symbol";
  symbol.setAttribute("aria-hidden", "true");
  symbol.textContent = "↻";
  button.append(symbol);
  let drag = null;
  let suppressClick = false;

  function showAngle(angle) {
    updateItemOrientation(element, item, angle);
    button.title = `둘레를 끌어서 회전 · ${angle}°`;
  }

  function commitAngle(angle) {
    if (updateMonthIfNeeded()) return render();
    showAngle(angle);
    if (angle === (placement.rotation ?? 0)) return;
    placement.rotation = angle;
    showToast(`${itemName} · ${angle}°`);
    saveState();
  }

  function normalizeAngle(angle) {
    return ((Math.round(angle) % 360) + 360) % 360;
  }

  function updateAngle(event) {
    if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 5) return;
    drag.moved = true;
    const dx = event.clientX - drag.centerX;
    const dy = event.clientY - drag.centerY;
    if (Math.hypot(dx, dy) < 8) {
      drag.lastAngle = null;
      return;
    }
    const point = drag.inversePlane.transformPoint({ x: dx, y: dy });
    const angle = Math.atan2(point.y, point.x) * 180 / Math.PI;
    if (drag.lastAngle !== null) {
      drag.rotation += (angle - drag.lastAngle + 540) % 360 - 180;
    }
    drag.lastAngle = angle;
    showAngle(normalizeAngle(drag.rotation));
  }

  button.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || drag) return;
    event.stopPropagation();
    suppressClick = false;
    const standing = element.hasAttribute("data-standing");
    const rect = (standing ? controls : element).getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const inversePlane = new DOMMatrix(element.style.getPropertyValue("--item-plane")).inverse();
    const start = inversePlane.transformPoint({ x: event.clientX - centerX, y: event.clientY - centerY });
    drag = {
      pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, centerX, centerY,
      inversePlane, lastAngle: Math.atan2(start.y, start.x) * 180 / Math.PI,
      rotation: placement.rotation ?? 0, moved: false,
    };
    button.setPointerCapture(event.pointerId);
    element.classList.add("is-rotating");
  });
  button.addEventListener("pointermove", (event) => {
    if (drag?.pointerId === event.pointerId) updateAngle(event);
  });
  button.addEventListener("pointerup", (event) => {
    if (drag?.pointerId !== event.pointerId) return;
    updateAngle(event);
    const { moved, rotation } = drag;
    drag = null;
    element.classList.remove("is-rotating");
    suppressClick = moved;
    if (moved) commitAngle(normalizeAngle(rotation));
  });
  for (const type of ["pointercancel", "lostpointercapture"]) {
    button.addEventListener(type, (event) => {
      if (drag?.pointerId !== event.pointerId) return;
      suppressClick = drag.moved;
      drag = null;
      element.classList.remove("is-rotating");
      showAngle(placement.rotation ?? 0);
    });
  }
  button.addEventListener("click", (event) => {
    event.stopPropagation();
    if (suppressClick && event.detail > 0) {
      suppressClick = false;
      return;
    }
    commitAngle(normalizeAngle((placement.rotation ?? 0) + 45));
  });
  button.addEventListener("keydown", (event) => {
    if (drag) return;
    const steps = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5 };
    if (!Object.hasOwn(steps, event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    commitAngle(normalizeAngle((placement.rotation ?? 0) + steps[event.key]));
  });

  button.title = `둘레를 끌어서 회전 · ${placement.rotation ?? 0}°`;
  return button;
}

function createSizeHandle(element, placement, itemName) {
  const handle = document.createElement("span");
  handle.className = "item-resize-handle";
  handle.tabIndex = 0;
  handle.setAttribute("role", "slider");
  handle.setAttribute("aria-label", `${itemName} 크기`);
  handle.setAttribute("aria-valuemin", String(ITEM_SIZE_MIN));
  handle.setAttribute("aria-valuemax", String(ITEM_SIZE_MAX));
  let drag = null;

  function showSize(size) {
    element.style.setProperty("--item-size", String(size / 100));
    handle.setAttribute("aria-valuenow", String(size));
    handle.setAttribute("aria-valuetext", `${size}%`);
    handle.title = `대각선으로 끌어서 크기 조절 · ${size}%`;
  }

  function commitSize(size) {
    if (updateMonthIfNeeded()) return render();
    showSize(size);
    if (size === (placement.size ?? 100)) return;
    placement.size = size;
    showToast(`${itemName} · 크기 ${size}%`);
    saveState();
  }

  function sizeAtPointer(event) {
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    return clamp(Math.round(drag.size * (1 + 2 * (dx + dy) / drag.span)), ITEM_SIZE_MIN, ITEM_SIZE_MAX);
  }

  handle.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || drag) return;
    event.stopPropagation();
    event.preventDefault();
    const rect = element.getBoundingClientRect();
    drag = {
      pointerId: event.pointerId, x: event.clientX, y: event.clientY,
      span: rect.width + rect.height, size: placement.size ?? 100,
    };
    handle.setPointerCapture(event.pointerId);
    element.classList.add("is-resizing");
  });
  handle.addEventListener("pointermove", (event) => {
    if (drag?.pointerId === event.pointerId) showSize(sizeAtPointer(event));
  });
  handle.addEventListener("pointerup", (event) => {
    if (drag?.pointerId !== event.pointerId) return;
    const size = sizeAtPointer(event);
    drag = null;
    element.classList.remove("is-resizing");
    commitSize(size);
  });
  for (const type of ["pointercancel", "lostpointercapture"]) {
    handle.addEventListener(type, (event) => {
      if (drag?.pointerId !== event.pointerId) return;
      drag = null;
      element.classList.remove("is-resizing");
      showSize(placement.size ?? 100);
    });
  }
  handle.addEventListener("click", (event) => event.stopPropagation());
  handle.addEventListener("keydown", (event) => {
    if (drag) return;
    const size = placement.size ?? 100;
    const values = {
      ArrowUp: size + ITEM_SIZE_STEP, ArrowRight: size + ITEM_SIZE_STEP,
      ArrowDown: size - ITEM_SIZE_STEP, ArrowLeft: size - ITEM_SIZE_STEP,
      Home: ITEM_SIZE_MIN, End: ITEM_SIZE_MAX,
    };
    if (!Object.hasOwn(values, event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    commitSize(clamp(values[event.key], ITEM_SIZE_MIN, ITEM_SIZE_MAX));
  });

  showSize(placement.size ?? 100);
  return handle;
}

function renderRoomItems(container, placements, season, readOnly, placementComplete) {
  container.classList.toggle("is-placement-complete", placementComplete);
  container.replaceChildren();
  placements.forEach((placement) => {
    const item = getItem(placement.itemId);
    if (!item) return;

    const element = document.createElement("span");
    element.className = "placed-item";
    element.dataset.placementId = placement.id;
    element.dataset.itemId = item.id;
    element.dataset.season = season;
    element.dataset.roomAspectRatio = readOnly ? "1.65" : "1.28";
    element.dataset.rotation = String(placement.rotation ?? 0);
    if (FLAT_WALL_ITEMS.has(item.id)) element.dataset.flatArtwork = "true";
    const editable = !readOnly && !placementComplete;
    element.title = editable ? `${item.name} · 끌어서 옮기기` : item.name;
    element.setAttribute("role", editable ? "group" : "img");
    element.setAttribute("aria-label", editable ? `${item.name}. 화살표 키로 옮길 수 있어요.` : item.name);
    const sprite = document.createElement("img");
    sprite.className = "item-sprite room-item-sprite";
    sprite.alt = "";
    sprite.loading = readOnly ? "lazy" : "eager";
    sprite.draggable = false;
    const depth = sprite.cloneNode(false);
    depth.classList.add("room-item-depth");
    depth.setAttribute("aria-hidden", "true");
    const art = document.createElement("span");
    art.className = "room-item-art";
    art.append(depth, sprite);
    sprite.addEventListener("load", () => setSpriteContact(element, sprite));
    element.append(art);
    element.style.setProperty("--item-size", String((placement.size ?? 100) / 100));
    element.style.setProperty("--item-scale", String(itemScale(item.id)));
    setRoomItemPosition(element, placement.x, placement.y);

    if (editable) {
      const controls = document.createElement("span");
      controls.className = "room-item-controls";
      controls.append(createRotateButton(element, controls, placement, item), createSizeHandle(element, placement, item.name));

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
      element.addEventListener("keydown", (event) => moveWithKeyboard(event, element, placement));
      element.addEventListener("pointerdown", (event) => startDragging(event, element, placement));
      element.addEventListener("pointermove", moveDragging);
      element.addEventListener("pointerup", stopDragging);
      element.addEventListener("pointercancel", stopDragging);
      element.addEventListener("lostpointercapture", stopDragging);
    }
    container.append(element);
  });
}

// 방 바로 아래 안내: 보관함에서 아이템을 고르면 화면이 방으로 올라가므로, 무엇을 골랐고 어디를 누르면 되는지 여기서도 알려 줌
function renderPlacementStatus() {
  $("#roomPlacementStatus").textContent = selectedItemId
    ? `${getItem(selectedItemId).name}을(를) 골랐어요. 방에서 놓을 곳을 눌러주세요.`
    : state.placementComplete
      ? "아이템 배치를 마쳤어요."
      : "벽에 놓으면 방향이 바뀌어요. 아이템을 누르면 회전·크기·보관 버튼이 보여요.";
}

function renderRoom() {
  renderRoomItems($("#roomItems"), state.placedItems, seasonForMonth(state.currentMonth), false, state.placementComplete);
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
  if (event.button !== 0 || activeDrag || event.target.closest("button, .item-resize-handle")) return;
  event.preventDefault();
  // 누른 아이템에만 회전·크기·보관 버튼이 보이도록 초점을 줌
  element.focus({ preventScroll: true });
  element.setPointerCapture(event.pointerId);
  activeDrag = {
    element,
    placement,
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
  };
}

function moveDragging(event) {
  if (!activeDrag || event.pointerId !== activeDrag.pointerId) return;
  const dx = event.clientX - activeDrag.startX;
  const dy = event.clientY - activeDrag.startY;
  if (!activeDrag.position && Math.hypot(dx, dy) < 4) return;
  const stage = $("#roomStage").getBoundingClientRect();
  const x = clamp(activeDrag.placement.x + (dx / stage.width) * 100, 4, 96);
  const y = clamp(activeDrag.placement.y + (dy / stage.height) * 100, 8, 92);
  activeDrag.position = setRoomItemPosition(activeDrag.element, x, y);
}

function stopDragging(event) {
  if (!activeDrag || event.pointerId !== activeDrag.pointerId) return;
  const { element, placement, position } = activeDrag;
  activeDrag = null;
  if (updateMonthIfNeeded()) return render();
  if (!position) return;
  if (event.type !== "pointerup") return setRoomItemPosition(element, placement.x, placement.y);
  Object.assign(placement, position);
  saveState();
}

function placeSelectedItem(event) {
  if (event.target.closest("button, .item-resize-handle")) return;
  const stage = $("#roomStage").getBoundingClientRect();
  placeItemAt(
    clamp(((event.clientX - stage.left) / stage.width) * 100, 4, 96),
    clamp(((event.clientY - stage.top) / stage.height) * 100, 8, 92),
  );
}

// 키보드: 방에 초점을 두고 Enter나 스페이스를 누르면 고른 아이템을 방 가운데에 놓습니다.
function placeWithKeyboard(event) {
  if (event.target !== event.currentTarget || !selectedItemId) return;
  if (event.key !== "Enter" && event.key !== " ") return;
  event.preventDefault();
  const { x, y } = fitToSurface(seasonForMonth(state.currentMonth), selectedItemId, 50, 65);
  placeItemAt(x, y);
}

const KEY_STEPS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
let keyboardSaveTimer;

// 키보드: 놓인 아이템에 초점을 두고 화살표로 옮깁니다(Shift를 누르면 크게). 다 옮긴 뒤 한 번 저장합니다.
function moveWithKeyboard(event, element, placement) {
  const step = KEY_STEPS[event.key];
  if (!step || event.target !== element) return;
  event.preventDefault();
  const size = event.shiftKey ? 8 : 2;
  Object.assign(placement, setRoomItemPosition(
    element, clamp(placement.x + step[0] * size, 4, 96), clamp(placement.y + step[1] * size, 8, 92),
  ));
  window.clearTimeout(keyboardSaveTimer);
  keyboardSaveTimer = window.setTimeout(saveState, 400);
}

function placeItemAt(x, y) {
  if (updateMonthIfNeeded()) return render();
  if (!selectedItemId) return;
  if (getInventoryCount(selectedItemId) < 1) {
    selectedItemId = null;
    render();
    return;
  }

  const item = getItem(selectedItemId);
  state.inventory[selectedItemId] -= 1;
  state.placementComplete = false;
  const placementId = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const placement = { id: placementId, itemId: selectedItemId, x, y };
  state.placedItems.push(placement);
  selectedItemId = null;
  render();
  const element = document.querySelector(`#roomItems [data-placement-id="${placementId}"]`);
  saveState();
  element?.focus({ preventScroll: true });
  showToast(`${item.name}을(를) 방에 놓았어요. 끌어서 위치를 바꿀 수 있어요.`);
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
enableInventoryDrag($("#inventoryList"));
$("#inventoryToggle").addEventListener("click", (event) => {
  const inventory = $("#inventoryCard");
  const opening = inventory.hidden;
  inventory.hidden = !opening;
  event.currentTarget.setAttribute("aria-expanded", String(opening));
  if (opening) inventory.scrollIntoView({ block: "nearest" });
});
$("#roomStage").addEventListener("keydown", placeWithKeyboard);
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
      room.placedItems = saved.placements.map(({ itemId, x, y, rotation = 0, size = 100 }) => ({ id: itemId, itemId, x, y, rotation, size }));
      room.placementComplete = saved.placementComplete === true;
    }
    for (const room of rooms.values()) {
      room.placedItems = room.placedItems.filter((item) => {
        if (!room.inventory[item.itemId]) return false;
        room.inventory[item.itemId] -= 1;
        return true;
      });
    }
    selectedItemId = null;
    serverRoomReady = true;
    loadRoomHistory();
    render();
  });
}
