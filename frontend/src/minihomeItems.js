// 계절이 정해진 미니홈피 아이템은 방 계절과 상관없이 제 계절 그림을 씁니다.
// 미니홈피(public/minihome/room-surface.js의 ITEM_SEASONS)와 같은 값이어야 하며, 시험이 둘을 비교합니다.
export const ITEM_SEASONS = {
  "cherry-tree": "spring", pinwheel: "spring", "umbrella-stand": "spring", "picnic-basket": "spring",
  "surf-set": "summer", "beach-chair": "summer", "lemonade-cart": "summer",
  "maple-leaves": "autumn", pumpkin: "autumn", "maple-vase": "autumn",
  snowman: "winter", "holiday-tree": "winter", "snow-lantern": "winter", "gift-stack": "winter", "ski-set": "winter",
};

export function itemSpriteSeason(itemId, season) {
  return ITEM_SEASONS[itemId] ?? season;
}
