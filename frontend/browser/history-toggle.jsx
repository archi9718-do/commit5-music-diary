import React, {act, useEffect, useState} from "react";
import {createRoot} from "react-dom/client";
import {HistoryLPView} from "../src/App.jsx";
import "../src/styles.css";

// 대기 간격은 조건을 다시 확인하는 용도이며, 검사 성공 여부는 시간 경과로 판단하지 않습니다.
async function waitFor(condition, label, timeout = 10_000) {
  const deadline = performance.now() + timeout;
  while (!condition()) {
    if (performance.now() >= deadline) throw new Error(`${label}: 화면 상태를 기다리다 시간 초과`);
    await new Promise(resolve => setTimeout(resolve, 16));
  }
}
const snapshot = (day, id) => ({record_id: id, record_date: day, record_text: `${day} 검증용 저장본`, emotion_final: "좋음", mood_after: null,
  songs: [1,2,3].map(order => ({song_id: `custom_${id}${order}`, recommend_order: order, title: `선택한 날짜의 저장 음악 ${order}`, artist: "저장 데이터의 가수",
    is_liked: order === 1, is_completed: true, is_engraved: order === 1, is_skipped: false, audio_url: "/api/audio/custom_test"}))});
const pendingReads = [];
// 늦은 응답은 타이머 대신 검사가 직접 반환합니다. 느린 환경에서도 응답 순서가 같습니다.
const readers = Object.fromEntries(["account-a", "account-b"].map(owner => [owner, path => {
  const month = new URL("http://localhost" + path).searchParams.get("month");
  return new Promise(resolve => pendingReads.push({owner, month, resolve}));
}]));
function releaseRead(owner, month) {
  const index = pendingReads.findIndex(read => read.owner === owner && read.month === month);
  if (index < 0) throw new Error(`대기 중인 조회가 없습니다: ${owner}/${month}`);
  const [read] = pendingReads.splice(index, 1);
  read.resolve({records: owner === "account-b" ? [] : month === "2026-12"
    ? [snapshot("2026-12-08", 8), snapshot("2026-12-07", 7)] : [snapshot("2026-11-20", 20)]});
}

function Preview() {
  const [month,setMonth] = useState("2026-12"), [entry,setEntry] = useState(0), [owner,setOwner] = useState("account-a"), [events,setEvents] = useState([]);
  const log = value => setEvents(old => [...old, value]);
  useEffect(() => {window.previewReady = true;}, []);
  return <><button id="switch-account" type="button" className="link" onClick={() => setOwner("account-b")}>검증 계정 전환</button>
    <button id="reenter" type="button" className="link" onClick={() => setEntry(old => old + 1)}>검증 화면 재진입</button><div className="layout"><div className="phone"><header className="header"><div/><span className="brand">MoodWave</span><div/></header><main className="screen page-history">
      <HistoryLPView key={`${owner}:${entry}`} owner={owner} month={month} today="2026-12-08" pet="dog" read={readers[owner]}
        onMonthChange={setMonth} onSelect={day => log(`선택:${day}`)} onPlay={(tracks,index,day) => log(`재생:${day}:${index}`)} onOpenEmotion={mood => log(`감정LP:${mood}`)}
        onRewrite={() => log("재기록")} onStart={() => log("새 기록")} onDelete={() => log("삭제 요청")}/>
      <output id="events" className="sr-only">{events.join(",")}</output>
    </main><nav className="bottom-nav"><button>기록</button><button aria-current="page">내역</button><button>미니홈피</button><button>마이</button></nav></div></div></>;
}

function Suite() {
  const [summary,setSummary] = useState("날짜 토글 검증 중"), [width,setWidth] = useState(390), [running,setRunning] = useState(true);
  useEffect(() => {
    let active = true;
    (async () => {
      const results = [], frame = document.getElementById("check-frame");
      const check = (ok,name,viewport) => results.push({ok: !!ok,name,viewport});
      for (const viewport of [320,390,430,1060]) {
        if (!active) return;
        frame.style.width = viewport + "px";
        const loaded = new Promise((resolve, reject) => {
          const timeout = setTimeout(() => reject(new Error("검증 프레임 로드 시간 초과")), 10_000);
          frame.onload = () => {clearTimeout(timeout); resolve();};
        });
        frame.src = "/__ui-check?frame=1";
        await loaded;
        await waitFor(() => frame.contentWindow.previewReady, "검증 화면 준비");
        const doc = frame.contentDocument;
        await doc.fonts.ready;
        const controls = frame.contentWindow.uiTest;
        const action = callback => controls.act(callback);
        const release = (owner, month) => action(async () => controls.releaseRead(owner, month));
        const selected = () => doc.querySelector("#selected-day-lp");
        const clickDay = day => action(async () => [...doc.querySelectorAll(".calendar-day")].find(button => button.querySelector(".calendar-date").textContent === String(day)).click());
        const off = () => !selected() && !doc.querySelector(".calendar-day.selected") && doc.querySelector(".calendar").nextElementSibling?.classList.contains("history-shelf");
        const hasDay = day => selected()?.textContent.includes(`${day} 검증용 저장본`) && !!selected()?.querySelector(".saved-track");
        const empty = () => selected()?.textContent.includes("이날은 아직 새겨진 LP가 없어요.") && !selected()?.querySelector(".saved-track");
        await release("account-a", "2026-12");
        await waitFor(() => !!doc.querySelector(".calendar-day img"), "최초 조회 완료");
        check(off(), "최초 진입 OFF·빈 공간 없음", viewport);
        check(doc.querySelectorAll(".emotion-record").length === 4, "나의 LP 항상 표시", viewport);
        check(doc.documentElement.scrollWidth <= viewport+1, "가로 넘침 없음", viewport);
        await clickDay(8); await waitFor(() => hasDay("2026-12-08"), "오늘 LP 표시");
        check(selected()?.textContent.includes("2026-12-08 검증용 저장본") && !!selected()?.querySelector(".saved-track"), "날짜 터치 시 LP·음악 ON", viewport);
        await clickDay(8); await waitFor(off, "오늘 LP 숨김");
        check(off(), "동일 날짜 재터치 시 LP·음악 OFF", viewport);
        await clickDay(8); await waitFor(() => hasDay("2026-12-08"), "오늘 재선택");
        await clickDay(7); await waitFor(() => hasDay("2026-12-07"), "다른 날짜 표시");
        check(selected()?.textContent.includes("2026-12-07 검증용 저장본") && !selected()?.textContent.includes("2026-12-08 검증용 저장본") && doc.querySelectorAll("#selected-day-lp").length===1, "다른 날짜로 한 개의 LP만 교체", viewport);
        check(doc.querySelector(".calendar-day.selected .calendar-date")?.textContent === "7", "선택일 강조", viewport);
        await clickDay(7); await waitFor(off, "다른 날짜 숨김"); check(off(), "다른 날짜도 재터치 OFF", viewport);
        await clickDay(6); await waitFor(empty, "빈 날짜 안내 표시");
        check(selected()?.textContent.includes("이날은 아직 새겨진 LP가 없어요.") && !selected()?.querySelector(".saved-track"), "기록 없는 날짜 안내", viewport);
        await clickDay(6); await waitFor(off, "빈 날짜 안내 숨김"); check(off(), "빈 날짜 안내도 재터치 OFF", viewport);
        await clickDay(8); await waitFor(() => hasDay("2026-12-08"), "재생할 LP 표시");
        await action(async () => selected().querySelector(".icon.play").click());
        await waitFor(() => doc.getElementById("events").textContent.includes("재생:2026-12-08:0"), "재생 콜백");
        check(doc.getElementById("events").textContent.includes("재생:2026-12-08:0"), "선택일 음악 재생 연결 유지", viewport);
        await action(async () => doc.querySelector(".emotion-record").click());
        await waitFor(() => doc.getElementById("events").textContent.includes("감정LP:good"), "감정 LP 콜백");
        check(doc.getElementById("events").textContent.includes("감정LP:good"), "감정 LP 열기 유지", viewport);
        await action(async () => doc.getElementById("reenter").click());
        await release("account-a", "2026-12"); await waitFor(off, "재진입 후 숨김");
        check(off(), "페이지 재진입 OFF", viewport);
        await action(async () => doc.querySelector('[aria-label="이전 달"]').click());
        await waitFor(off, "월 변경 후 숨김");
        check(off(), "월 변경 OFF", viewport);
        await clickDay(20);
        await waitFor(() => selected()?.textContent.includes("LP판을 불러오고 있어요."), "조회 중 날짜 표시");
        check(selected()?.textContent.includes("LP판을 불러오고 있어요."), "조회 중 날짜 선택 ON", viewport);
        await clickDay(20); await waitFor(off, "조회 중 날짜 숨김");
        await release("account-a", "2026-11");
        check(off(), "늦은 응답이 OFF를 다시 열지 않음", viewport);
        await clickDay(20); await waitFor(() => hasDay("2026-11-20"), "과거 월 LP 표시");
        check(selected()?.textContent.includes("2026-11-20 검증용 저장본"), "과거 월 저장본 ON", viewport);
        await action(async () => doc.querySelector('[aria-label="다음 달"]').click());
        await release("account-a", "2026-12"); await waitFor(off, "현재 월 복귀 후 숨김");
        check(off(), "오늘 자동 선택 없이 OFF 유지", viewport);
        await clickDay(8); await waitFor(() => hasDay("2026-12-08"), "배치를 검사할 LP 표시");
        const calendar=doc.querySelector(".calendar").getBoundingClientRect(), lp=selected().getBoundingClientRect(), shelf=doc.querySelector(".history-shelf").getBoundingClientRect();
        check(calendar.bottom<=lp.top && lp.bottom<=shelf.top, "ON 배치 순서 유지", viewport);
        const main=doc.querySelector("main").getBoundingClientRect();
        check([...doc.querySelectorAll(".calendar-day,.saved-track,.emotion-record")].every(el=>{const rect=el.getBoundingClientRect();return rect.left>=main.left-1&&rect.right<=main.right+1;}), "모바일·데스크톱 요소 잘림 없음", viewport);
        await action(async () => doc.querySelector('[aria-label="이전 달"]').click());
        await clickDay(20);
        await action(async () => doc.getElementById("switch-account").click());
        // 새 계정 조회 이후 이전 계정 응답을 반환해도 이전 내용이 나타나지 않아야 합니다.
        await release("account-b", "2026-11");
        await release("account-a", "2026-11");
        await waitFor(off, "계정 변경 후 숨김");
        check(off(), "계정 변경·늦은 응답 뒤 OFF", viewport);
        await clickDay(20); await waitFor(empty, "새 계정의 빈 날짜 표시");
        check(selected()?.textContent.includes("이날은 아직 새겨진 LP가 없어요.")&&!selected()?.textContent.includes("검증용 저장본"), "다른 사용자 기록 표시 없음", viewport);
      }
      const failed = results.filter(item => !item.ok);
      await fetch("/__ui-results", {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({total:results.length,failed,results})});
      setSummary(`검증 ${results.length}개 / 통과 ${results.length-failed.length}개 / 실패 ${failed.length}개`);
      setRunning(false); frame.style.width="390px"; frame.src="/__ui-check?frame=1";
    })().catch(async error => {
      setSummary(error.stack);setRunning(false);
      await fetch("/__ui-results", {method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({error:String(error.stack),total:0,failed:[]})});
    });
    return () => {active=false;};
  }, []);
  return <div style={{padding:16}}><h1>MoodWave 날짜 ON/OFF 검증</h1><p role="status">{summary}</p>
    <label>너비 <select disabled={running} value={width} onChange={event=>setWidth(Number(event.target.value))}>{[320,390,430,1060].map(w=><option key={w}>{w}</option>)}</select></label>
    <div style={{overflow:"auto",marginTop:12}}><iframe id="check-frame" title="통합 내역 화면" style={{width,height:1000,border:"1px solid #b9a1d9"}}/></div></div>;
}
const isFrame = new URLSearchParams(location.search).has("frame");
const root = createRoot(document.getElementById("root"));
if (isFrame) {
  window.IS_REACT_ACT_ENVIRONMENT = true;
  window.uiTest = {act, releaseRead};
  act(() => root.render(<Preview/>));
} else root.render(<Suite/>);
