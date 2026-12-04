import test from "node:test";
import assert from "node:assert/strict";
import {OWNER_KEY, claimTab, clearAppData, readTabData, writeTabData} from "../src/account.js";
import {LEFT_KEY, RESUME_LIMIT_MS, TOKEN_KEY, checkSessionAfterAudioError, historyRecords, logout, markPageLeft, request, savedSession, setSession, tasteFromServer} from "../src/api.js";
import {surveyBody, visibleQuestions} from "../src/survey.js";

const fakeStorage = (init = {}) => {
  const data = new Map(Object.entries(init));
  return {
    get length() { return data.size; },
    key: i => [...data.keys()][i] ?? null,
    getItem: k => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: k => data.delete(k),
    keys: () => [...data.keys()].sort(),
  };
};
const appKeys = {"moodwave.mvp.records.v1": "[1]", "moodwave.mvp.taste.v1": "{}", "moodwave-position:eval01:3": "{}"};

test("다른 사람이 로그인하면 앱 키를 모두 지우고 새 주인을 기록한다", () => {
  const local = fakeStorage({...appKeys, [OWNER_KEY]: "\"eval01\"", "other.app": "x"});
  const session = fakeStorage({...appKeys, [OWNER_KEY]: "\"eval01\"", "moodwave.mvp.pending-lp.v1": "{}", "other.session": "y"});
  assert.equal(claimTab("eval02", session, local), true);
  assert.deepEqual(local.keys(), ["other.app"]);
  assert.equal(readTabData(OWNER_KEY, null, session), "eval02");
  assert.deepEqual(session.keys(), [OWNER_KEY, "other.session"]);
});

test("같은 사람이 다시 로그인하면 사본을 그대로 둔다", () => {
  const local = fakeStorage(appKeys);
  const session = fakeStorage({[OWNER_KEY]: "\"eval01\"", "moodwave.mvp.pending-lp.v1": "{}"});
  assert.equal(claimTab("eval01", session, local), false);
  assert.deepEqual(session.keys(), [OWNER_KEY, "moodwave.mvp.pending-lp.v1"]);
  assert.equal(local.length, 0);
});

test("주인 값이 없거나 깨졌으면 다른 사람으로 본다", () => {
  for (const owner of [undefined, "깨진값"]) {
    const session = fakeStorage(owner ? {...appKeys, [OWNER_KEY]: owner} : appKeys);
    assert.equal(claimTab("eval01", session, fakeStorage()), true);
    assert.deepEqual(session.keys(), [OWNER_KEY]);
  }
});

test("로그아웃은 두 저장소의 앱 키만 지운다", () => {
  const local = fakeStorage({...appKeys, [OWNER_KEY]: "\"eval01\"", "other.app": "x"});
  const session = fakeStorage({"moodwave.mvp.pending-lp.v1": "{}"});
  clearAppData(session, local);
  assert.deepEqual(local.keys(), ["other.app"]);
  assert.equal(session.length, 0);
});

test("같은 브라우저의 두 탭은 취향과 기록을 따로 보관하고 한 탭의 로그아웃이 다른 탭에 영향을 주지 않는다", () => {
  const tasteKey = "moodwave.mvp.taste.v1";
  const recordsKey = "moodwave.mvp.records.v1";
  const legacy = fakeStorage(appKeys);
  const tabA = fakeStorage(), tabB = fakeStorage();
  const tasteA = tasteFromServer({answers: Array(12).fill("가"), taken_at: "2026-12-01T00:00:00Z"});
  const tasteB = tasteFromServer({answers: Array(12).fill("나"), taken_at: "2026-12-01T00:00:00Z"});
  claimTab("eval01", tabA, legacy);
  writeTabData(tasteKey, tasteA, tabA);
  writeTabData(recordsKey, [{input: "A의 일기"}], tabA);

  claimTab("eval02", tabB, legacy);
  assert.equal(readTabData(tasteKey, null, tabB), null);
  assert.deepEqual(readTabData(recordsKey, [], tabB), []);
  writeTabData(tasteKey, tasteB, tabB);
  assert.equal(readTabData(tasteKey, null, tabA).sides["예민함"], "진정");
  assert.equal(readTabData(tasteKey, null, tabB).sides["예민함"], "발산");

  clearAppData(tabB, legacy);
  assert.equal(readTabData(tasteKey, null, tabB), null);
  assert.deepEqual(readTabData(tasteKey, null, tabA), tasteA);
  assert.deepEqual(readTabData(recordsKey, [], tabA), [{input: "A의 일기"}]);
});

const ok = (body, status = 200) => async () => new Response(body === undefined ? null : JSON.stringify(body), {status});

test("로그인 뒤 요청에는 Bearer 토큰을 붙이고, 로그인·가입 요청에는 붙이지 않는다", async t => {
  const seen = [];
  t.mock.method(globalThis, "fetch", async (url, init) => { seen.push([url, init.headers.Authorization]); return ok({})(); });
  setSession("tok-1");
  await request("/me");
  await request("/auth/login", "POST", {login_id: "eval01", password: "x"});
  await request("/records/voice", "POST", new Blob(["x"]));
  setSession(null);
  await request("/me");
  assert.deepEqual(seen.map(([, auth]) => auth), ["Bearer tok-1", undefined, "Bearer tok-1", undefined]);
});

test("지금 세션의 401이면 만료 처리를 부르고, 로그인 전 401이면 부르지 않는다", async t => {
  t.mock.method(globalThis, "fetch", ok({detail: "로그인이 필요해요"}, 401));
  let expired = 0;
  setSession("tok-1", () => expired++);
  await assert.rejects(request("/auth/login", "POST", {}), {status: 401});
  assert.equal(expired, 0);
  await assert.rejects(request("/me"), {status: 401});
  setSession(null, () => expired++);
  await assert.rejects(request("/auth/login", "POST", {}), {status: 401});
  assert.equal(expired, 1);
});

test("로그아웃 전에 보낸 요청의 늦은 응답은 새 세션에 전달하지 않는다", async t => {
  let respond;
  t.mock.method(globalThis, "fetch", async () => new Promise(resolve => { respond = resolve; }));
  setSession("tok-a");
  const pending = request("/me/taste");
  setSession(null);
  setSession("tok-b");
  respond(new Response(JSON.stringify({answers: Array(12).fill("가")})));
  await assert.rejects(pending, {name: "AbortError"});
  setSession(null);
});

test("토큰은 이 탭 저장소에 두어 새로고침 뒤에 이어 쓰고, 로그아웃하면 지운다", () => {
  const tab = fakeStorage();
  assert.equal(savedSession(tab), null);
  setSession("tok-tab", null, tab);
  markPageLeft(tab, 1000);
  assert.equal(savedSession(tab, 1000 + 2000), "tok-tab"); // 새로고침(2초 뒤)
  // 다른 계정이 로그인해 앱 사본을 지워도 토큰은 남음(그 계정의 새 토큰이므로)
  assert.equal(claimTab("eval02", tab, fakeStorage()), true);
  assert.equal(tab.getItem(TOKEN_KEY), "tok-tab");
  setSession(null, null, tab);
  assert.equal(savedSession(tab), null);
  // 저장소를 못 쓰는 브라우저에서도 로그인은 됨(메모리에만)
  const broken = {getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); }, removeItem() { throw new Error("blocked"); }};
  setSession("tok-mem", null, broken);
  assert.equal(savedSession(broken), null);
  setSession(null, null, broken);
});

test("떠난 지 오래됐거나 떠난 기록이 없으면 토큰을 버리고 서버 세션도 끝낸다", async t => {
  const seen = [];
  t.mock.method(globalThis, "fetch", async (url, init) => { seen.push([url, init]); return new Response(null, {status: 204}); });
  const tab = fakeStorage();
  setSession("tok-old", null, tab);
  assert.equal(tab.getItem(LEFT_KEY), null); // 로그인하면 떠난 시각은 비움
  markPageLeft(tab, 5000);
  assert.equal(savedSession(tab, 5000 + RESUME_LIMIT_MS), "tok-old"); // 10분째까지는 이어 줌
  // 닫은 탭을 10분 넘어 다시 열면(브라우저가 탭 저장소를 되살려도) 로그인 화면
  assert.equal(savedSession(tab, 5000 + RESUME_LIMIT_MS + 1), null);
  assert.equal(tab.getItem(TOKEN_KEY), null);
  assert.equal(tab.getItem(LEFT_KEY), null);
  assert.equal(seen.length, 1);
  assert.ok(seen[0][0].endsWith("/api/auth/logout"));
  assert.equal(seen[0][1].headers.Authorization, "Bearer tok-old");
  assert.equal(seen[0][1].keepalive, true);
  // 떠난 기록이 없거나 시계가 거꾸로면 이어 주지 않음
  tab.setItem(TOKEN_KEY, "tok-x");
  assert.equal(savedSession(tab, 9000), null);
  tab.setItem(TOKEN_KEY, "tok-y");
  tab.setItem(LEFT_KEY, "9000");
  assert.equal(savedSession(tab, 8000), null);
  // 로그인 전에는 떠난 시각을 적지 않음
  setSession(null, null, tab);
  markPageLeft(tab, 10000);
  assert.equal(tab.getItem(LEFT_KEY), null);
});

test("음원 재생이 실패하면 로그인 상태를 확인해, 끝났을 때만 로그인 화면으로 보낸다", async t => {
  let expired = 0;
  const seen = [];
  t.mock.method(globalThis, "fetch", async url => { seen.push(url); return ok({login_id: "eval01"})(); });
  assert.equal(await checkSessionAfterAudioError(), false); // 로그인 전에는 묻지 않음
  assert.equal(seen.length, 0);
  setSession("tok-live", () => expired++);
  assert.equal(await checkSessionAfterAudioError(), true); // 세션이 살아 있으면 파일 문제: 그대로
  assert.equal(expired, 0);
  assert.ok(seen[0].endsWith("/api/me"));
  t.mock.restoreAll();
  t.mock.method(globalThis, "fetch", ok({detail: "로그인이 필요합니다."}, 401));
  assert.equal(await checkSessionAfterAudioError(), false);
  assert.equal(expired, 1); // 세션이 끝났으면 로그인 화면으로
  setSession(null);
});

test("204와 JSON null은 null로 돌려준다", async t => {
  t.mock.method(globalThis, "fetch", ok(undefined, 204));
  assert.equal(await request("/auth/logout", "POST"), null);
  t.mock.restoreAll();
  t.mock.method(globalThis, "fetch", ok(null));
  assert.equal(await request("/me/taste"), null);
});

test("로그아웃은 keepalive로 토큰을 실어 보내고 메모리 토큰을 지운다", async t => {
  const seen = [];
  t.mock.method(globalThis, "fetch", async (url, init) => { seen.push(init); return ok(undefined, 204)(); });
  setSession("tok-2");
  logout();
  logout(); // 토큰이 없으면 보내지 않음
  assert.equal(seen.length, 1);
  assert.equal(seen[0].keepalive, true);
  assert.equal(seen[0].headers.Authorization, "Bearer tok-2");
});

test("서버 내역을 날짜별 기록 형식으로 바꾸고 감정 없는 기록은 뺀다", () => {
  const song = (order, flags = {}) => ({recommend_order: order, song_id: `deam_${order}`, step: "맞추기", title: null, artist: null,
    is_liked: false, is_skipped: false, is_completed: false, is_engraved: false, ...flags});
  const [record, ...rest] = historyRecords({records: [
    {record_id: 7, record_date: "2026-12-01", record_text: "지쳤어", emotion_final: "가라앉음", mood_after: "그대로예요",
      songs: [song(1, {is_liked: true, is_engraved: true}), song(2), song(3)]},
    {record_id: 8, record_date: "2026-11-30", record_text: null, emotion_final: null, mood_after: null, songs: []},
  ]});
  assert.equal(rest.length, 0);
  assert.equal(record.day, "2026-12-01");
  assert.equal(record.recordId, 7);
  assert.equal(record.mood, "low");
  assert.equal(record.response, "그대로예요");
  assert.deepEqual(record.trackIds, ["server:deam_1", "server:deam_2", "server:deam_3"]);
  assert.equal(record.tracks["server:deam_1"].engraved, true);
  assert.deepEqual(record.queue.map(t => t.title), ["추천곡 1", "추천곡 2", "추천곡 3"]);
  assert.deepEqual(historyRecords({records: []}), []);
});

test("서버 취향은 화면 형식으로, 검사 전 null은 null로", () => {
  const answers = Array(12).fill("나");
  assert.deepEqual(tasteFromServer({answers, sides: {}, taken_at: "2026-12-01T00:00:00Z"}).sides,
    {"가라앉음": "머무름", "예민함": "발산", "좋음": "증폭", "무난함": "전환"});
  assert.equal(tasteFromServer(null), null);
});

test("설문: 필수 문항이 비면 제출할 수 없고, 검사 안 했으면 유형 문항을 보내지 않는다", () => {
  const required = {record_method: "녹음", emotion_match: 4, direction_fit: 3, reason_fit: 5};
  assert.equal(surveyBody({...required, reason_fit: undefined}, false), null);
  assert.deepEqual(surveyBody({...required, taste_fit: 2, comment: "  "}, false),
    {...required, mood_change: null, comment: null});
  assert.equal(visibleQuestions(false).some(q => q.key === "taste_fit"), false);
  assert.deepEqual(surveyBody({...required, taste_fit: 2, mood_change: 1, comment: " 좋아요 "}, true),
    {...required, taste_fit: 2, mood_change: 1, comment: "좋아요"});
});
