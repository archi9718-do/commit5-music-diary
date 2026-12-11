// 취향 유형(16개) ↔ 결과 그림 매핑. 그림 파일은 받은 그대로(이름·내용 그대로) public/images/taste/<캐릭터>/ 에 있고, 여기서는 경로만 참조합니다.
// 캐릭터마다 16장이 같은 순서로 그려져 있어 번호만 다릅니다: 고양이 1~16, 강아지 17~32, 햄스터 33~48.
import {NICKNAMES} from "./taste.js";

const IMG = `${import.meta.env?.BASE_URL ?? "/"}images/taste/`;

// 유형 코드 자리별 선택지: [첫 글자, 감정, 쪽]
export const TYPE_AXES = [
  {emotion: "가라앉음", options: {위: "위로", 머: "머무름"}},
  {emotion: "예민함", options: {진: "진정", 발: "발산"}},
  {emotion: "좋음", options: {유: "유지", 증: "증폭"}},
  {emotion: "무난함", options: {잔: "잔잔", 전: "전환"}},
];

// 캐릭터별 첫 번호(고양이 그림 n번 = 강아지 n+16번 = 햄스터 n+32번)
export const PET_IMAGE_START = {cat: 1, dog: 17, hamster: 33};

// 유형별 그림(고양이 기준 1~16번)과 그림 설명(alt: "<설명> <캐릭터>")
const TYPE_PICTURES = {
  "위진유잔": [2, "분홍 체크 담요를 뒤집어쓰고 하트 머그컵을 든"],
  "위진유전": [1, "두 팔 들고 기지개 켜는"],
  "위진증잔": [7, "노란 별 요술봉을 들고 신나게 응원하는"],
  "위진증전": [6, "보라색 방석 위에서 자는"],
  "위발유잔": [10, "눈물을 펑펑 흘리며 우는"],
  "위발유전": [3, "보라색 헤드폰을 끼고 음표 사이에서 몸을 흔드는"],
  "위발증잔": [12, "머리에서 김이 나며 씩씩대는"],
  "위발증전": [11, "선글라스를 끼고 팔짱 낀"],
  "머진유잔": [13, "작은 친구를 꼭 안아 주는"],
  "머진유전": [5, "안경을 쓰고 책을 읽는"],
  "머진증잔": [16, "작은 친구와 나란히 노을을 바라보는"],
  "머진증전": [4, "분홍 하트를 꼭 껴안고 웃는"],
  "머발유잔": [15, "책을 쌓아 두고 노트북 앞에 앉은"],
  "머발유전": [14, "밀짚모자와 배낭 차림으로 깃발을 든"],
  "머발증잔": [9, "인형을 끌어안고 불안해하는"],
  "머발증전": [8, "비 오는 창밖을 바라보는"],
};

const PET_LABEL = {cat: "고양이", dog: "강아지", hamster: "햄스터"};

export const imageFile = (pet, number) => `${pet}/${PET_IMAGE_START[pet] + number - 1}.png`;

// { "위진유잔": {name, alt, images: {cat, dog, hamster}}, ... }
export const TASTE_TYPES = Object.fromEntries(Object.entries(TYPE_PICTURES).map(([code, [number, description]]) => [code, {
  name: NICKNAMES[code],
  number,
  description,
  images: Object.fromEntries(Object.keys(PET_IMAGE_START).map(pet => [pet, `${IMG}${imageFile(pet, number)}`])),
}]));

export const DEFAULT_TASTE_TYPE = {code: null, name: "나의 취향 유형", image: null, alt: ""};

const petOrDefault = pet => (pet in PET_IMAGE_START ? pet : "dog");

// 코드(+캐릭터) → {code, name, image, alt}. 모르는 코드면 기본값과 콘솔 경고
export function getEmotionType(code, pet = "dog") {
  const type = TASTE_TYPES[code];
  if (!type) {
    console.warn(`[tasteTypes] 매핑에 없는 유형 코드: ${JSON.stringify(code)}`);
    return DEFAULT_TASTE_TYPE;
  }
  const shown = petOrDefault(pet);
  return {code, name: type.name, image: type.images[shown], alt: `${type.description} ${PET_LABEL[shown]}`};
}

// 네 자리 선택(위/머, 진/발, 유/증, 잔/전) → 유형 코드. 첫 글자 대신 "위로"처럼 쪽 이름을 넘겨도 됩니다
export function buildTypeCode(a, b, c, d) {
  return [a, b, c, d].map((pick, i) => {
    const {options} = TYPE_AXES[i];
    if (pick in options) return pick;
    const letter = Object.keys(options).find(key => options[key] === pick);
    return letter ?? "?";
  }).join("");
}

// 16개 코드가 모두 있고 그림 번호가 겹치지 않는지 검사. 문제 목록을 돌려줍니다(비면 정상)
export function checkTasteTypes(types = TASTE_TYPES) {
  const problems = [];
  const expected = Object.keys(NICKNAMES);
  for (const code of expected) if (!types[code]) problems.push(`빠진 코드: ${code}`);
  for (const code of Object.keys(types)) if (!expected.includes(code)) problems.push(`모르는 코드: ${code}`);
  for (const pet of Object.keys(PET_IMAGE_START)) {
    const used = Object.values(types).map(type => type.images?.[pet]);
    if (new Set(used).size !== used.length) problems.push(`${pet} 그림이 겹침`);
    if (used.length !== 16) problems.push(`${pet} 그림 수 ${used.length}`);
  }
  return problems;
}
