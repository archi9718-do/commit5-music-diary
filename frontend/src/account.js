// 공용 평가 PC에서 앞사람의 기록·취향 사본이 다음 사람에게 보이지 않게 함 (로그인 설계 5.2절).
// 브라우저 저장소는 서버 기록의 사본일 뿐이고, 주인(login_id)이 바뀌면 이 앱의 키를 모두 지움.
export const OWNER_KEY = "moodwave.mvp.owner.v1";
const PREFIXES = ["moodwave.mvp.", "moodwave-position:"];
const storageOrNull = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };
const sessionOrNull = () => { try { return globalThis.sessionStorage ?? null; } catch { return null; } };

function clearAppKeys(storage) {
  if (!storage) return;
  const keys = Array.from({length: storage.length}, (_, i) => storage.key(i))
    .filter(k => PREFIXES.some(prefix => k?.startsWith(prefix)));
  keys.forEach(k => storage.removeItem(k)); // 지우면서 key(i) 순서가 바뀌므로 먼저 모은 뒤 지움
}

// 로그아웃·세션 만료: 두 저장소의 앱 키를 모두 지움. 다른 사이트·앱 값은 그대로
export function clearAppData(storage = storageOrNull(), session = sessionOrNull()) {
  clearAppKeys(storage);
  clearAppKeys(session);
}

// 로그인 성공 직후: 사본 주인이 다르거나 없으면 앱 키를 지우고 새 주인을 기록. 같은 사람이면 사본 유지
export function claimDevice(loginId, storage = storageOrNull(), session = sessionOrNull()) {
  let owner = null;
  try { owner = JSON.parse(storage?.getItem(OWNER_KEY) ?? "null"); } catch { /* 깨진 값은 주인 없음 */ }
  if (owner === loginId) return false;
  clearAppData(storage, session);
  storage?.setItem(OWNER_KEY, JSON.stringify(loginId));
  return true;
}
