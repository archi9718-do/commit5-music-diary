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
    for (const path of ["today", "history", "my-lp", "emotion-lp", "daytype", "survey"]) {
      globalThis.location = {hash: "#/" + path};
      const html = renderToStaticMarkup(React.createElement(App));
      assert.match(html, /<h1[^>]*>로그인<\/h1>/);
      assert.ok(!html.includes(privateText));
    }
    // 새로고침 뒤 로그인을 잇는 토큰 키만 확인하고, 기록 사본은 읽지 않음
    assert.deepEqual([...new Set(reads)], ["moodwave.session.v1"]);

    // 이 탭에 토큰이 남아 있으면(새로고침) 첫 화면은 확인 중 안내만: 로그인 화면으로 보내지 않고 기록도 보이지 않음
    cache.set("moodwave.session.v1", "saved-token");
    cache.set("moodwave.session-left.v1", String(Date.now() - 1000)); // 1초 전에 떠남 = 새로고침
    reads.length = 0;
    for (const path of ["today", "history"]) {
      globalThis.location = {hash: "#/" + path};
      const html = renderToStaticMarkup(React.createElement(App));
      assert.ok(html.includes("로그인 상태를 확인하고 있어요."));
      assert.ok(!html.includes(">로그인</h1>"));
      assert.ok(!html.includes(privateText));
      assert.ok(!html.includes("bottom-nav"));
    }
    assert.deepEqual([...new Set(reads)], ["moodwave.session.v1", "moodwave.session-left.v1"]);
  } finally {
    delete globalThis.localStorage;
    delete globalThis.sessionStorage;
    delete globalThis.location;
    await server.close();
  }
});
