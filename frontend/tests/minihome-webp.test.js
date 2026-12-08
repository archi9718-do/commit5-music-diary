import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync, readdirSync, existsSync} from "node:fs";
import {imageSize} from "./image-size.js";

// 화면은 WebP를 부르고 PNG는 원본으로 남겨 둠(frontend/scripts/minihome-webp.py)
const FOLDERS = ["items", "item-masks", "items-v2", "items-v3", "items-v4", "rooms"];
const assets = new URL("../public/minihome/assets/", import.meta.url);

test("미니홈피 그림: 모든 PNG 옆에 같은 크기의 WebP가 있다(PNG를 새로 만들면 minihome-webp.py도 실행)", () => {
  let checked = 0;
  for (const folder of FOLDERS) {
    const dir = new URL(`${folder}/`, assets);
    for (const name of readdirSync(dir).filter((n) => n.endsWith(".png"))) {
      const webp = new URL(name.replace(/\.png$/, ".webp"), dir);
      assert.ok(existsSync(webp), `${folder}/${name}의 WebP 없음`);
      assert.deepEqual(imageSize(readFileSync(webp)), imageSize(readFileSync(new URL(name, dir))), `${folder}/${name}`);
      checked += 1;
    }
  }
  assert.ok(checked >= 1100, `${checked}장`);
});

test("화면 코드가 미니홈피 그림을 PNG로 부르지 않는다", () => {
  const files = ["room-art.js", "room-surface.js", "item-art-v2.js", "item-art-sheets.js", "styles.css", "app.js"];
  for (const name of files) {
    const code = readFileSync(new URL(`../public/minihome/${name}`, import.meta.url), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    assert.doesNotMatch(code, /assets\/[^"'`\s]*\.png/, name);
  }
  assert.doesNotMatch(readFileSync(new URL("../src/Minihome.jsx", import.meta.url), "utf8"), /minihome\/assets\/[^"'`\s]*\.png/);
});
