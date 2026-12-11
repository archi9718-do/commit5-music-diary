import test from "node:test";
import assert from "node:assert/strict";
import {existsSync, readFileSync} from "node:fs";
import {NICKNAMES, SIDES, typeCode} from "../src/taste.js";
import {TASTE_TYPES, DEFAULT_TASTE_TYPE, PET_IMAGE_START, buildTypeCode, checkTasteTypes, getEmotionType, imageFile} from "../src/tasteTypes.js";

const publicPath = file => new URL(`../public/images/taste/${file}`, import.meta.url);

test("16개 코드가 빠짐없고, 캐릭터마다 그림 16장이 겹치지 않으며 실제 파일이 있다", () => {
  assert.deepEqual(checkTasteTypes(), []);
  assert.deepEqual(Object.keys(TASTE_TYPES).sort(), Object.keys(NICKNAMES).sort());
  const numbers = Object.values(TASTE_TYPES).map(type => type.number).sort((a, b) => a - b);
  assert.deepEqual(numbers, Array.from({length: 16}, (_, i) => i + 1));
  const all = new Set();
  for (const pet of Object.keys(PET_IMAGE_START)) {
    for (const type of Object.values(TASTE_TYPES)) {
      const file = imageFile(pet, type.number);
      assert.ok(existsSync(publicPath(file)), file);
      assert.ok(type.images[pet].endsWith(`/images/taste/${file}`));
      all.add(file);
    }
  }
  assert.equal(all.size, 48);
});

test("검사 함수는 빠진 코드와 겹친 그림을 찾아낸다", () => {
  const {["위진유잔"]: _, ...missing} = TASTE_TYPES;
  assert.ok(checkTasteTypes(missing).includes("빠진 코드: 위진유잔"));
  const dup = {...TASTE_TYPES, "머발증전": TASTE_TYPES["위진유잔"]};
  assert.ok(checkTasteTypes(dup).some(p => p.includes("겹침")));
});

test("getEmotionType: 코드와 캐릭터로 이름·그림을 주고, 모르는 코드는 기본값과 경고", () => {
  assert.deepEqual(
    (({name, image}) => ({name, image}))(getEmotionType("위진유잔", "cat")),
    {name: "따뜻한 기본기", image: "/images/taste/cat/2.png"},
  );
  assert.equal(getEmotionType("위진유잔", "dog").image, "/images/taste/dog/18.png");
  assert.equal(getEmotionType("위진유잔", "hamster").image, "/images/taste/hamster/34.png");
  assert.equal(getEmotionType("머발증전").image, "/images/taste/dog/24.png", "캐릭터가 없으면 강아지");
  assert.equal(getEmotionType("머진유잔", "dog").alt, "작은 친구를 꼭 안아 주는 강아지");
  assert.equal(getEmotionType("머진유잔", "hamster").alt, "작은 친구를 꼭 안아 주는 햄스터");
  const warnings = [];
  const warn = console.warn;
  console.warn = message => warnings.push(message);
  try {
    assert.equal(getEmotionType("없는코드", "cat"), DEFAULT_TASTE_TYPE);
    assert.equal(getEmotionType(undefined), DEFAULT_TASTE_TYPE);
  } finally {
    console.warn = warn;
  }
  assert.equal(warnings.length, 2);
});

test("buildTypeCode: 네 자리 선택으로 코드를 만들고 taste.js의 typeCode와 같다", () => {
  assert.equal(buildTypeCode("위", "진", "유", "잔"), "위진유잔");
  assert.equal(buildTypeCode("머무름", "발산", "증폭", "전환"), "머발증전");
  for (const code of Object.keys(NICKNAMES)) {
    const sides = Object.fromEntries(Object.entries(SIDES).map(([emotion, pair], i) => [emotion, pair.find(side => side[0] === code[i])]));
    assert.equal(buildTypeCode(...code), code);
    assert.equal(typeCode(sides), code);
  }
  assert.ok(!(buildTypeCode("x", "진", "유", "잔") in TASTE_TYPES));
});

test("그림은 원본 비율로 CSS 크기만 조절한다", () => {
  const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
  const rule = css.match(/\.taste-type-art\{([^}]*)\}/)[1];
  assert.match(rule, /height:auto/);
  assert.match(rule, /aspect-ratio:auto/);
});
