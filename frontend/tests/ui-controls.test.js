import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {after, before, test} from "node:test";
import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {createServer} from "vite";
import {NICKNAMES, QUESTIONS, QUESTION_ORDER, scoreTaste, typeCode} from "../src/taste.js";

let server, ui, artwork;
before(async () => {
  server = await createServer({appType: "custom", optimizeDeps: {noDiscovery: true, include: []},
    server: {middlewareMode: true, watch: null, ws: false}});
  ui = await server.ssrLoadModule("/src/App.jsx");
  artwork = await server.ssrLoadModule("/src/tasteArtwork.jsx");
});
after(async () => { await server?.close(); });
const html = (component, props) => renderToStaticMarkup(React.createElement(component, props));

test("높은 확신 화면은 설명 없이 감정 이름·이미지를 유지하고 확인·직접 선택 동작을 연결한다", () => {
  for (const [mood, label] of [["good", "좋음"], ["steady", "무난함"], ["low", "가라앉음"], ["tender", "예민함"]]) {
    const confirmed = [];
    let manual = 0;
    const view = ui.EmotionConfirmation({mood, onConfirm: value => confirmed.push(value), onManual: () => manual++});
    const markup = renderToStaticMarkup(view);
    assert.ok(markup.includes("오늘 이런 기분이었나요?"));
    assert.ok(markup.includes(label));
    assert.ok(markup.includes(`mood-px-lg-${mood}.webp`), "감정 아이콘은 픽셀 격자 그림(큰 자리는 40칸)");
    assert.ok(!markup.includes("시제품이 짐작한 감정"));
    assert.ok(!markup.includes("Claude API") && !markup.includes("Anthropic"));
    const actions = React.Children.toArray(view.props.children).find(child => child.props.className === "actions");
    const [confirmButton, manualButton] = React.Children.toArray(actions.props.children);
    confirmButton.props.onClick();
    manualButton.props.onClick();
    assert.deepEqual(confirmed, [mood]);
    assert.equal(manual, 1);
  }
});

test("가입 설명을 제거해도 아이디·비밀번호 길이 안내와 가입 폼은 유지된다", () => {
  const previousLocation = globalThis.location;
  globalThis.location = {hash: "#/signup"};
  try {
    const markup = html(ui.Auth, {mode: "signup"});
    assert.ok(!markup.includes("진행자가 알려 준"));
    assert.ok(!markup.includes("비밀번호는 원문으로 저장하지 않아요"));
    assert.ok(markup.includes("영문 대·소문자와 숫자 4~20자"));
    assert.ok(markup.includes("비밀번호는 8~64자로 입력해 주세요"));
    assert.ok(markup.includes("가입하기"));
    assert.ok(html(ui.Auth, {mode: "login"}).includes("가입한 아이디와 비밀번호를 입력해요"));
  } finally { globalThis.location = previousLocation; }
});

test("전송 아이콘은 빈 글·저장 중 제출을 막고 기존 완료 콜백에 원문을 전달한다", () => {
  const completed = [];
  let prevented = 0;
  for (const [value, busy] of [["  ", false], ["오늘의 기록", true], [" 오늘의 기록 ", false]]) {
    const form = ui.RecordComposer({value, busy, onComplete: text => completed.push(text)});
    form.props.onSubmit({preventDefault: () => prevented++});
    const markup = renderToStaticMarkup(form);
    assert.ok(markup.includes('type="submit"'));
    assert.match(markup, /maxlength="300"/i);
    assert.ok(markup.includes('aria-label="음성으로 기록"'));
    assert.equal(/class="icon action-icon record-send"[^>]*disabled/.test(markup), busy || !value.trim());
    const surface = React.Children.toArray(form.props.children)[0];
    const [field, tools] = React.Children.toArray(surface.props.children);
    const input = React.Children.toArray(field.props.children)[1];
    const mic = React.Children.toArray(input.props.children)[1];
    const send = React.Children.toArray(tools.props.children)[1];
    assert.equal(mic.props.name, "mic");
    assert.equal(mic.props.type, undefined); // IconAction의 기본값인 일반 버튼
    assert.equal(mic.props.disabled, busy);
    assert.equal(send.props.name, "send");
    assert.equal(send.props.type, "submit");
  }
  assert.equal(prevented, 3);
  assert.deepEqual(completed, [" 오늘의 기록 "]);
});

const track = {id: "server:custom_test", title: "검증용 곡", artist: "검증용 가수", reason: "숨길 설명"};
test("기록 입력의 추가 동작이 없으면 빈 여백을 만들지 않고, 재기록 복귀 동작은 유지한다", () => {
  for (const children of [undefined, null, false]) {
    assert.ok(!html(ui.RecordComposer, {value: "", children}).includes('class="actions"'));
  }
  let returned = false;
  const back = React.createElement("button", {onClick: () => { returned = true; }}, "오늘의 LP판으로 돌아가기");
  const form = ui.RecordComposer({value: "", children: back});
  const actions = React.Children.toArray(form.props.children).find(child => child.props.className === "actions");
  actions.props.children.props.onClick();
  assert.equal(returned, true);
  assert.ok(renderToStaticMarkup(form).includes("오늘의 LP판으로 돌아가기"));
});
test("추천은 가수명과 공통 하트를 표시하고 곡별 좋아요·재생 콜백을 유지한다", () => {
  let likes = 0;
  const button = ui.LikeButton({track, liked: true, onClick: () => likes++});
  button.props.onClick();
  assert.equal(likes, 1);
  assert.equal(button.props["aria-pressed"], true);
  assert.ok(renderToStaticMarkup(button).includes('fill="currentColor"'));
  assert.ok(html(ui.LikeButton, {track}).includes('fill="none"'));
  const cards = html(ui.RecommendationCards, {items: [track], states: {}, onLike: () => {}, onPlay: () => {}});
  assert.ok(cards.includes(track.artist));
  assert.ok(cards.includes('class="icon track-like '));
  assert.ok(!cards.includes(track.reason));
  assert.ok(!cards.includes('class="cover') && !cards.includes("cover-"), "오늘의 추천 음악 카드에는 앨범 커버가 없다");
});

test("삭제된 반응 화면 주소는 추천 화면으로 연결하고 기존 화면 경로는 유지한다", () => {
  for (const hash of ["#/react", "#react", "#/react?from=old"]) assert.equal(ui.pageFromHash(hash), "recommend");
  for (const page of ["recommend", "player", "engrave", "today"]) assert.equal(ui.pageFromHash("#/" + page), page);
  assert.equal(ui.pageFromHash("#/unknown"), "start");
  assert.equal(ui.ReviewRows, undefined);
});

test("나의 LP 주소는 내역과 다른 나의 LP 화면으로 연결한다", () => {
  for (const hash of ["#/my-lp", "#my-lp", "#/my-lp?from=old"]) assert.equal(ui.pageFromHash(hash), "my-lp");
  assert.equal(ui.pageFromHash("#/history"), "history");
  assert.equal(ui.pageFromHash("#/emotion-lp"), "emotion-lp");
});

const historyTrack = {id: "server:custom_history", title: "실제 저장곡", artist: "실제 저장 가수", audioUrl: "/api/audio/custom_history"};
const historyRecord = day => ({recordId: 7, day, mood: "good", input: `${day} 일기`, queue: [historyTrack], trackIds: [historyTrack.id],
  tracks: {[historyTrack.id]: {liked: true, engraved: true, completed: true}}});

test("OFF에서는 날짜별 LP·음악·안내 공간을 만들지 않고 캘린더만 유지한다(나의 LP는 다른 화면)", () => {
  for (const status of ["ready", "loading", "error"]) {
    const markup = html(ui.HistoryLPContent, {month: "2026-12", records: [historyRecord("2026-12-08")], selected: "", today: "2026-12-08", pet: "dog", status});
    assert.ok(markup.includes('class="calendar"'));
    assert.ok(!markup.includes("my-lp-shelf") && !markup.includes('class="emotion-record"'), "내역에는 나의 LP 선반 없음");
    for (const text of ['id="selected-day-lp"', "오늘의 LP판", "오늘의 추천 음악", "날짜를 선택해 주세요.", historyTrack.title]) assert.ok(!markup.includes(text));
    assert.ok(!markup.includes('calendar-day selected'));
  }
  const initial = html(ui.HistoryLPView, {owner: "eval01", month: "2026-12", today: "2026-12-08"});
  assert.ok(!initial.includes('id="selected-day-lp"'));
});

test("내역은 캘린더·선택일 LP 순서이며 날짜를 바꾸면 그날 저장본만 표시한다", () => {
  const records = [historyRecord("2026-12-08"), historyRecord("2026-12-07")];
  for (const selected of ["2026-12-08", "2026-12-07"]) {
    const markup = html(ui.HistoryLPContent, {month: "2026-12", records, selected, today: "2026-12-08", pet: "dog"});
    assert.equal((markup.match(/<h1/g) || []).length, 1);
    assert.ok(markup.includes(selected + " 일기"));
    assert.ok(!markup.includes(records.find(record => record.day !== selected).input));
    assert.ok(markup.includes(historyTrack.title) && markup.includes(historyTrack.artist));
    assert.ok(markup.indexOf('class="calendar"') < markup.indexOf('id="selected-day-lp"'));
    assert.ok(markup.includes('selected" aria-pressed="true"'));
    assert.ok(!markup.includes('class="emotion-record"'));
  }
});

test("기록 없는 날짜·조회 실패·로딩 때 이전 일기와 LP를 잘못 표시하지 않는다", () => {
  const props = {month: "2026-12", records: [historyRecord("2026-12-07")], selected: "2026-12-06", today: "2026-12-08", pet: "dog"};
  const empty = html(ui.HistoryLPContent, props);
  assert.ok(empty.includes("이날은 아직 LP에 담은 기록이 없어요."));
  assert.ok(!empty.includes(historyTrack.title) && !empty.includes("2026-12-07 일기"));
  for (const status of ["loading", "error"]) {
    const markup = html(ui.HistoryLPContent, {...props, selected: "2026-12-07", status});
    assert.ok(!markup.includes("2026-12-07 일기"));
    assert.ok(!markup.includes(historyTrack.title));
    assert.ok(markup.includes(status === "loading" ? "LP판을 불러오고 있어요." : "다시 불러오기"));
  }
});

test("공통 날짜별 LP는 재생 시 선택일을 전달하고 감정별 LP의 기존 열기 동작을 유지한다", () => {
  let played;
  const record = historyRecord("2026-12-07");
  const tree = ui.DailyLP({record, day: record.day, today: "2026-12-08", onPlay: (...args) => played = args});
  function find(element, type) {
    for (const child of React.Children.toArray(element?.props?.children)) {
      if (child.type === type) return child;
      const nested = find(child, type);
      if (nested) return nested;
    }
  }
  const saved = find(tree, ui.SavedTracks);
  saved.props.onPlay([historyTrack], 0);
  assert.deepEqual(played, [[historyTrack], 0, record.day]);
  let opened;
  const shelf = ui.EmotionShelf({onOpen: mood => opened = mood});
  const firstRow = React.Children.toArray(shelf.props.children)[0];
  const grid = React.Children.toArray(firstRow.props.children)[0];
  React.Children.toArray(grid.props.children)[0].props.onClick();
  assert.equal(opened, "good");
});

test("나의 LP 화면은 내역과 따로, 제목과 감정별 LP 네 장만 보여 준다", () => {
  const markup = html(ui.MyLPPage, {onOpen: () => {}});
  assert.match(markup, /<h1[^>]*>나의 LP<\/h1>/);
  assert.equal((markup.match(/class="emotion-record"/g) || []).length, 4);
  assert.equal((markup.match(/class="shelf-board"/g) || []).length, 2, "선반 두 칸에 두 장씩");
  assert.ok(!markup.includes('class="calendar"') && !markup.includes("날짜별 기록"));
});

test("오늘의 LP에서 좋아요·새김 표시는 숨겨도 원본 반응 데이터는 유지한다", () => {
  const record = {queue: [track], trackIds: [track.id], tracks: {[track.id]: {liked: true, engraved: true}}};
  const before = JSON.stringify(record);
  const markup = html(ui.SavedTracks, {record, hideReactionLabels: true});
  assert.ok(markup.includes(track.title) && markup.includes(track.artist));
  assert.ok(!markup.includes("좋아요") && !markup.includes("LP에 담음") && !markup.includes("반응 없음"));
  assert.ok(html(ui.SavedTracks, {record}).includes('class="saved-heart"'));
  assert.equal(JSON.stringify(record), before);
});

test("내역의 추천 음악은 좋아요한 곡만 가수 옆 하트로 표시하고 재생과 완청을 유지한다", () => {
  const record = historyRecord("2026-12-07");
  const markup = html(ui.DailyLP, {record, day: record.day, today: "2026-12-08"});
  assert.ok(markup.includes("그날의 추천 음악"));
  assert.ok(markup.includes(`<small>${historyTrack.artist}<span class="saved-heart"`));
  assert.ok(markup.includes('fill="currentColor"') && markup.includes("좋아요한 곡"));
  assert.ok(markup.includes("<small>완청</small>"));
  for (const label of ["<small>좋아요", "LP에 담음", "반응 없음"]) assert.ok(!markup.includes(label));
  assert.ok(html(ui.DailyLP, {record, day: record.day, today: record.day, embedded: true}).includes('class="saved-heart"'), "내역에서 오늘을 선택해도 하트 표시");
  record.tracks[historyTrack.id].liked = false;
  assert.ok(!html(ui.SavedTracks, {record}).includes("saved-heart"), "LP에 담았어도 좋아요가 없으면 하트 없음");
  record.tracks[historyTrack.id].liked = true;
  record.queue = [{...historyTrack, artist: ""}];
  assert.ok(html(ui.SavedTracks, {record}).includes('<small><span class="saved-heart alone"'));
  let played;
  const tree = ui.SavedTracks({record, onPlay: (...args) => played = args});
  const row = React.Children.toArray(tree.props.children)[0];
  React.Children.toArray(row.props.children).find(child => child.type === "button").props.onClick();
  assert.deepEqual(played, [[record.queue[0]], 0]);
});

test("마이페이지에는 '이 브라우저의 기록'·'시연 메뉴 보기' 칸이 없다", () => {
  const source = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
  for (const text of ["<h2>이 브라우저의 기록</h2>", "로컬 기록 모두 지우기", "시연 메뉴 보기", "테스트 시나리오"]) assert.ok(!source.includes(text), text);
});

test("앨범 커버 부품은 없다(추천 카드·월간 음악 취향 모두 커버 없이)", () => {
  assert.equal(ui.Cover, undefined);
  const source = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
  assert.ok(!source.includes("<Cover") && !source.includes("}cover-"), "앨범 커버(images/cover-*.webp)를 쓰지 않는다");
});

test("오늘·그날의 추천 음악 목록에는 앨범 커버를 보여 주지 않는다", () => {
  const record = {queue: [track], trackIds: [track.id], tracks: {}};
  const markup = html(ui.SavedTracks, {record});
  assert.ok(markup.includes(track.title) && !markup.includes('class="cover') && !markup.includes("cover-"));
});

test("12문항은 표시 순서가 바뀌어도 원래 문항의 이미지 키를 사용하며 현재 이미지는 없다", () => {
  assert.equal(Object.keys(artwork.QUESTION_ARTWORK).length, 12);
  for (const [position, index] of QUESTION_ORDER.entries()) {
    const view = ui.TasteQuestion({questionIndex: index, position, onAnswer: () => {}});
    const image = React.Children.toArray(view.props.children).find(child => child.type === artwork.TasteArtwork);
    assert.equal(image.key, ".$" + artwork.questionArtworkKey(index));
    assert.equal(image.props.artwork, artwork.QUESTION_ARTWORK[artwork.questionArtworkKey(index)]);
    const markup = renderToStaticMarkup(view);
    assert.ok(markup.includes(QUESTIONS[index].text));
    assert.ok(!markup.includes('class="taste-artwork"'));
  }
});

test("16가지 결과 카드는 내 캐릭터의 유형 그림을 보여 주고, 캐릭터마다 그림이 다르다", () => {
  const seen = new Set();
  for (let mask = 0; mask < 16; mask++) {
    const answers = QUESTIONS.map((_, index) => mask & (1 << Math.floor(index / 3)) ? "나" : "가");
    const taste = {sides: scoreTaste(answers)}, code = typeCode(taste.sides);
    seen.add(code);
    for (const pet of ["dog", "cat", "hamster"]) {
      const markup = html(ui.TasteCard, {taste, pet});
      assert.ok(markup.includes(NICKNAMES[code]));
      assert.ok(!markup.includes("당신은"));
      assert.ok(markup.includes(`src="/images/taste/${pet}/`), `${code} ${pet}`);
      assert.ok(markup.includes('class="taste-artwork taste-type-art"'));
    }
  }
  assert.equal(seen.size, 16);
  assert.ok(html(ui.TasteCard, {taste: {sides: scoreTaste(QUESTIONS.map(() => "가"))}}).includes("/images/taste/dog/18.png"), "캐릭터가 없으면 강아지");
  assert.equal(html(artwork.TasteArtwork, {}), "");
  assert.equal(html(artwork.TasteArtwork, {artwork: {src: null}}), "");
});

test("픽셀 아이콘은 10×10칸 그림을 요청 크기에 가장 가까운 정수배(2·3·4배)로 보여 준다", () => {
  for (const [size, px] of [[16, 20], [22, 20], [26, 30], [32, 30], [38, 40]]) {
    const markup = html(ui.IconAction, {name: "play", label: "재생", size});
    assert.ok(markup.includes("icon-px-play.webp"), `${size}`);
    assert.ok(markup.includes(`width="${px}"`) && markup.includes(`--px-size:calc(${px}*var(--pu))`), `${size} → ${px}`);
  }
});

test("감정 아이콘: 큰 자리(36px)는 40×40칸 그림을 1배 40px로, 작은 자리는 20×20칸 그림 1배", () => {
  const big = renderToStaticMarkup(ui.EmotionConfirmation({mood: "tender", onConfirm() {}, onManual() {}}));
  assert.ok(big.includes("mood-px-lg-tender.webp"), "큰 자리는 40칸 그림");
  assert.ok(big.includes('width="40"') && big.includes("--px-size:calc(40*var(--pu))"), "36 → 40");
  const small = html(ui.TasteCard, {taste: {sides: {"가라앉음": "머무름", "예민함": "발산", "좋음": "증폭", "무난함": "전환"}, answers: [], takenAt: "2026-12-01T10:00:00+09:00"}, onRetake() {}});
  assert.ok(small.includes("mood-px-low.webp") && !small.includes("mood-px-lg-"), "작은 자리(20px)는 20칸 그림");
  assert.ok(small.includes('width="20"') && small.includes("--px-size:calc(20*var(--pu))"));
});

test("LP 그림: 감정 화면은 하트 LP(두근거림), 음악 감상은 원래 레코드판(회전)", () => {
  const confirm = renderToStaticMarkup(ui.EmotionConfirmation({mood: "good", onConfirm() {}, onManual() {}}));
  assert.ok(confirm.includes("/lp.webp") && !confirm.includes("lp-vinyl"), "감정 확인은 하트 LP");
  const player = html(ui.Player, {queue: [{id: "t1", title: "곡", artist: "가수", cover: "dusk"}], index: 0, onIndex() {}, onAction() {}, onRecommend() {}});
  assert.ok(player.includes("lp-vinyl.webp") && player.includes("lp-vinyl"), "음악 감상은 원래 레코드판");
});

test("감정 LP: 내가 담은 곡은 '내가 새긴 곡' 글자 대신 가수 옆 하트", () => {
  const mine = html(ui.EmotionTrack, {track: {slot: 1, id: "deam_200", title: "담은 곡", artist: "가수", cover: "dusk", engraved: true}, onPlay() {}});
  assert.ok(mine.includes("engraved-heart") && mine.includes("내가 담은 곡"), "하트와 화면 읽기용 이름");
  assert.ok(!mine.includes("새긴") && mine.includes("<strong>담은 곡</strong>"), "제목 줄에는 제목만");
  assert.ok(mine.includes('<small>가수<span class="engraved-heart"'), "하트는 가수 이름 바로 뒤");
  const noArtist = html(ui.EmotionTrack, {track: {slot: 3, id: "deam_201", title: "가수 없는 곡", artist: "", cover: "dusk", engraved: true}, onPlay() {}});
  assert.ok(noArtist.includes('<small><span class="engraved-heart alone"') && !noArtist.includes("대표곡"), "가수가 없으면 하트만(왼쪽 여백 없이)");
  assert.ok(mine.includes('<span class="sr-only"> 내가 담은 곡</span>'), "화면 읽기에서 가수 이름과 붙어 읽히지 않게 띄어 씀");
  const pick = html(ui.EmotionTrack, {track: {slot: 2, id: "custom_163", title: "대표", artist: "", cover: "dusk", engraved: false}, onPlay() {}});
  assert.ok(!pick.includes("engraved-heart") && pick.includes("<small>대표곡</small>"), "담지 않은 곡은 하트 없음");
});
