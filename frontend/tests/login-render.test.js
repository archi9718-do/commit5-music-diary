import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {createServer} from "vite";

test("로그인 전에는 비공개 URL의 첫 렌더링에서 이전 계정의 기록을 읽거나 표시하지 않는다", async () => {
  const server = await createServer({
    appType: "custom",
    optimizeDeps: {noDiscovery: true, include: []},
    server: {middlewareMode: true, watch: null, ws: false},
  });
  try {
    const {default: App} = await server.ssrLoadModule("/src/App.jsx");
    const privateText = "이전 계정의 일기";
    const today = new Intl.DateTimeFormat("sv-SE", {timeZone: "Asia/Seoul"}).format(new Date());
    const cache = new Map([
      ["moodwave.mvp.owner.v1", JSON.stringify("eval01")],
      ["moodwave.mvp.records.v1", JSON.stringify([{day: today, input: privateText, mood: "bright"}])],
    ]);
    const reads = [];
    const cachedStorage = {getItem(key) {
      reads.push(key);
      return cache.get(key) ?? null;
    }};
    globalThis.localStorage = cachedStorage;
    globalThis.sessionStorage = cachedStorage;
    for (const path of ["today", "history", "daytype", "survey"]) {
      globalThis.location = {hash: "#/" + path};
      const html = renderToStaticMarkup(React.createElement(App));
      assert.match(html, /<h1[^>]*>로그인<\/h1>/);
      assert.ok(!html.includes(privateText));
    }
    assert.deepEqual(reads, []);
  } finally {
    delete globalThis.localStorage;
    delete globalThis.sessionStorage;
    delete globalThis.location;
    await server.close();
  }
});
