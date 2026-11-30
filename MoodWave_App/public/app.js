const app = document.querySelector("#app");
const moods = ["좋음", "무난함", "가라앉음", "예민함"];
const brand = '<div class="mw-brand">MOOD WAVE</div>';
const orbit = '<div class="mw-orbit" aria-hidden="true"><i></i><b></b><em></em></div>';
const state = {page:"splash", token:null, user:null, text:"", record:null, mood:null, tracks:[], index:0, time:0, busy:false};
let recorder, microphone, recordingLimit;

function escape(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[char]);
}
function button(label, action, outline = false) {
  return '<button type="button" class="mw-button ' + (outline ? "mw-outline" : "") + '" data-action="' + escape(action) + '">' + escape(label) + '</button>';
}
function show(page) {
  state.page = page;
  render();
}
function message(text) {
  app.querySelector("[role=alert]").textContent = text;
}
async function api(path, method = "GET", body) {
  const headers = {};
  if (state.token && !["/auth/login","/auth/signup","/audio"].includes(path)) headers.Authorization = "Bearer " + state.token;
  if (body !== undefined) headers["Content-Type"] = body instanceof Blob ? body.type : "application/json";
  const response = await fetch("/api" + path,{method,headers,body:body instanceof Blob ? body : JSON.stringify(body)});
  const data = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    const detail = data?.detail;
    const error = new Error(typeof detail === "string" ? detail : detail?.message || "요청을 처리하지 못했어요. 입력과 서버 상태를 확인해 주세요.");
    Object.assign(error,{status:response.status,detail});
    throw error;
  }
  return data;
}
async function run(task) {
  if (state.busy) return;
  state.busy = true;
  app.setAttribute("aria-busy","true");
  app.querySelectorAll("button").forEach(control => { control.disabled = true; });
  message("");
  try {
    await task();
  } catch (error) {
    if (error.status === 401 && state.token) reset();
    else if (state.page === "loading") show("home");
    message(error.message);
  } finally {
    state.busy = false;
    app.setAttribute("aria-busy","false");
    app.querySelectorAll("button:disabled").forEach(control => { control.disabled = false; });
  }
}
function reset() {
  Object.assign(state,{token:null,user:null,text:"",record:null,mood:null,tracks:[],index:0,time:0,recommended:null,playerRecordId:null});
  show("login");
}
function playbackKey() { return "moodwave-position:" + state.user + ":" + state.playerRecordId; }
function savePosition(position) {
  state.time = position;
  try { localStorage.setItem(playbackKey(),JSON.stringify({song:state.tracks[state.index]?.song_id,time:position})); } catch {}
}
function restorePosition() {
  try {
    const saved = JSON.parse(localStorage.getItem(playbackKey()));
    const index = state.tracks.findIndex(song => song.song_id === saved?.song);
    if (index >= 0) {
      state.index = index;
      state.time = Number.isFinite(saved.time) && saved.time >= 0 ? saved.time : 0;
    }
  } catch {}
}
function render() {
  const page = state.page;
  app.className = "mw-flow" + (["login","signup"].includes(page) ? " mw-pink" : "")
    + (["home","voice","loading"].includes(page) ? " mw-home" : "");
  let markup = "";
  if (page === "splash" || page === "ready") {
    markup = '<section class="mw-splash"><span aria-hidden="true">♫</span>' + brand + orbit +
      (page === "splash" ? '<p role="status">로딩 중</p>' : button("시작하기","login")) + '</section>';
  } else if (page === "login" || page === "signup") {
    const signup = page === "signup";
    markup = brand + orbit + '<form class="mw-account" data-form="auth"><h1>' + (signup ? "회원가입" : "로그인") +
      '</h1><label>아이디<input name="login_id" autocomplete="username" required></label>' +
      '<label>비밀번호<input name="password" type="password" autocomplete="' + (signup ? "new-password" : "current-password") + '" required></label>' +
      (signup ? '<label>비밀번호 확인<input name="confirmation" type="password" autocomplete="new-password" required></label>' : "") +
      '<button class="mw-button" type="submit">' + (signup ? "가입 완료" : "로그인") + '</button></form>' +
      button(signup ? "로그인" : "회원가입",signup ? "login" : "signup",true);
  } else if (page === "home") {
    markup = brand + orbit + '<div class="mw-date mw-glass"><strong>오늘의 이야기</strong></div>' +
      '<form class="mw-glass mw-entry" data-form="journal"><textarea name="text" maxlength="300" required aria-label="오늘의 이야기"></textarea>' +
      '<button class="mw-mic" type="button" data-action="voice" aria-label="음성으로 기록">♩</button>' +
      '<button class="mw-send" type="submit" aria-label="기록 완료">❯</button></form>' +
      (state.tracks.length ? button("오늘의 음악 다시 듣기","player") : "") + button("로그아웃","logout",true);
  } else if (page === "voice") {
    markup = brand + orbit + '<section class="mw-recorder mw-glass"><h1>음성 기록</h1><p>녹음은 최대 10초이며 받아쓰기와 감정 추정을 위해 MoodWave 서버로 전송돼요.</p>' +
      button("녹음 시작","record") + button("글로 돌아가기","home",true) + '</section>';
  } else if (page === "loading") {
    markup = brand + orbit + '<div class="mw-loading mw-glass" role="status">기록을 처리하고 있어요</div>';
  } else if (page === "emotion") {
    const candidates = state.candidates || [];
    markup = '<section class="mw-confirm"><h1>' + (candidates.length ? "오늘 이런 기분이었나요?" : "지금 마음을 선택해 주세요") +
      '</h1>' + orbit + '<div class="mw-grid">' + (candidates.length ? candidates : moods).map(mood => button(mood,"pick:" + mood)).join("") + '</div>' +
      (candidates.length ? button("다른 감정이에요","manual",true) : "") + button("기록으로 돌아가기","home",true) + '</section>';
  } else if (page === "player") {
    const track = state.tracks[state.index];
    markup = '<section class="mw-player">' + button("‹ 기록으로","home",true) + orbit +
      '<div class="mw-player-mood mw-glass"><h1>' + escape(state.mood) + '</h1></div>' +
      '<p class="mw-player-title"><strong>' + escape(track.title) + '</strong> ' + escape(track.artist) + '</p>' +
      (track.url ? '<audio controls preload="metadata" src="' + escape(track.url) + '"></audio>' : '<p>이 곡의 음원 파일이 서버에 등록되어 있지 않아요.</p>') +
      '<div class="mw-controls">' + button("이전 곡","track:" + (state.index - 1)) + button("다음 곡","track:" + (state.index + 1)) + '</div>' +
      '<ol class="mw-queue">' + state.tracks.map((song,index) => '<li><button type="button" data-action="track:' + index + '" ' +
        (index === state.index ? 'aria-current="true"' : "") + '><strong>' + escape(song.title) + '</strong><small>' + escape(song.artist) +
        '</small></button>' + (song.reason ? '<small class="mw-reason">' + escape(song.reason) + '</small>' : "") + '</li>').join("") + '</ol></section>';
  }
  app.innerHTML = markup + '<p class="mw-alert" role="alert"></p>';
  if (page === "home") app.querySelector("textarea").value = state.text;
  if (page === "player") setupPlayer();
}
function setupPlayer() {
  const audio = app.querySelector("audio");
  if (!audio) return;
  audio.addEventListener("loadedmetadata",() => {
    if (Number.isFinite(audio.duration)) audio.currentTime = Math.min(state.time,audio.duration);
  },{once:true});
  audio.addEventListener("pause",() => { if (audio.isConnected) savePosition(audio.currentTime); });
  audio.addEventListener("seeked",() => { if (audio.isConnected) savePosition(audio.currentTime); });
  audio.addEventListener("timeupdate",() => {
    if (audio.isConnected && Math.floor(audio.currentTime) !== Math.floor(state.time)) savePosition(audio.currentTime);
  });
  audio.addEventListener("error",() => message("서버에서 이 곡의 음원을 불러오지 못했어요."));
  audio.addEventListener("ended",() => {
    if (state.tracks[state.index+1]) chooseTrack(state.index+1,true);
    else savePosition(0);
  });
}
function chooseTrack(index, autoplay = false) {
  if (!state.tracks[index] || index === state.index) return;
  state.index = index;
  savePosition(0);
  render();
  if (autoplay) app.querySelector("audio")?.play().catch(() => message("재생 버튼을 눌러 음악을 시작해 주세요."));
}
function setRecord(data) {
  if (!Number.isInteger(data?.record_id) || data.record_id < 1) throw new Error("서버에서 기록 번호를 받지 못했어요.");
  state.record = data;
}
async function saveText(text) {
  state.text = text;
  show("loading");
  setRecord(await api("/records","POST",{text}));
  state.candidates = [];
  show("emotion");
}
async function analyzeVoice(blob) {
  show("loading");
  const data = await api("/records/voice","POST",blob);
  setRecord(data);
  state.text = data.text || "";
  const ranked = moods.filter(mood => Number.isFinite(data.probs?.[mood]))
    .sort((a,b) => data.probs[b] - data.probs[a]);
  state.candidates = ["높음","high"].includes(data.confidence)
    ? [data.emotion].filter(mood => moods.includes(mood))
    : ["중간","medium"].includes(data.confidence) ? ranked.slice(0,2) : [];
  show("emotion");
}
function audioPath(song, entry) {
  const candidate = song.audio_url || entry?.audio_url;
  if (typeof candidate !== "string" || !candidate) return null;
  try {
    const url = new URL(candidate,location.origin);
    return url.pathname.startsWith("/api/audio/") ? url.pathname + url.search : null;
  } catch { return null; }
}
async function fetchTracks(recordId) {
  const lp = await api("/records/" + recordId + "/lp");
  if (!Array.isArray(lp?.songs) || !lp.songs.length) throw new Error("추천곡을 불러올 수 없어요.");
  const catalog = await api("/audio").catch(() => null);
  const audio = new Map((Array.isArray(catalog?.tracks) ? catalog.tracks : [])
    .flatMap(item => [item.audio_id,item.song_id].filter(Boolean).map(id => [String(id),item])));
  return lp.songs.slice().sort((a,b) => a.recommend_order-b.recommend_order).map(song => {
    const entry = audio.get(String(song.audio_id || song.song_id));
    return {...song,title:song.title || entry?.title || song.song_id,artist:song.artist || entry?.artist,
      reason:song.reason,url:audioPath(song,entry)};
  });
}
async function recommend(mood) {
  if (!moods.includes(mood) || !state.record) return;
  const {record_id,draft_version} = state.record;
  if (state.recommended !== record_id + ":" + mood) {
    const result = await api("/recommendations","POST",{record_id,confirmed_emotion:mood,
      ...(draft_version == null ? {} : {draft_version})});
    state.record.draft_version = result?.draft_version ?? draft_version;
    state.recommended = record_id + ":" + mood;
  }
  const tracks = await fetchTracks(record_id);
  Object.assign(state,{mood,tracks,playerRecordId:record_id,index:0,time:0});
  restorePosition();
  show("player");
}
function releaseMicrophone() {
  clearTimeout(recordingLimit);
  microphone?.getTracks().forEach(track => track.stop());
  microphone = null;
}
async function startRecording() {
  const control = app.querySelector('[data-action="record"]');
  try {
    if (!navigator.mediaDevices || !window.MediaRecorder || !MediaRecorder.isTypeSupported("audio/webm")) {
      throw new Error("Chrome이나 Edge에서 음성 기록을 열어 주세요.");
    }
    app.querySelectorAll("button").forEach(button => { button.disabled = true; });
    microphone = await navigator.mediaDevices.getUserMedia({audio:true});
    recorder = new MediaRecorder(microphone,{mimeType:"audio/webm"});
    const chunks = [];
    recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
    recorder.onerror = () => { releaseMicrophone(); show("voice"); message("녹음을 완료할 수 없어요."); };
    recorder.onstop = () => {
      releaseMicrophone();
      if (!chunks.length) { show("voice"); message("녹음된 내용이 없어요."); return; }
      run(() => analyzeVoice(new Blob(chunks,{type:"audio/webm"})));
    };
    recorder.start();
    control.dataset.action = "stop";
    control.textContent = "녹음 끝내기";
    control.disabled = false;
    recordingLimit = setTimeout(stopRecording,10000);
  } catch (error) {
    releaseMicrophone();
    show("voice");
    message(error.name === "NotAllowedError" ? "마이크 사용을 허용해 주세요." : error.message);
  }
}
function stopRecording() { if (recorder?.state === "recording") recorder.stop(); }
app.addEventListener("submit",event => {
  event.preventDefault();
  const form = event.target;
  const fields = new FormData(form);
  if (form.dataset.form === "journal") {
    const text = fields.get("text").trim();
    if (text) run(() => saveText(text));
    else message("오늘의 이야기를 입력해 주세요.");
    return;
  }
  const signup = state.page === "signup";
  const password = fields.get("password");
  if (signup && password !== fields.get("confirmation")) { message("비밀번호 확인이 일치하지 않아요."); return; }
  run(async () => {
    const data = await api(signup ? "/auth/signup" : "/auth/login","POST",{login_id:fields.get("login_id").trim(),password});
    if (!data?.token || !data.login_id) throw new Error("서버에서 로그인 세션을 받지 못했어요.");
    Object.assign(state,{token:data.token,user:data.login_id});
    show("home");
  });
});
app.addEventListener("click",event => {
  const control = event.target.closest("[data-action]");
  if (!control || state.busy) return;
  const [action,value] = control.dataset.action.split(":");
  if (action === "pick") run(() => recommend(value));
  else if (action === "manual") { state.candidates = []; show("emotion"); }
  else if (action === "record") startRecording();
  else if (action === "stop") stopRecording();
  else if (action === "track") chooseTrack(Number(value));
  else if (action === "logout") run(async () => { await api("/auth/logout","POST"); reset(); });
  else if (["login","signup","voice","home","player"].includes(action)) {
    const audio = app.querySelector("audio");
    if (audio) { savePosition(audio.currentTime); audio.pause(); }
    show(action);
  }
});
render();
setTimeout(() => show("ready"),600);

