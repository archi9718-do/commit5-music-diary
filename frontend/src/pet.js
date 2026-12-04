// 내역 달력 캐릭터 저장: 화면을 먼저 바꾸고 서버에 저장합니다.
// - 여러 번 빠르게 누르면 마지막에 누른 것만 결과(안내·되돌리기)를 냅니다.
// - 저장에 실패하면 마지막으로 서버에 저장이 확인된 캐릭터로 되돌립니다.
// - 401(세션 만료)은 로그인 화면으로 가므로 되돌리지 않습니다.
export function createPetSaver({save, apply, notify}) {
  let latest = 0, confirmed = null, confirmedSeq = 0;
  return {
    // 로그인할 때 서버에서 받은 값을 기준으로 삼음
    reset(value) { confirmed = value; confirmedSeq = latest; },
    choose(next, current) {
      if (next === current) return Promise.resolve(false);
      const seq = ++latest;
      apply(next);
      return save(next).then(() => {
        if (seq >= confirmedSeq) { confirmed = next; confirmedSeq = seq; }
        if (seq === latest) notify("saved", next);
        return true;
      }, error => {
        if (seq !== latest || error?.status === 401) return false;
        apply(confirmed);
        notify("failed", confirmed);
        return false;
      });
    },
  };
}
