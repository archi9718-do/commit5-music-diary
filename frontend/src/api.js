import {MOODS, recommend} from "./domain.js";
import {parseTaste} from "./taste.js";

const evaluation = import.meta.env?.VITE_NGROK_EVALUATION === "1";
// 공유 화면과 API는 같은 주소를 사용합니다.
const base = evaluation || import.meta.env?.VITE_AUDIO_DEMO_ONLY === "1"
  ? ""
  : (import.meta.env?.VITE_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");
export const apiUrl = path => `${base}${path}`;

// 로그인 토큰은 이 탭의 sessionStorage에도 둠 (로그인 설계 5.2절): 새로고침해도 로그인이 유지됨. 다른 탭과는 나누지 않음.
// 브라우저는 닫은 탭을 다시 열거나(Ctrl+Shift+T) 이전 탭을 이어 열 때 sessionStorage도 되살리므로,
// 페이지를 떠난 시각을 적어 두고 RESUME_LIMIT_MS 안에 다시 열 때(새로고침)만 로그인을 이어 줌(공용 평가 PC 대비).
// 키 이름은 moodwave.mvp.*가 아니어서, 다른 계정이 로그인할 때 앱 사본을 지우는 claimTab에 지워지지 않음
export const TOKEN_KEY = "moodwave.session.v1";
export const LEFT_KEY = "moodwave.session-left.v1";
export const RESUME_LIMIT_MS = 10 * 60 * 1000;
const tabStorage = () => { try { return globalThis.sessionStorage ?? null; } catch { return null; } };
let token = null, onExpired = null;
export function setSession(next, expired = null, storage = tabStorage()) {
  token = next; onExpired = expired;
  try {
    if (next) storage?.setItem(TOKEN_KEY, next);
    else storage?.removeItem(TOKEN_KEY);
    storage?.removeItem(LEFT_KEY);
  } catch { /* 저장소를 못 쓰면 지금처럼 메모리에만: 새로고침하면 다시 로그인 */ }
}
// 페이지를 떠날 때(새로고침·탭 닫기·다른 주소로 이동) 시각을 적어 둠
export function markPageLeft(storage = tabStorage(), now = Date.now()) {
  if (!token) return;
  try { storage?.setItem(LEFT_KEY, String(now)); } catch { /* 적지 못하면 다음에 다시 로그인 */ }
}
globalThis.addEventListener?.("pagehide", () => markPageLeft());
// 새로고침 전에 이 탭에서 쓰던 토큰. 떠난 지 오래됐거나 떠난 기록이 없으면 버리고 서버 세션도 끝냄
export function savedSession(storage = tabStorage(), now = Date.now()) {
  try {
    const saved = storage?.getItem(TOKEN_KEY) || null;
    if (!saved) return null;
    const left = Number(storage.getItem(LEFT_KEY));
    if (left > 0 && now >= left && now - left <= RESUME_LIMIT_MS) return saved;
    storage.removeItem(TOKEN_KEY);
    storage.removeItem(LEFT_KEY);
    fetch(apiUrl("/api/auth/logout"), {method: "POST", headers: sessionHeaders(saved), keepalive: true}).catch(() => {});
    return null;
  } catch {
    return null;
  }
}
const PUBLIC_PATHS = ["/auth/login", "/auth/signup"];
// 평가 링크의 Authorization은 ngrok Basic Auth에 사용합니다.
const sessionHeaders = value => evaluation ? {"X-MoodWave-Session": value} : {Authorization: `Bearer ${value}`};
// 로그아웃: 서버 응답을 기다리지 않음. 바로 새로고침해도 요청이 끝까지 가도록 keepalive
export function logout() {
  if (token) fetch(apiUrl("/api/auth/logout"), {method: "POST", headers: sessionHeaders(token), keepalive: true}).catch(() => {});
  setSession(null);
}

export async function request(path, method = "GET", body) {
  const sent = PUBLIC_PATHS.includes(path) ? null : token;
  const auth = sent ? sessionHeaders(sent) : {};
  const response = await fetch(apiUrl(`/api${path}`), {
    method,
    signal: AbortSignal.timeout(30000),
    // 녹음(Blob)은 JSON 대신 본문 그대로 보냄 (POST /records/voice는 raw body)
    ...(body === undefined ? {headers: auth} : body instanceof Blob ? {
      headers: {"Content-Type": body.type || "application/octet-stream", ...auth},
      body,
    } : {
      headers: {"Content-Type": "application/json", ...auth},
      body: JSON.stringify(body),
    }),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const detail = data?.detail;
    const message = typeof detail === "string" ? detail : typeof detail?.message === "string" ? detail.message : "";
    const error = new Error(message || "서버 요청을 처리하지 못했어요.");
    error.status = response.status;
    error.detail = detail;
    // 지금 세션이 끝남(만료·다른 기기 로그인): 화면을 비우고 로그인으로
    if (response.status === 401 && sent && sent === token) onExpired?.();
    throw error;
  }
  const data = response.status === 204 ? null : await response.json().catch(error => {
    if (!(error instanceof SyntaxError)) throw error;
    return undefined;
  });
  if (sent && sent !== token) throw new DOMException("로그인 상태가 바뀌었어요.", "AbortError");
  if (data === null) return null; // 취향 검사 전 GET /me/taste처럼 JSON null로 "없음"을 알리는 응답
  if (!data || typeof data !== "object") throw new Error("서버 응답 형식이 올바르지 않아요.");
  return data;
}

// 음원 재생이 실패했을 때 로그인이 끝났는지 확인합니다. 음원 주소의 서명은 세션이 끝나면 403이 되는데
// <audio>는 상태 코드를 알려 주지 않으므로, /me가 401이면 request가 로그인 화면으로 보냅니다.
export function checkSessionAfterAudioError() {
  if (!token) return Promise.resolve(false);
  return request("/me").then(() => true, () => false);
}

// 서버가 위험 표현 글이라 저장하지 않은 경우 (422 risk_text) → 화면은 109 안내로
export const isRiskError = error => error?.status === 422 && error.detail?.code === "risk_text";

// 녹음이 인사말 한 마디로만 받아써져 서버가 저장하지 않은 경우, 받아쓴 글 (아니면 null)
export const uncertainTranscript = error =>
  error?.status === 422 && error.detail?.code === "uncertain_transcript" ? error.detail.text : null;

export const moodId = label => MOODS.find(mood => mood.label === label)?.id;

export function analysisResult(data) {
  const kind = {"높음": "high", "중간": "medium", "낮음": "low"}[data.confidence];
  const ranked = Object.entries(data.probs).sort((a, b) => b[1] - a[1]);
  const top2 = ranked.slice(0, 2).map(([label]) => moodId(label));
  // 담담한 글이 가라앉음·예민함 두 후보로만 나오는 일이 많아서, 무난함이 없으면 세 번째로 붙임
  const candidates = kind === "high" ? [moodId(data.emotion)]
    : kind === "medium" ? (top2.includes("steady") ? top2 : [...top2, "steady"]) : [];
  return {kind, candidates};
}

export const songState = song => ({
  liked: song.is_liked,
  skipped: song.is_skipped,
  completed: song.is_completed,
  engraved: song.is_engraved,
});

export function lpTracks(songs, mood) {
  const previews = recommend(mood);
  return songs.map((song, i) => ({
    ...previews[i],
    id: `server:${song.song_id}`,
    previewId: previews[i].id,
    audioUrl: song.audio_url,
    order: song.recommend_order,
    title: song.title || `추천곡 ${song.recommend_order}`,
    artist: song.artist || (song.song_id.startsWith("custom_") ? "등록 음원" : "시연 음원"),
    reason: song.step,
  }));
}

// 감정별 LP(GET /me/lps) → 화면 곡 목록. id 규칙은 추천곡과 같아서(server:곡 ID) 등록곡은 음원이 있을 때만 재생하고,
// 표지 그림은 그 감정의 시연 곡 그림을 돌려 씀
export function emotionLPTracks(lp, mood) {
  const previews = recommend(mood);
  return (lp?.songs ?? []).map((song, i) => ({
    id: `server:${song.song_id}`,
    previewId: previews[i % previews.length].id,
    slot: song.slot,
    title: song.title || "제목 없는 곡",
    artist: song.artist || "",
    audioUrl: song.audio_url ?? null,
    engraved: song.source === "engraved",
  }));
}

export function trackAudioSource(track) {
  if (!track) return null;
  if (track.audioUrl?.startsWith("/api/audio/")) return apiUrl(track.audioUrl);
  if (track.id.startsWith("server:custom_")) return null;
  return `${import.meta.env?.BASE_URL ?? "/"}audio/${track.previewId ?? track.id}.wav`;
}

// GET /me/records의 저장본 → 화면의 날짜별 기록 형식 (감정 없는 기록은 내역에 못 보여서 뺌)
export const historyRecords = data => (data?.records ?? []).flatMap(r => {
  const mood = moodId(r.emotion_final);
  if (!mood) return [];
  const queue = lpTracks(r.songs, mood);
  return [{day: r.record_date, recordId: r.record_id, input: r.record_text ?? "", mood, mode: "text",
    response: r.mood_after ?? "", queue, trackIds: queue.map(t => t.id), tracks: lpStates(r.songs)}];
});

// GET /me/taste 응답 → 화면의 취향 형식 (검사 전 null)
export const tasteFromServer = data => data ? parseTaste({answers: data.answers, takenAt: data.taken_at}) : null;

export const lpStates = songs => Object.fromEntries(
  songs.map(song => [`server:${song.song_id}`, songState(song)]),
);

export async function loadDraftRecommendation(read, recordId) {
  const lp = await read(`/records/${recordId}/lp`);
  const mood = moodId(lp.confirmed_emotion);
  if (lp.record_id !== recordId || !mood || !Array.isArray(lp.songs) || lp.songs.length !== 3
      || !Number.isSafeInteger(lp.draft_version) || lp.draft_version < 1) return null;
  return {
    recordId, draftVersion: lp.draft_version, input: lp.text ?? "", mood,
    queue: lpTracks(lp.songs, mood), tracks: lpStates(lp.songs), response: lp.mood_after ?? "",
  };
}

// 추천 이유 응답을 큐에 반영. 기다리는 사이 기록이나 곡이 바뀌었으면 null(버림).
export function applyReasons(queue, sentRecordId, currentRecordId, data) {
  const ids = data?.reasons?.map(r => `server:${r.song_id}`) ?? [];
  if (sentRecordId !== currentRecordId || ids.length !== queue.length || ids.some((id, i) => id !== queue[i].id)) return null;
  return queue.map((track, i) => ({...track, reason: data.reasons[i].text}));
}

const REASON_PAGES = ["recommend", "player"];
// 이유 응답으로 할 일. 늦게 온 응답(더 새 요청이 있음, 다른 기록·곡·화면)은 위험 이동도 반영도 하지 않음(null).
// 같은 날 다시 기록하면 record_id가 같고 곡도 같을 수 있어서, 요청 번호(sentSeq)로 가장 최근 요청만 받음 (건호 리뷰).
export function reasonsAction(current, sentRecordId, page, data, sentSeq, latestSeq) {
  if (sentSeq !== latestSeq) return null;
  const queue = applyReasons(current.queue, sentRecordId, current.recordId, data);
  if (!queue || !REASON_PAGES.includes(page)) return null;
  return data.risk ? {type: "risk"} : {type: "apply", queue};
}
