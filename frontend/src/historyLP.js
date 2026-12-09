import {historyRecords} from "./api.js";

// 월의 저장본 응답을 사용합니다. 초안이나 이전에 선택한 날짜의 상태를 섞지 않습니다.
export async function loadHistoryMonth(read, month) {
  return historyRecords(await read(`/me/records?month=${encodeURIComponent(month)}`));
}

export function selectedHistoryDay(month, pickedDay) {
  if (pickedDay?.startsWith(month + "-")) return pickedDay;
  return "";
}

export const toggleHistoryDay = (selected, clicked) => selected === clicked ? "" : clicked;

// 월 변경·계정 변경·언마운트 뒤 늦게 도착한 응답을 폐기합니다.
export function watchHistoryMonth(read, month, onLoaded, onFailed) {
  let active = true;
  loadHistoryMonth(read, month).then(
    records => { if (active) onLoaded(records); },
    error => { if (active && error.name !== "AbortError") onFailed(error); },
  );
  return () => { active = false; };
}
