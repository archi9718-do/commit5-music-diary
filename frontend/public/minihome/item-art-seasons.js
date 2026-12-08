// 계절 색 그림 등록(frontend/scripts/minihome-recolor.py가 만듦). 봄 그림에서 크림·분홍·민트를 계절 색으로 바꾼 그림을
// {아이템}-{summer,autumn,winter}.png로 두고, 여기 적은 아이템은 방 계절에 맞는 그림을 씀(봄은 원본 {아이템}.png).
// item-art-*.js 다음에 불러옴.
// 꽃·식물·음식·풍경 그림과 계절 전용 아이템은 봄 그림(또는 제 계절 그림) 하나만 씀. 이 파일을 빼면 네 계절 모두 봄 색.
(() => {
  const { ITEM_ART } = globalThis.MoodRoomSurface;
  const ids = [
    "armchair", "bed", "bookshelf", "desk", "floor-lamp", "record-shelf", "round-rug", "sofa",
    "accordion", "bath-scale", "bedside-table", "board-game-stack", "bread-toaster", "camera", "candle", "cassette-player",
    "cassette-tape", "cat-tower", "check-rug", "clawfoot-tub", "clock", "cloud-wall-shelf", "computer-keyboard", "cushion",
    "desktop", "digital-clock", "dresser", "drums", "electric-guitar", "electric-kettle", "espresso-machine", "film-projector",
    "folding-screen", "gingham-ottoman", "glass-display-case", "guitar", "handheld", "hanging-egg-chair", "headphone-stand", "headphones",
    "heart-desk-fan", "heart-jewelry-box", "heart-pillow", "jukebox", "keyboard", "kitchen-hutch", "lamp", "lantern",
    "laptop", "laundry-basket", "macrame-wall-hanging", "microphone", "mini-arcade", "mini-fridge", "model-train", "moon-nightlight",
    "moon-phase-mobile", "mouse", "mushroom-lamp", "painted-dollhouse", "paper-globe-lamp", "pastel-book-stack", "pendant", "pet-bed",
    "plaid-blanket", "pressed-flower-frame", "radio", "reading-bench", "record-crate", "record", "ribbon-mirror", "rocking-chair",
    "rotary-phone", "sewing-machine", "shell-lamp", "sideboard", "sleepy-rabbit", "slipper-pair", "snowglobe", "soap-pump",
    "stand-mixer", "star-nightlight", "stationery-organizer", "string-lights", "teacup-saucer", "teddy-bear", "telescope", "television",
    "towel-rack", "toy-blocks", "trolley", "upright-piano", "upright-vacuum", "vanity-sink", "vanity-table", "vinyl",
    "wardrobe", "washing-machine", "yarn-basket",
  ];
  for (const id of ids) {
    if (ITEM_ART[id]?.src) ITEM_ART[id].seasonal = true;
  }
})();
