// 기록·취향 사본은 탭마다 보관하고, 그 탭의 계정이 바뀔 때 지웁니다.
export const OWNER_KEY = "moodwave.mvp.owner.v1";
const PREFIXES = ["moodwave.mvp.", "moodwave-position:"];
const storageOrNull = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };
const sessionOrNull = () => { try { return globalThis.sessionStorage ?? null; } catch { return null; } };

export function readTabData(key, fallback, storage = sessionOrNull()) {
  try {
    return JSON.parse(storage?.getItem(key) ?? "null") ?? fallback;
  } catch {
    return fallback;
  }
}

export function writeTabData(key, value, storage = sessionOrNull()) {
  try {
    if (!storage) return false;
    storage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function clearAppKeys(storage) {
  if (!storage) return;
  const keys = Array.from({length: storage.length}, (_, i) => storage.key(i))
    .filter(k => PREFIXES.some(prefix => k?.startsWith(prefix)));
  keys.forEach(k => storage.removeItem(k)); // 지우면서 key(i) 순서가 바뀌므로 먼저 모은 뒤 지움
}

// 로그아웃·세션 만료: 현재 탭 사본과 이전 버전의 공용 사본을 지웁니다.
export function clearAppData(session = sessionOrNull(), legacy = storageOrNull()) {
  clearAppKeys(session);
  clearAppKeys(legacy);
}

// 같은 탭에서 같은 계정으로 다시 로그인하면 임시 LP 등 탭 사본을 이어 씁니다.
export function claimTab(loginId, session = sessionOrNull(), legacy = storageOrNull()) {
  clearAppKeys(legacy);
  const owner = readTabData(OWNER_KEY, null, session);
  if (owner === loginId) return false;
  clearAppKeys(session);
  writeTabData(OWNER_KEY, loginId, session);
  return true;
}
