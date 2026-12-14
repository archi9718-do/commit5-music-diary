import React, {useEffect, useRef, useState} from "react";
import AudioLibrary from "./AudioLibrary.jsx";
import Minihome, {MinihomeReward} from "./Minihome.jsx";
import Home, {ArtChain} from "./Home.jsx";
import Start, {Sky} from "./Start.jsx";
import {TasteArtwork, QUESTION_ARTWORK, questionArtworkKey} from "./tasteArtwork.jsx";
import {getEmotionType} from "./tasteTypes.js";
import {MOODS, moodInfo, classify, getTrack, RESPONSES, NO_MOOD_RESPONSE, hasCompletedPlayback, nextTrackState, localDay, shiftMonth, monthLabel, dateLabel, forMonth, calendarWeeks, PETS, petOf, monthlyMood, monthlyMusic, makeRecord, dayType} from "./domain.js";
import {request, moodId, analysisResult, lpTracks, lpStates, songState, applyReasons, reasonsAction, uncertainTranscript, isRiskError, loadDraftRecommendation, setSession, savedSession, logout, historyRecords, tasteFromServer, trackAudioSource, checkSessionAfterAudioError, emotionLPTracks} from "./api.js";
import {createPetSaver} from "./pet.js";
import {selectedHistoryDay, toggleHistoryDay, watchHistoryMonth} from "./historyLP.js";
import {claimTab, clearAppData, readTabData as read, writeTabData as write} from "./account.js";
import {COMMENT_MAX, METHODS, SCALE, surveyBody, visibleQuestions} from "./survey.js";
import {NICKNAMES, QUESTIONS, QUESTION_ORDER, TASTE_KEY, parseTaste, scoreTaste, sideCopy, tasteSideFor, typeCode} from "./taste.js";
import {isStaleDraft, finishListeningForLP, moodDestination, queueCompletion, readPendingLP, retryCompletions, runAfterReactions, saveMoodAnswer, writePendingLP} from "./postListening.js";

const PAGES={
  start:["시작","시작"],
  minihome:["미니홈피","나의 기록"],
  "audio-library":["등록 음원","음악 감상"],
  login:["로그인","시작"], signup:["회원가입","시작"],
  record:["오늘의 기록","감정 기록"], consent:["음성 녹음 동의","감정 기록"], voice:["음성 녹음","감정 기록"],
  loading:["감정 분석 중","감정 확인"], high:["오늘 이런 기분이었나요?","감정 확인"], medium:["어느 쪽에 더 가까울까요?","감정 확인"],
  low:["어떤 감정에 가까운가요?","감정 확인"], manual:["지금 마음을 직접 골라주세요","감정 확인"],
  recommend:["오늘의 추천 음악","음악 감상"], player:["음악 감상","음악 감상"], replay:["음악 감상","LP 기록"], "my-lp":["나의 LP","LP 기록"], "emotion-lp":["감정별 LP","LP 기록"], complete:["감상 완료","음악 감상"],
  engrave:["LP에 담을 곡 고르기","LP 기록"], engraved:["LP에 담기 완료","LP 기록"], today:["오늘의 LP판","LP 기록"], history:["날짜별 기록","LP 기록"],
  me:["마이페이지","나의 기록"], "monthly-mood":["월간 감정 분석","나의 기록"], "monthly-music":["월간 음악 취향","나의 기록"], daytype:["Day Type","나의 기록"],
  heard:["이렇게 들었어요","감정 확인"], survey:["평가 설문","나의 기록"], withdraw:["회원 탈퇴","나의 기록"],
  "taste-welcome":["취향 조사","감정 확인"], "taste-offer":["취향 유형 검사","감정 확인"], "taste-quiz":["취향 유형 검사","감정 확인"], "taste-result":["나의 취향 유형","감정 확인"],
  failure:["감정을 분석하지 못했어요","예외 및 안내"], risk:["도움을 받을 수 있어요","예외 및 안내"], error:["문제가 발생했어요","예외 및 안내"],
};
const PUBLIC_PAGES=["start","login","signup"]; // 로그인 없이 볼 수 있는 화면 (등록 음원은 상용 곡이라 로그인 필요)
// 하단바: 메인(홈, #/start)과 로그인 전·위기 안내 화면을 뺀 기능 화면에서만 보여 줌. 나의 LP와 내역은 서로 다른 칸
const TABS=[["record","기록","pencil"],["my-lp","나의 LP","disc"],["history","내역","list"],["minihome","미니홈피","home"]];
const NO_TAB_PAGES=["start","login","signup","risk","audio-library"];
const showsTabs=(page,loggedIn)=>loggedIn&&!NO_TAB_PAGES.includes(page);
// 하단바에서 강조할 칸. 나의 LP·감정별 LP(와 거기서 연 다시 듣기)는 나의 LP, 내역(과 거기서 연 다시 듣기)은 내역,
// 마이페이지 계열은 강조할 칸 없음, 나머지 기록 흐름은 기록
const activeTab=(page,replayOrigin)=>page==="my-lp"||page==="emotion-lp"||(page==="replay"&&replayOrigin==="my-lp")?"my-lp"
  :page==="history"||(page==="replay"&&replayOrigin==="history")?"history"
  :page==="minihome"?"minihome":PAGES[page]?.[1]==="나의 기록"?null:"record";
const STORE="moodwave.mvp.records.v1";
const MAX_RECORDING_SECONDS=10;
const DAY_NAMES={"가라앉음":"가라앉은 날","예민함":"예민한 날","좋음":"좋은 날","무난함":"무난한 날"};
// 결과 그림은 내 캐릭터(강아지·고양이·햄스터)마다 다름. 유형↔그림 매핑은 tasteTypes.js
function TasteCard({taste,pet="dog"}){
  const type=getEmotionType(typeCode(taste.sides),pet);
  return <div className="surface center taste-card"><TasteArtwork key={type.image} artwork={{src:type.image,alt:type.alt}} className="taste-artwork taste-type-art"/><h2>"{NICKNAMES[typeCode(taste.sides)]}"</h2>
    <ul className="taste-lines">{Object.entries(taste.sides).map(([emotion,side])=><li key={emotion}><span><MoodIcon id={MOODS.find(m=>m.label===emotion)?.id} size={20}/>{DAY_NAMES[emotion]}</span><span>▸ {sideCopy(emotion,side)}</span></li>)}</ul></div>;
}
// 마이페이지 "나를 돌아보기": 이달의 마음(감정 막대) · 이달의 음악 · 나의 감성 유형(감정별 듣는 음악)
// "가라앉음"은 좁은 칸에서만 가운데(가라/앉음)에서 두 줄로 나눔
const REVIEW_MOOD_SHORT={good:"좋음",steady:"무난",low:<>가라<wbr/>앉음</>,tender:"예민"};
const REVIEW_WHEN={"좋음":"좋을 때","무난함":"무난할 때","가라앉음":"가라앉을 때","예민함":"예민할 때"};
const REVIEW_SIDE_MUSIC={"위로":"밝아지는 음악","머무름":"잔잔한 음악","진정":"차분한 음악","발산":"강렬한 음악","유지":"밝은 음악","증폭":"신나는 음악","잔잔":"편안한 음악","전환":"활기찬 음악"};
// 예민함은 쪽과 상관없이 분노·불안 곡을 골고루 추천하므로(taste.js EMOTION_COPY) 쪽 이름 대신 이 문구
const reviewMusicFor=(emotion,side)=>emotion==="예민함"?"골고루 듣는 음악":REVIEW_SIDE_MUSIC[side];
function ReviewMe({records,month,pet,onOpen}){
  const stats=monthlyMood(forMonth(records,month)),max=Math.max(1,...stats.map(s=>s.count)),total=stats.reduce((n,s)=>n+s.count,0);
  const taste=parseTaste(read(TASTE_KEY,null)),code=taste&&typeCode(taste.sides),type=code&&getEmotionType(code,pet);
  return <section className="surface review" aria-labelledby="review-title">
    <div className="review-head"><h2 id="review-title">나를 돌아보기</h2><span>{monthLabel(month)}</span></div>
    <div className="review-cards">
      <button type="button" className="review-card review-mood" onClick={()=>onOpen("monthly-mood")}>
        <strong className="review-card-title">이달의 마음</strong>
        <span className="review-bars" role="img" aria-label={total?stats.map(s=>`${s.label} ${s.count}일`).join(", "):"이번 달 감정 기록 없음"}>
          {stats.map(s=><span key={s.id} className={`review-bar is-${s.id}`}><span className="review-bar-track"><i className={s.count?"":"is-empty"} style={{height:`${s.count?Math.max(8,s.count/max*100):8}%`}}/></span><small>{REVIEW_MOOD_SHORT[s.id]}</small></span>)}
        </span>
        {!total&&<small className="review-note">이번 달 기록이 아직 없어요</small>}
        <span className="review-link">감정 돌아보기<Icon name="next" size={20}/></span>
      </button>
      <button type="button" className="review-card review-music" onClick={()=>onOpen("monthly-music")}>
        <strong className="review-card-title">이달의 음악</strong>
        <img className="review-music-art" src={`${IMG}me-music-art.webp`} width="103" height="70" alt="" aria-hidden="true" draggable="false"/>
        <span className="review-link">음악 돌아보기<Icon name="next" size={20}/></span>
      </button>
    </div>
    <div className="review-type">
      <div className="review-type-head">
        <span className="review-avatar">{type?.image?<img src={type.image} alt="" aria-hidden="true" draggable="false"/>:<PetFace pet={pet} mood="good"/>}</span>
        <div><small>나의 감성 유형</small><strong>{code?NICKNAMES[code]:"아직 검사 전이에요"}</strong>{!taste&&<p>검사하면 기분별 음악 취향을 알려 줘요</p>}</div>
      </div>
      {taste&&<ul className="review-tiles">{MOODS.map(m=><li key={m.id} className={`is-${m.id}`}>
        <span><img src={`${IMG}me-mood-${m.id}.webp`} width="26" height="26" alt="" aria-hidden="true" draggable="false"/>{REVIEW_WHEN[m.label]}</span>
        <strong>{reviewMusicFor(m.label,taste.sides[m.label])}</strong></li>)}</ul>}
      <button type="button" className="review-type-more" onClick={()=>onOpen("daytype")}>{taste?"나의 감성 유형 자세히 보기":"감성 유형 검사하러 가기"}<Icon name="next" size={20}/></button>
    </div>
  </section>;
}
function pageFromHash(hash){
  const key=hash.replace(/^#\/?/,"").split("?")[0];
  // 이전 링크는 추천 화면으로 넘기되, 삭제한 화면은 등록하지 않습니다.
  if(key==="react")return "recommend";
  return Object.hasOwn(PAGES,key)?key:"start";
}
const route=()=>pageFromHash(location.hash);
const fresh=()=>({input:"",mood:null,mode:"text",response:"",askMood:false,tracks:{},engrave:[],queue:[],recordId:null,replacing:false,saved:false});
const emptyResult={kind:"low",candidates:[]};
const savedTrack=(record,id)=>record?.queue?.find(track=>track.id===id)??getTrack(id);

// 픽셀 아이콘 이미지(public/images/icon-<이름>.webp)가 있으면 그것을, 없으면 아래 선 아이콘을 그림
const PIXEL_ICONS=new Set(["pencil","list","disc","user","mic","play","pause","rewind","forward","back","next","note","check","shield","arrow","home"]);
// 픽셀 아이콘은 10×10칸 그림(icon-px-<이름>.webp)을 요청 크기에 가장 가까운 정수배(2배 20px·3배 30px·4배 40px, --pu 단위)로
// 또렷하게 보여 줍니다. 그 그림이 없으면 예전 그림(icon-<이름>.webp), 그것도 없으면 선 아이콘
const pxScale=(size,grid)=>Math.max(2,Math.round(size/grid));
function Icon({name,size=19,fill,className="",style,...props}){
  const file=name==="heart"?(fill&&fill!=="none"?"heart-filled":"heart"):name==="prev"?"next":PIXEL_ICONS.has(name)?name:null;
  const [failed,setFailed]=useState(null); // {file,stage} 실패한 파일만 기억해, 재생↔일시정지처럼 바뀌면 다시 시도
  const stage=failed?.file===file?failed.stage:0;
  const flip=name==="prev"?{transform:"scaleX(-1)"}:null;
  if(file&&stage===0){
    const k=pxScale(size,10);
    return <img className={`px-icon px-grid ${className}`.trim()} src={`${IMG}icon-px-${file}.webp`} width={k*10} height={k*10} alt="" aria-hidden="true" draggable="false"
      onError={()=>setFailed({file,stage:1})} {...props} style={{"--px-size":`calc(${k*10}*var(--pu))`,...flip,...style}}/>;
  }
  if(file&&stage===1)return <img className={`px-icon ${className}`.trim()} src={`${IMG}icon-${file}.webp`} width={size} height={size} alt="" aria-hidden="true" draggable="false" onError={()=>setFailed({file,stage:2})} {...props} style={{...flip,...style}}/>;
  return <LineIcon name={name} size={size} fill={fill} className={className||undefined} style={style} {...props}/>;
}
function LineIcon({name,size,fill="none",...props}){
  const paths={send:<><path d="m21 3-7 18-4-7-7-4 18-7Z"/><path d="m10 14 6-6"/></>,note:<><rect x="5" y="4" width="14" height="16" rx="3"/><path d="M8 8h8M8 12h8m-8 4h5"/></>,history:<><circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/></>,pencil:<path d="M15 5l4 4L8 20H4v-4zM13 7l4 4"/>,list:<><path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6h1M4 12h1M4 18h1" strokeWidth="2.6"/></>,disc:<><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2"/></>,user:<><circle cx="12" cy="8" r="3"/><path d="M5 20v-1a7 7 0 0 1 14 0v1"/></>,back:<path d="m14 6-6 6 6 6"/>,prev:<path d="m14 6-6 6 6 6"/>,next:<path d="m10 6 6 6-6 6"/>,arrow:<path d="M4 12h15m-6-5 6 5-6 5"/>,play:<path d="m8 5 12 7-12 7z" fill="currentColor" stroke="none"/>,rewind:<path d="M11.5 6 4 12l7.5 6zm8.5 0-7.5 6 7.5 6z" fill="currentColor" stroke="none"/>,forward:<path d="M12.5 6 20 12l-7.5 6zM4 6l7.5 6L4 18z" fill="currentColor" stroke="none"/>,pause:<path d="M9 6v12M15 6v12" strokeWidth="3.5"/>,heart:<path d="M20 9c0 4-8 9-8 9s-8-5-8-9a4 4 0 0 1 8-1 4 4 0 0 1 8 1Z"/>,check:<path d="m5 12 4 4 10-10"/>,home:<><path d="M3 11 12 4l9 7M5 10v10h14V10"/><path d="M10 20v-5h4v5"/></>,mic:<><rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0m-7 7v3m-3 0h6"/></>,shield:<><path d="M12 3 5 6v5c0 4 3 7 7 10 4-3 7-6 7-10V6z"/><path d="m9 12 2 2 4-4"/></>};
  return <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>{paths[name]}</svg>;
}
// 하단바·뒤로 가기 아이콘: 13×13칸 픽셀 그림(nav-<이름>.webp)을 2배(26px, --pu 단위)로. 그림이 없으면 기존 아이콘
function NavIcon({name}){
  const [failed,setFailed]=useState(false);
  if(failed)return <Icon name={name} size={26}/>;
  return <img className="nav-icon" src={`${IMG}nav-${name}.webp`} width="26" height="26" alt="" aria-hidden="true" draggable="false" onError={()=>setFailed(true)}/>;
}
// 하단바 칸 아이콘: 17×17칸 픽셀 그림(tab-<칸 id>.webp)을 2배(34px, --pu 단위)로. 그림이 없으면 이전 13칸 아이콘
function TabIcon({id,name}){
  const [failed,setFailed]=useState(false);
  if(failed)return <NavIcon name={name}/>;
  return <img className="tab-icon" src={`${IMG}tab-${id}.webp`} width="34" height="34" alt="" aria-hidden="true" draggable="false" onError={()=>setFailed(true)}/>;
}
// 픽셀아트 이미지는 public/images/에 넣으면 바로 쓰이고, 파일이 없으면 CSS·SVG로 만든 임시 그림을 보여 줌
const IMG=`${import.meta.env?.BASE_URL??"/"}images/`;
function Art({src,children}){
  const [state,setState]=useState("loading");
  return <>{state!=="ok"&&children}{state!=="fail"&&<img className="art" src={src} alt="" draggable="false" onLoad={()=>setState("ok")} onError={()=>setState("fail")}/>}</>;
}
// LP 그림: 기본은 하트 LP(lp.webp, 재생 중엔 두근거림). 음악 감상 화면은 원래 레코드판(lp-vinyl.webp, 재생 중엔 회전)
function LP({small=false,playing=false,done=false,vinyl=false}) {
  return <span className={`lp ${small?"lp-small":""} ${playing?"lp-playing":""} ${vinyl?"lp-vinyl":""}`} aria-hidden="true">
    <span className="lp-disc"><Art src={`${IMG}${vinyl?"lp-vinyl":"lp"}.webp`}><svg viewBox="0 0 100 100" shapeRendering="crispEdges">
      <circle cx="50" cy="50" r="48" fill="#2b2238"/>
      <circle cx="50" cy="50" r="41" fill="none" stroke="#3f344f" strokeWidth="1.6"/>
      <circle cx="50" cy="50" r="34" fill="none" stroke="#3f344f" strokeWidth="1.6"/>
      <circle cx="50" cy="50" r="27" fill="none" stroke="#3f344f" strokeWidth="1.6"/>
      <path d="M17 36A36 36 0 0 1 36 16" fill="none" stroke="#7d6d96" strokeWidth="3.2"/>
      <circle cx="50" cy="50" r="18" fill="#b89ae0"/>
      <path d="M32 50a18 18 0 0 0 36 0z" fill="#f2a7c3"/>
      <circle cx="50" cy="46" r="5" fill="#f7c6a3"/>
      <rect x="38" y="52" width="24" height="4" fill="#fff4e8"/>
      <circle cx="50" cy="50" r="2.4" fill="#2b2238"/>
    </svg></Art></span>
    {done&&<Icon name="check" className="lp-done"/>}
  </span>;
}
const BANNER_BY_PAGE={player:"player",replay:"player",today:"today","my-lp":"today","emotion-lp":"today",engrave:"today",engraved:"today",history:"history"};
const BANNER_BY_GROUP={"감정 기록":"record","감정 확인":"record","음악 감상":"recommend","LP 기록":"today","나의 기록":"history","예외 및 안내":"recommend"};
const bannerFor=page=>["start","minihome","login","signup"].includes(page)?null:BANNER_BY_PAGE[page]??BANNER_BY_GROUP[PAGES[page]?.[1]]??null;
function Banner({name}){return <div className={`banner banner-${name}`} aria-hidden="true"><Art src={`${IMG}banner-${name}.webp`}/></div>;}
function Btn({children,variant="primary",className="",...props}){return <button type="button" className={`btn ${variant} ${className}`} {...props}>{children}</button>;}
function IconAction({name,label,size=22,className="",type="button",...props}){
  return <button type={type} className={`icon action-icon ${className}`} aria-label={label} title={label} {...props}><Icon name={name} size={size}/></button>;
}
function LikeButton({track,liked=false,onClick,disabled=false}){
  return <button type="button" className={`icon track-like ${liked?"liked":""}`} disabled={disabled}
    aria-label={`${track.title} ${liked?"좋아요 취소":"좋아요"}`} aria-pressed={liked} onClick={onClick}>
    <LineIcon name="heart" size={20} fill={liked?"currentColor":"none"}/>
  </button>;
}
function RecordComposer({value,busy=false,onChange,onComplete,onVoice,children}){
  function submit(event){
    event.preventDefault();
    if(!busy&&value.trim())onComplete(value);
  }
  return <form onSubmit={submit} aria-busy={busy}>
    <div className="surface record-composer">
      <div className="field"><label className="field-title" htmlFor="record-text"><Icon name="note" size={18}/>오늘 있었던 일</label>
        <div className="record-input"><textarea id="record-text" value={value} maxLength={300} rows={6}
          onChange={event=>onChange(event.target.value)} placeholder="오늘은 어떤 기분이었나요?" aria-describedby="record-count"/>
          <IconAction name="mic" label="음성으로 기록" className="record-mic" disabled={busy} onClick={onVoice}/>
        </div>
      </div>
      <div className="record-tools"><span id="record-count">{value.length} / 300</span>
        <IconAction type="submit" name="send" label={busy?"기록을 저장하는 중":"기록 완료"} className="record-send" disabled={busy||!value.trim()}/>
      </div>
    </div>
    {children&&<div className="actions">{children}</div>}
  </form>;
}
function RecommendationCards({items,states,onLike,onPlay}){
  return <div className="cards">{items.map((track,index)=><div key={track.id} className="track-card">
    <div className="track-body"><strong>{track.title}</strong><small>{track.artist}</small></div>
    <LikeButton track={track} liked={!!states[track.id]?.liked} onClick={()=>onLike(track.id)}/>
    <button type="button" className="icon play" aria-label={`${track.title} 재생 화면`} onClick={()=>onPlay(index)}><Icon name="play" size={17}/></button>
  </div>)}</div>;
}
function TasteQuestion({questionIndex,position,onAnswer}){
  const question=QUESTIONS[questionIndex],artworkKey=questionArtworkKey(questionIndex);
  return <><Heading title={question.text} desc={`${position+1} / ${QUESTIONS.length}`}/>
    <TasteArtwork key={artworkKey} artwork={QUESTION_ARTWORK[artworkKey]}/>
    <div className="actions">{[["가",question.a],["나",question.b]].map(([choice,text])=>
      <Btn key={`${questionIndex}-${choice}`} variant="secondary" onClick={()=>onAnswer(choice)}>{text}</Btn>)}</div></>;
}
// 감정 아이콘: 작은 자리(30px 미만)는 20×20칸 그림(mood-px-<감정>.webp) 1배 20px,
// 큰 자리(30px 이상)는 40×40칸 그림(mood-px-lg-<감정>.webp) 1배 40px. 20칸 그림을 2배로 키우면 거칠어서 큰 자리는 따로 둠.
// 그림이 없으면 다음 후보 → 예전 그림 → 기호
function moodIconSources(size){
  return size>=30?[["mood-px-lg-",40],["mood-px-",20]]:[["mood-px-",20]];
}
function MoodIcon({id,size=22}){
  const m=moodInfo(id),[failed,setFailed]=useState(0),sources=moodIconSources(size);
  if(failed>sources.length)return m.symbol;
  if(failed===sources.length)return <img className="mood-icon" src={`${IMG}mood-${m.id}.webp`} width={size} height={size} alt="" aria-hidden="true" draggable="false" onError={()=>setFailed(f=>f+1)}/>;
  const [prefix,grid]=sources[failed],px=Math.max(1,Math.round(size/grid))*grid;
  return <img key={prefix} className="mood-icon px-grid" src={`${IMG}${prefix}${m.id}.webp`} width={px} height={px} alt="" aria-hidden="true" draggable="false" style={{"--px-size":`calc(${px}*var(--pu))`}} onError={()=>setFailed(f=>f+1)}/>;
}
// 캐릭터 감정 얼굴: 24칸 높이 픽셀 그림(pet-<캐릭터>-px-<감정>.webp). 없으면 예전 얼굴 그림
function PetFace({pet,mood,className=""}){
  const [failed,setFailed]=useState(false);
  return <img className={`${failed?"":"pet-px "}${className}`.trim()} src={`${IMG}pet-${pet}-${failed?"face":"px"}-${mood}.webp`} alt="" aria-hidden="true" draggable="false" onError={()=>setFailed(true)}/>;
}
function Mood({id}){const m=moodInfo(id); return <span className="mood" style={{"--mood":m.color,"--mood-ink":m.hue}}><span><MoodIcon id={id}/></span>{m.label}</span>;}
function MoodSelect({ids=MOODS.map(x=>x.id),active=null,onPick,stack=false}){
  return <div className={stack?"mood-grid stack":"mood-grid"}>{ids.map(id=><button key={id} type="button" className={`mood-choice ${active===id?"is-selected":""}`} aria-pressed={active===id} onClick={()=>onPick(id)}><Mood id={id}/>{active===id&&<Icon name="check" size={17}/>}</button>)}</div>;
}
function MoodConfirm({id}){const m=moodInfo(id);return <span className="mood mood-confirm" style={{"--mood":m.color,"--mood-ink":m.hue}}>오늘의 감정 · {m.label}</span>;}
function EmotionConfirmation({mood,onConfirm,onManual}){
  return <><Heading title={PAGES.high[0]}/><LP/>
    <div className="analysis-result"><strong><MoodIcon id={mood} size={36}/>{moodInfo(mood).label}</strong></div>
    <div className="actions"><Btn onClick={()=>onConfirm(mood??"steady")}>맞아요</Btn><Btn variant="secondary" onClick={onManual}>다른 감정이에요</Btn></div></>;
}
function Notice({children,kind=""}){return <p className={`notice ${kind}`}>{children}</p>;}
// 빈 화면·실패 화면의 그림. 그림을 못 불러오면 자리를 차지하지 않는다.
function SpotArt({name,className="empty-art"}){return <span className={className} aria-hidden="true"><Art src={`${IMG}${name}.webp`}/></span>;}
function Heading({title,desc}){return <div className="heading"><h1 tabIndex={-1}>{title}</h1>{desc&&<p>{desc}</p>}</div>;}
function MonthSelect({month,onChange}){return <div className="month-picker"><button className="icon" aria-label="이전 달" onClick={()=>onChange(shiftMonth(month,-1))}><Icon name="prev"/></button><strong>{monthLabel(month)}</strong><button className="icon" aria-label="다음 달" onClick={()=>onChange(shiftMonth(month,1))}><Icon name="next"/></button></div>;}
// 내역 달력: 기록한 날의 감정을 표시하고, 날짜를 누르면 아래 LP판을 바꿉니다.
const WEEKDAYS=["일","월","화","수","목","금","토"];
function HistoryCalendar({month,records,today,pet,selected,onSelect}){
  return <div className="calendar"><div className="calendar-head" aria-hidden="true">{WEEKDAYS.map(d=><span key={d}>{d}</span>)}</div>
    {calendarWeeks(month,records).map((week,i)=><div className="calendar-week" key={i}>{week.map((c,j)=>!c?<span key={`blank${j}`} className="calendar-blank"/>
      :<button key={c.day} type="button" className={`calendar-day${c.day===today?" today":""}${c.day===selected?" selected":""}`} aria-pressed={c.day===selected} disabled={c.day>today}
        aria-label={`${dateLabel(c.day)}${c.day===today?" 오늘":""} ${c.record?`${moodInfo(c.record.mood).label} 기록`:"기록 없음"}`} onClick={()=>onSelect(c.day)}>
        <span className="calendar-date">{c.date}</span>{c.record&&<PetFace key={`${pet}-${c.record.mood}`} pet={pet} mood={moodInfo(c.record.mood).id}/>}</button>)}</div>)}</div>;
}
// 날짜를 직접 선택했을 때만 선택한 LP 영역으로 스크롤합니다.
function revealCalendarDay(){
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    const smooth=!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    document.querySelector("#selected-day-lp")?.scrollIntoView({block:"nearest",behavior:smooth?"smooth":"auto"});
  }));
}
// 나의 LP·내역의 저장한 곡 목록: 재생 버튼을 누르면 그 곡부터 음악 감상 화면(다시 듣기)으로 감
function SavedTracks({record,onPlay,hideReactionLabels=false}){
  const tracks=(record.trackIds??[]).map(id=>[id,savedTrack(record,id)]).filter(([,t])=>t);
  const playable=tracks.map(([,t])=>t).filter(trackAudioSource); // 다시 듣기 목록에는 재생할 수 있는 곡만
  return <div className="cards">{tracks.map(([id,t])=>{const s=record.tracks[id]??{};
    const liked=!hideReactionLabels&&s.liked;
    return <div className="saved-track" key={id}><div className="saved-body"><strong>{t.title}</strong>{(t.artist||liked)&&<small>{t.artist}{liked&&<span className={`saved-heart${t.artist?"":" alone"}`} title="좋아요한 곡"><LineIcon name="heart" size={13} fill="currentColor"/><span className="sr-only"> 좋아요한 곡</span></span>}</small>}{s.completed&&<small>완청</small>}</div>
      {trackAudioSource(t)&&<button className="icon play" aria-label={`${t.title} 재생 화면`} onClick={()=>onPlay(playable,playable.indexOf(t))}><Icon name="play" size={17}/></button>}</div>;})}</div>;
}
// 오늘의 LP판과 내역의 날짜별 LP가 같은 기록·음악 컴포넌트를 사용합니다.
function DailyLP({record,day,today,onPlay,embedded=false,reward=null,children}){
  const isToday=day===today,Title=embedded?"h2":"h1",MusicTitle=embedded?"h3":"h2";
  return <>
    <div className={`heading${embedded?" compact":""}`}><Title tabIndex={-1}>{isToday?"오늘의 LP판":"그날의 LP판"}</Title><p>{day.slice(0,4)}년 {dateLabel(day)}</p></div>
    {reward}
    {record?<><div className="surface daily-card"><div className="daily-top"><LP small/><div><Mood id={record.mood}/><p>{record.input||"감정만 기록했어요."}</p></div></div>
      {record.response&&<p className="daily-response">감상 후 기분 · <strong>{record.response}</strong></p>}</div>
      <MusicTitle className="section-title">{isToday?"오늘의 추천 음악":"그날의 추천 음악"}</MusicTitle>
      <SavedTracks record={record} hideReactionLabels={isToday&&!embedded} onPlay={(tracks,index)=>onPlay(tracks,index,record.day)}/>
    </>:<div className="empty"><p>이날은 아직 LP에 담은 기록이 없어요.</p></div>}
    {children}
  </>;
}
// 나의 LP 화면: 내가 모은 감정별 LP 네 장을 선반 두 칸에 두 장씩. 누르면 그 감정의 LP(감정별 LP 화면)를 엽니다. 날짜별 기록(내역)과는 다른 화면
const SHELF_ROWS=[MOODS.slice(0,2),MOODS.slice(2,4)];
function EmotionShelf({onOpen}){
  return <section className="my-lp-shelf" aria-label="감정별 LP">
    {SHELF_ROWS.map((row,i)=><div key={i} className="shelf-row">
      <div className="emotion-shelf">{row.map(m=><button key={m.id} type="button" className="emotion-record" aria-label={`${m.label} LP 열기`} onClick={()=>onOpen(m.id)}><img src={`${IMG}lp-record-${m.id}.png`} alt="" width="252" height="160" draggable="false"/></button>)}</div>
      <span className="shelf-board" aria-hidden="true"/>
    </div>)}</section>;
}
function MyLPPage({onOpen}){
  return <><Heading title="나의 LP" desc="감정마다 모인 LP를 골라 다시 들어 보세요."/><EmotionShelf onOpen={onOpen}/></>;
}
function HistoryLPContent({month,onMonthChange,records,selected,today,pet,onSelect,onPlay,onRewrite,onStart,onDelete,busy=false,status="ready",onRetry,rewardFor}){
  const record=records.find(item=>item.day===selected);
  return <><Heading title="날짜별 기록"/><MonthSelect month={month} onChange={onMonthChange}/>
    <HistoryCalendar month={month} records={records} today={today} pet={pet} selected={selected} onSelect={onSelect}/>
    {selected&&<section id="selected-day-lp" className="history-selected-lp" aria-label="선택한 날짜의 LP판" aria-live="polite" aria-busy={status==="loading"}>
      {status!=="ready"?<><div className="heading compact"><h2>선택한 날짜의 LP판</h2></div>
        {status==="loading"?<p className="notice" role="status">LP판을 불러오고 있어요.</p>
          :<div className="empty"><p role="alert">LP판을 불러오지 못했어요.</p><button type="button" className="link" onClick={onRetry}>다시 불러오기</button></div>}</>
        :<DailyLP key={selected} embedded record={record} day={selected} today={today} onPlay={onPlay} reward={record&&rewardFor?.(record)}>
          {record?<div className="actions">{selected===today&&<Btn disabled={busy} onClick={onRewrite}>재기록하기</Btn>}
            <button type="button" className="link danger" disabled={busy} onClick={()=>onDelete(record)}>이 기록 삭제</button></div>
            :selected===today&&<div className="actions"><Btn disabled={busy} onClick={onStart}>오늘을 기록하기</Btn></div>}
        </DailyLP>}
    </section>}
  </>;
}
function HistoryLPView({owner,month,today,refreshKey,read=request,...props}){
  const key=`${owner}:${month}`;
  const [state,setState]=useState(null),[attempt,setAttempt]=useState(0);
  const [selection,setSelection]=useState(null);
  useEffect(()=>{setSelection(null);},[owner,month]);
  useEffect(()=>{
    if(!owner)return;
    setState({key,refreshKey,status:"loading",records:[]});
    return watchHistoryMonth(read,month,
      records=>setState({key,refreshKey,status:"ready",records}),
      ()=>setState({key,refreshKey,status:"error",records:[]}));
  },[owner,month,refreshKey,attempt,read]);
  const current=state?.key===key&&state.refreshKey===refreshKey?state:{status:"loading",records:[]};
  const selected=selection?.owner===owner?selectedHistoryDay(month,selection.day):"";
  function selectDay(day){
    const next=toggleHistoryDay(selected,day);
    setSelection({owner,day:next});
    props.onSelect?.(next);
  }
  return <HistoryLPContent {...props} month={month} selected={selected} today={today} records={current.records}
    onSelect={selectDay} status={current.status} onRetry={()=>setAttempt(old=>old+1)}/>;
}
// 감정 LP의 곡 한 줄. 내가 LP에 담은 곡은 글자 대신 가수 옆 하트로 표시
function EmotionTrack({track:t,onPlay}){
  return <li className="saved-track"><span className="slot-no" aria-label={`${t.slot}번`}>{t.slot}</span><div className="saved-body"><strong>{t.title}</strong><small>{t.artist||(t.engraved?"":"대표곡")}{t.engraved&&<span className={`engraved-heart${t.artist?"":" alone"}`} title="내가 담은 곡"><LineIcon name="heart" size={13} fill="currentColor"/><span className="sr-only"> 내가 담은 곡</span></span>}</small></div>
        {trackAudioSource(t)&&<button className="icon play" aria-label={`${t.title} 재생 화면`} onClick={onPlay}><Icon name="play" size={17}/></button>}</li>;
}
// 감정별 LP 한 장: 표지와 10곡. 재생하면 다시 듣기 화면으로(기록을 바꾸지 않음)
function EmotionLP({mood,onPlay}){
  const info=moodInfo(mood);
  const [tracks,setTracks]=useState(null),[failed,setFailed]=useState(false),[attempt,setAttempt]=useState(0);
  useEffect(()=>{
    let active=true;
    setTracks(null);setFailed(false);
    request(`/me/lps?emotion=${encodeURIComponent(info.label)}`).then(lp=>{if(active)setTracks(emotionLPTracks(lp,mood));})
      .catch(error=>{if(active&&error?.name!=="AbortError")setFailed(true);});
    return()=>{active=false;};
  },[mood,attempt]);
  const playable=(tracks??[]).filter(trackAudioSource);
  const engraved=(tracks??[]).filter(t=>t.engraved).length;
  return <><Heading title={`${info.label} LP`} desc={tracks===null?undefined:engraved?`${tracks.length}곡 중 하트 표시한 ${engraved}곡은 내가 LP에 담은 곡이에요.`:"아직 담은 곡이 없어 대표곡으로 채워져 있어요."}/>
    <div className="emotion-cover"><img src={`${IMG}lp-cover-${mood}.png`} alt={`${info.label} LP 표지`} width="160" height="160" draggable="false"/></div>
    {failed?<div className="empty"><p role="alert">LP를 불러오지 못했어요.</p><Btn variant="secondary" onClick={()=>setAttempt(a=>a+1)}>다시 시도</Btn></div>
      :tracks===null?<p className="notice" role="status">LP를 불러오고 있어요.</p>
      :tracks.length===0?<div className="empty"><SpotArt name="empty-crate"/><p>아직 이 LP에 담긴 곡이 없어요.</p></div>
      :<ol className="cards emotion-tracks">{tracks.map(t=><EmotionTrack key={t.slot} track={t} onPlay={()=>onPlay(playable,playable.indexOf(t))}/>)}</ol>}</>;
}
function Player({queue,index,onIndex,onAction,onRecommend,states={},autoStart=false,onAutoStarted,replay=false,desc}){
  const audio=useRef(null),track=queue[index],trackId=track?.id;
  const source=trackAudioSource(track);
  const [time,setTime]=useState(0),[duration,setDuration]=useState(0),[playing,setPlaying]=useState(false),[issue,setIssue]=useState("");
  // 추천 화면에서 곡을 눌러 들어오면(autoStart) 재생 버튼을 다시 누르지 않아도 바로 재생
  const auto=useRef(autoStart);
  useEffect(()=>{if(autoStart)onAutoStarted?.();},[]); // 처음 들어올 때 한 번만 쓰고 끔
  useEffect(()=>{
    const a=audio.current;
    setTime(0); setDuration(Number.isFinite(a?.duration)?a.duration:0); setPlaying(false);setIssue("");
    if (auto.current) {auto.current=false;a?.play().catch(()=>{if(audio.current===a)setIssue("재생 버튼을 눌러 들을 수 있어요.");});}
    return ()=>a?.pause();
  },[trackId,source]);
  if(!track)return null;
  const toggle=()=>{const a=audio.current;if(!a)return;if(!a.paused){a.pause();return;}a.play().catch(()=>{if(audio.current===a)setIssue("재생을 시작하지 못했어요. 잠시 후 다시 눌러주세요.");});};
  const move=offset=>{const next=index+offset;if(next<0||next>=queue.length){onRecommend();return;}auto.current=!!audio.current&&!audio.current.paused;onIndex(next);};
  const end=event=>{
    setPlaying(false);
    const {played,duration}=event.currentTarget;
    if(replay)return; // 다시 듣기는 완청을 기록하지 않음
    if(hasCompletedPlayback(played,duration)){setIssue("");onAction(trackId,"finish");}
    else setIssue("건너뛴 구간이 있어요. 전체를 들으면 완청으로 기록돼요.");
  };
  const clock=x=>`${Math.floor(x/60)}:${String(Math.floor(x%60)).padStart(2,"0")}`;
  return <><Heading title="음악 감상" desc={desc??(source&&!track.audioUrl?"시연용 합성 음원을 재생해요.":undefined)}/><LP vinyl playing={playing}/><div className="track-center"><h2>{track.title}</h2><p>{track.artist}</p></div>
    {source&&<audio key={`${trackId}:${source}`} ref={audio} src={source} preload="metadata" onPlay={()=>{setPlaying(true);setIssue("");}} onPause={()=>setPlaying(false)} onLoadedMetadata={e=>{if(Number.isFinite(e.currentTarget.duration))setDuration(e.currentTarget.duration);}} onTimeUpdate={e=>setTime(e.currentTarget.currentTime)} onEnded={end} onError={()=>{setPlaying(false);setIssue("음원을 불러오지 못했어요.");checkSessionAfterAudioError();}}/>}
    <label className="seek"><span className="sr-only">재생 위치</span><input type="range" aria-label="재생 위치" min="0" max={duration} step=".1" disabled={!duration} value={Math.min(time,duration)} onChange={e=>{if(audio.current)audio.current.currentTime=Number(e.target.value);setTime(Number(e.target.value));}}/><span className="seek-time">{clock(time)} / {clock(duration)}</span></label>
    <div className="player-actions">{/* 하트와 같은 너비의 빈칸: 재생 버튼을 가운데에 둠 */}{!replay&&<span className="player-spacer" aria-hidden="true"/>}<button className="icon step" aria-label="이전 곡" disabled={index===0} onClick={()=>move(-1)}><Icon name="rewind"/></button><button className="icon play-main" aria-label={playing?"일시정지":"재생"} disabled={!source} onClick={toggle}><Icon name={playing?"pause":"play"} size={27}/></button><button className="icon step" aria-label={!replay&&index===queue.length-1?"추천 음악으로 돌아가기":"다음 곡"} disabled={replay&&index===queue.length-1} onClick={()=>move(1)}><Icon name="forward"/></button>{!replay&&<>{/* 듣는 중에도 바로 좋아요·좋아요 취소 */}<button className={`icon queue-like player-like ${states[trackId]?.liked?"liked":""}`} aria-label={`${track.title} ${states[trackId]?.liked?"좋아요 취소":"좋아요"}`} aria-pressed={!!states[trackId]?.liked} onClick={()=>onAction(trackId,"like")}><Icon name="heart" size={22} fill={states[trackId]?.liked?"currentColor":"none"}/></button></>}</div>
    <p className="counter">{index+1} / {queue.length}</p>{!source?<Notice kind="warn">현재 이 음원은 재생할 수 없어요.</Notice>:issue&&<Notice kind="warn">{issue}</Notice>}</>;
}
function Voice({onAnalyze,onFail,onBack}){
  const stream=useRef(null),rec=useRef(null),timer=useRef(null),permission=useRef(null),alive=useRef(true);
  const [status,setStatus]=useState("idle"),[seconds,setSeconds]=useState(0),[busy,setBusy]=useState(false);
  const chunks=useRef([]);
  const stopStream=()=>{stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;};
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;clearInterval(timer.current);if(rec.current?.state==="recording")rec.current.stop();stopStream();};},[]);
  const stop=()=>{if(rec.current?.state==="recording")rec.current.stop();};
  const start=async()=>{
    if(busy)return;
    if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){onFail("이 브라우저에서는 마이크를 사용할 수 없어요. localhost에서 실행하거나 글로 기록해주세요.");return;}
    setBusy(true);setSeconds(0);
    let s;
    try{
      permission.current=navigator.mediaDevices.getUserMedia({audio:true});
      s=await permission.current;
      if(!alive.current){s.getTracks().forEach(t=>t.stop());return;}
      stream.current=s;
      const recorder=new MediaRecorder(s);rec.current=recorder;chunks.current=[];
      // 녹음은 메모리에만 모았다가 받아쓰기 요청 한 번에 보냄. 브라우저·서버 어디에도 파일로 남기지 않음
      recorder.ondataavailable=e=>{if(e.data.size)chunks.current.push(e.data);};
      recorder.onstop=()=>{clearInterval(timer.current);stopStream();rec.current=null;if(alive.current)setStatus("done");};
      recorder.onerror=()=>{clearInterval(timer.current);stopStream();if(alive.current)onFail("녹음을 마치지 못했어요. 글이나 직접 선택으로 계속할 수 있어요.");};
      recorder.start();setStatus("recording");
      let i=0;timer.current=setInterval(()=>{i++;setSeconds(i);if(i>=MAX_RECORDING_SECONDS)stop();},1000);
    }catch{stopStream();if(alive.current)onFail("마이크 권한이 없거나 장치를 사용할 수 없어요. 글이나 직접 선택으로 계속할 수 있어요.");}
    finally{if(alive.current)setBusy(false);}
  };
  return <><Heading title="음성 녹음" desc={`최대 ${MAX_RECORDING_SECONDS}초 동안 말해볼 수 있어요.`}/><div className={`mic-stage ${status==="recording"?"live":""}`}><Icon name="mic" size={38}/><strong aria-live="polite">0:{String(seconds).padStart(2,"0")}</strong><span>{status==="recording"?"녹음 중":status==="done"?"녹음 종료 · 원본 미저장":"녹음 대기"}</span></div>
  <Notice>녹음은 받아쓰기와 감정 추정을 위해 서버로 한 번 보내요. 받아쓴 글과 감정 결과를 저장하고, 원본 음성은 저장하지 않아요.</Notice>
  <div className="actions">{status==="recording"?<Btn onClick={stop}>녹음 종료</Btn>:status==="done"?<><Btn onClick={()=>{const blob=new Blob(chunks.current,{type:chunks.current[0]?.type||"audio/webm"});chunks.current=[];if(onAnalyze(blob)===false){setStatus("idle");setSeconds(0);}}}>기록 완료</Btn><Btn variant="secondary" disabled={busy} onClick={start}>다시 녹음하기</Btn></>:<Btn disabled={busy} onClick={start}>{busy?"권한 확인 중":"녹음 시작"}</Btn>}<button className="link" onClick={onBack}>글로 기록하기</button></div></>;
}

const LOGIN_ID=/^[A-Za-z0-9]{4,20}$/;
const connectionMessage=error=>error instanceof TypeError?"서버에 연결할 수 없어요. 백엔드 실행 상태를 확인해 주세요.":error.message;
function Auth({mode,onSignedIn,onSwitch}){
  const signup=mode==="signup";
  const [loginId,setLoginId]=useState(""),[password,setPassword]=useState(""),[confirm,setConfirm]=useState(""),[busy,setBusy]=useState(false);
  const [error,setError]=useState(()=>location.hash.includes("expired")?"로그인이 끝났어요. 다시 로그인해 주세요.":"");
  const withdrawn=location.hash.includes("withdrawn");
  async function submit(e){
    e.preventDefault();
    const id=loginId.trim();
    if(!LOGIN_ID.test(id)){setError("아이디는 영문 대·소문자와 숫자 4~20자예요.");return;}
    if(password.length<8||password.length>64){setError("비밀번호는 8~64자예요.");return;}
    if(signup&&password!==confirm){setError("비밀번호 확인이 달라요. 같은 비밀번호를 두 번 입력해 주세요.");return;}
    setBusy(true);setError("");
    try{await onSignedIn(mode,{login_id:id,password});}
    catch(err){setError(err.status===422?"아이디는 영문 대·소문자와 숫자 4~20자, 비밀번호는 8~64자예요.":connectionMessage(err));setBusy(false);}
  }
  return <><Heading title={signup?"회원가입":"로그인"} desc={signup?undefined:"가입한 아이디와 비밀번호를 입력해요."}/>
    {withdrawn&&<Notice>회원 탈퇴를 마쳤어요. 그동안 MoodWave를 써 주셔서 고마워요.</Notice>}
    <form className="surface auth-form" onSubmit={submit} noValidate>
      <label className="field">아이디<input name="login_id" value={loginId} onChange={e=>setLoginId(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} aria-describedby="login-id-hint" required/></label>
      <p className="small" id="login-id-hint">영문 대·소문자와 숫자 4~20자 (대소문자 구분)</p>
      <label className="field">비밀번호<input type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete={signup?"new-password":"current-password"} aria-describedby="password-hint" minLength={8} maxLength={64} required/></label>
      <p className="small" id="password-hint">비밀번호는 8~64자로 입력해 주세요.</p>
      {signup&&<label className="field">비밀번호 확인<input type="password" value={confirm} onChange={e=>setConfirm(e.target.value)} autoComplete="new-password" required/></label>}
      {error&&<p className="notice warn" role="alert">{error}</p>}
      <button className="btn primary" type="submit" disabled={busy}>{busy?(signup?"가입하는 중":"로그인하는 중"):(signup?"가입하기":"로그인")}</button>
    </form>
    <div className="actions"><button className="link" type="button" disabled={busy} onClick={onSwitch}>{signup?"이미 가입했다면 로그인":"처음이라면 회원가입"}</button></div></>;
}
// 회원 탈퇴: 비밀번호를 다시 확인하고 계정과 모든 기록을 지웁니다.
function Withdraw({onDone}){
  const [password,setPassword]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");
  async function submit(e){
    e.preventDefault();
    if(!password){setError("비밀번호를 입력해 주세요.");return;}
    if(!window.confirm("정말 탈퇴할까요? 지운 기록은 되돌릴 수 없어요."))return;
    setBusy(true);setError("");
    try{await request("/auth/withdraw","POST",{password});onDone();}
    catch(err){
      setError(err.status===403?"비밀번호가 맞지 않아요.":err.status===429?"비밀번호를 여러 번 틀려 잠시 막혔어요. 5분 뒤 다시 시도해 주세요.":connectionMessage(err));
      setBusy(false);
    }
  }
  return <><Heading title="회원 탈퇴" desc="탈퇴하면 계정과 저장한 모든 내용이 바로 지워지고 되돌릴 수 없어요."/>
    <div className="surface"><h2>함께 지워지는 것</h2><p>날짜별 감정 기록과 글, 추천곡과 반응, 감정 LP에 담은 곡, 음악 취향 유형, 미니홈피 아이템과 방, 평가 설문</p><p className="small">같은 아이디로 다시 가입하면 빈 계정으로 시작해요.</p></div>
    <form className="surface auth-form" onSubmit={submit} noValidate>
      <label className="field">비밀번호 확인<input type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete="current-password" required/></label>
      {error&&<p className="notice warn" role="alert">{error}</p>}
      <button className="btn primary" type="submit" disabled={busy}>{busy?"탈퇴하는 중":"탈퇴하기"}</button>
    </form></>;
}
function Survey({hasTaste,onFlash}){
  const [answers,setAnswers]=useState({}),[submittedAt,setSubmittedAt]=useState(null),[status,setStatus]=useState("loading"),[error,setError]=useState("");
  useEffect(()=>{
    let active=true;
    request("/me/survey").then(data=>{
      if(!active)return;
      if(data){setAnswers({...data,comment:data.comment??""});setSubmittedAt(data.submitted_at);}
      setStatus("ready");
    }).catch(()=>{if(active){setError("저장한 답을 불러오지 못했어요. 새로 답해도 돼요.");setStatus("ready");}});
    return ()=>{active=false;};
  },[]);
  const set=(key,value)=>setAnswers(old=>({...old,[key]:value}));
  const questions=visibleQuestions(hasTaste), body=surveyBody(answers,hasTaste);
  async function submit(e){
    e.preventDefault();
    if(!body)return;
    setStatus("saving");setError("");
    try{const saved=await request("/me/survey","PUT",body);setSubmittedAt(saved.submitted_at);onFlash("설문을 제출했어요.");}
    catch(err){setError(connectionMessage(err));}
    finally{setStatus("ready");}
  }
  if(status==="loading")return <><Heading title="평가 설문"/><p role="status">저장한 답을 확인하고 있어요.</p></>;
  const ends=q=>[q.low??"전혀 아니다",q.high??"매우 그렇다"];
  return <><Heading title="평가 설문" desc="오늘 써 본 MoodWave에 대해 답해 주세요. 로그인한 아이디로 저장되고 이름은 받지 않아요."/>
    <form className="survey" onSubmit={submit}>
      {questions.map((q,i)=><fieldset key={q.key} className="surface question">
        <legend><span className="q-no">{i+1}</span>{q.text}{!q.required&&<small className="optional">선택</small>}</legend>
        {q.kind==="method"?<div className="choice-row">{METHODS.map(m=><label key={m}><input type="radio" name={q.key} checked={answers[q.key]===m} onChange={()=>set(q.key,m)}/><span>{m}</span></label>)}</div>
          :<><div className="scale-row">{SCALE.map(n=><label key={n}><input type="radio" name={q.key} checked={answers[q.key]===n} onChange={()=>set(q.key,n)} aria-label={`${n}점${n===1?`, ${ends(q)[0]}`:n===5?`, ${ends(q)[1]}`:""}`}/><span aria-hidden="true">{n}</span></label>)}</div>
            <div className="scale-ends" aria-hidden="true"><span>{ends(q)[0]}</span><span>{ends(q)[1]}</span></div></>}
      </fieldset>)}
      <div className="surface question"><label className="field"><span><span className="q-no">{questions.length+1}</span>더 좋아졌으면 하는 점이나 불편했던 점<small className="optional">선택</small></span><textarea rows={4} maxLength={COMMENT_MAX} value={answers.comment??""} onChange={e=>set("comment",e.target.value)}/></label><div className="field-meta"><span/><span>{(answers.comment??"").length} / {COMMENT_MAX}</span></div></div>
      {error&&<p className="notice warn" role="alert">{error}</p>}
      {submittedAt&&<Notice>제출했어요. 다시 제출하면 마지막 답으로 바뀌어요.</Notice>}
      <div className="actions"><button className="btn primary" type="submit" disabled={!body||status==="saving"}>{status==="saving"?"제출하는 중":submittedAt?"설문 다시 제출하기":"설문 제출하기"}</button>
        {!body&&<p className="small">'선택' 표시가 없는 문항에 모두 답하면 제출할 수 있어요.</p>}</div>
    </form></>;
}

// 로그인하면 홈, 가입 직후에만 취향 조사 안내
const pageAfterSignIn=mode=>mode==="signup"?"taste-welcome":"start";
// "감상 후 기록 이어서 하기" 버튼을 보여 줄 화면. 로그인 직후 홈으로 오므로 홈에서도 보여 줌
const showsPendingLP=(page,loggedIn)=>["record","history","today"].includes(page)||(loggedIn&&page==="start");
// 로고로 홈, 오른쪽 버튼으로 마이페이지에 갑니다. 홈에서는 로고 판 그림을 씁니다.
function AppHeader({page,loggedIn,onBack,onHome,onMe}){
  const isHome=page==="start"&&loggedIn;
  return <header className="header"><div className="header-side">{page!=="start"&&<button className="icon back" aria-label="이전 화면" onClick={onBack}><NavIcon name="back"/></button>}</div>
    <button className="brand" onClick={onHome} aria-label="MoodWave 시작 화면">{isHome?<ArtChain names={["home-logo"]} className="brand-logo">MoodWave</ArtChain>:"MoodWave"}</button>
    <div className="header-side right">{loggedIn&&page!=="me"&&<button className="icon header-me" aria-label="마이페이지" title="마이페이지" onClick={onMe}><img className="header-me-art" src={`${IMG}icon-mypage.webp`} width="34" height="34" alt="" aria-hidden="true" draggable="false"/></button>}</div></header>;
}
export default function App(){
  const [requestedPage,setPage]=useState(route),[navStack,setNavStack]=useState([]);
  const [account,setAccount]=useState(null); // {loginId, tasteOffered, pet}. 토큰은 api.js(메모리와 이 탭의 sessionStorage)에 있음
  // 새로고침 전 토큰이 있으면 계정을 다시 불러오는 동안 로그인 화면으로 보내지 않고 기다림
  const [restoring,setRestoring]=useState(()=>!!savedSession());
  // 주소가 비공개 화면을 가리켜도 로그인 전에는 처음부터 로그인 화면만 그립니다.
  const redirect=!account&&!restoring&&!PUBLIC_PAGES.includes(requestedPage)?"login"
    :account&&["login","signup"].includes(requestedPage)?"start":null;
  const page=redirect??requestedPage;
  const navigation=useRef({page,revision:0});
  const [recovery,setRecovery]=useState(null); // 새로고침하면 이어 하기는 기록 화면의 "감상 후 기록 이어서 하기"로
  const [recoveryError,setRecoveryError]=useState("");
  const [recommendationRecovery,setRecommendationRecovery]=useState(null);
  const [records,setRecords]=useState([]);
  const [draft,setDraft]=useState(fresh),[result,setResult]=useState(emptyResult),[pick,setPick]=useState(null);
  const [quiz,setQuiz]=useState(null); // 취향 유형 검사 진행: {pos, answers(문항 번호 순), from: "flow"|"daytype"}
  const [index,setIndex]=useState(0),[autoStart,setAutoStart]=useState(false),[replay,setReplay]=useState(null),[lpMood,setLpMood]=useState(null),[rewriting,setRewriting]=useState(false),[agreed,setAgreed]=useState(false),[message,setMessage]=useState(""),[flash,setFlash]=useState("");
  const [month,setMonth]=useState(()=>localDay().slice(0,7)),[viewDay,setViewDay]=useState("");
  const pending=useRef(false), signingIn=useRef(false), reactions=useRef(Promise.resolve()), reactionStates=useRef({});
  const tasteSavePending=useRef(false);
  const petSaver=useRef(null);
  petSaver.current??=createPetSaver({
    save:pet=>request("/me/pet","PUT",{pet}),
    apply:pet=>setAccount(old=>old&&{...old,pet}),
    notify:(kind,pet)=>setFlash(kind==="saved"?`캐릭터를 ${PETS.find(p=>p.id===pet).label}로 바꿨어요.`:"캐릭터를 저장하지 못했어요. 잠시 후 다시 시도해 주세요."),
  });
  const savingTaste=quiz?.serverSaved==="saving";
  const reasonSeq=useRef(0), latestDraft=useRef(null); latestDraft.current=draft; // 늦게 온 이유 응답이 지금 화면 상태와 맞는지 볼 때 씀
  const unsavedCompletions=useRef(new Set());
  const [completionSaveFailed,setCompletionSaveFailed]=useState(false);
  const [busy,setBusy]=useState(false);
  const main=useRef(null),today=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Seoul"}).format(new Date());
  const queue=draft.queue,count=queue.filter(t=>draft.tracks[t.id]?.completed).length;
  const thisMonth=forMonth(records,month),todaysRecord=records.find(a=>a.day===today);
  const viewRecord=records.find(a=>a.day===(viewDay||today));
  const pet=petOf(account?.pet); // 내역 달력 캐릭터
  const showTodayLP=page==="record"&&!rewriting&&!!records.find(a=>a.day===today); // 오늘 기록을 마쳤으면 기록 탭에 LP판
  const dayRecord=page==="record"?records.find(a=>a.day===today):viewRecord;
  const liked=queue.filter(t=>draft.tracks[t.id]?.liked);
  const patch=(p)=>setDraft(old=>({...old,...p}));
  function updatePage(to){
    const previous=navigation.current;
    if(previous.page!==to)navigation.current={page:to,revision:previous.revision+1};
    setPage(to);
  }
  // 사파리(WebKit)는 location.hash를 바꾸는 순간 hashchange를 바로 부름. 이때 setPage가 먼저 그려져
  // 같이 바꾼 계정·감정이 빠진 화면이 되므로(→ 로그인·기록 화면으로 튕김), go가 이미 바꾼 화면이면 건너뜀
  useEffect(()=>{const h=()=>{const to=route();if(to!==navigation.current.page)updatePage(to);};window.addEventListener("hashchange",h);return ()=>window.removeEventListener("hashchange",h);},[]);
  useEffect(()=>{
    if(/^#\/?react(?:\?|$)/.test(location.hash))window.history.replaceState(null,"",`#/${pageFromHash(location.hash)}`);
  },[requestedPage]);
  useEffect(()=>{if(redirect)go(redirect,false);},[redirect]);
  useEffect(()=>{if(!flash)return;const t=setTimeout(()=>setFlash(""),3700);return ()=>clearTimeout(t);},[flash]);
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});if(main.current)main.current.scrollTop=0;main.current?.querySelector("h1")?.focus({preventScroll:true});},[page]); // 기능 화면은 본문(main) 안에서 스크롤하므로 본문도 맨 위로
  function go(to, remember=true){
    if(!Object.hasOwn(PAGES,to))return;
    if(page==="complete"&&to!=="complete")patch({askMood:false});
    if(remember&&to!==page)setNavStack(s=>[...s.slice(-24),page]);
    updatePage(to); // 주소보다 먼저: 위 hashchange 처리가 같은 화면으로 보고 건너뛰게
    if(location.hash!==`#/${to}`)location.hash=`/${to}`;
  }
  function activeView(){
    const current=navigation.current;
    return ()=>navigation.current===current&&route()===current.page;
  }
  function back(){
    if(pending.current)return;
    const stack=navStack.filter(to=>Object.hasOwn(PAGES,to));
    const to=stack.at(-1)??"start";
    setNavStack(stack.slice(0,-1));go(to,false);
  }
  const startNew=()=>{if(pending.current)return;writePendingLP(null);setDraft(fresh());setResult(emptyResult);setPick(null);go("record");};
  // 오늘의 LP판은 기록 탭에서 보여 줌. 지난 날짜는 그날의 LP판 화면
  const goToday=(day="")=>{if(pending.current)return;if(!day||day===today){setViewDay("");setRewriting(false);go("record");return;}setMonth(day.slice(0,7));go("history");};
  // 재기록하기: 오늘 기록 입력 화면을 다시 열고, 저장하면 오늘 기록을 바꿈(이미 고른 것이라 다시 묻지 않음)
  const startRewrite=()=>{if(pending.current)return;writePendingLP(null);setDraft({...fresh(),replacing:true});setResult(emptyResult);setPick(null);setRewriting(true);go("record");};
  // 그날 기록 지우기: 서버에서 먼저 지우고(이미 지워졌으면 그대로 진행), 이 탭의 사본과 이어 하던 기록도 정리
  function deleteRecord(record){
    if(!window.confirm(`${dateLabel(record.day)} 기록을 지울까요? 글·감정·추천곡과 이 기록으로 LP에 담은 곡이 함께 지워지고 되돌릴 수 없어요. 미니홈피에서 받은 아이템은 남아요.`))return;
    return run(async()=>{
      if(record.recordId){
        try{await request(`/me/records/${record.recordId}`,"DELETE");}
        catch(error){if(error.status!==404)throw error;}
        if(readPendingLP()?.recordId===record.recordId)writePendingLP(null);
      }
      // 기다리는 사이 목록이 바뀌었을 수 있으므로 화면 목록과 이 탭의 사본 각각의 최신 값에서 그 날을 뺍니다.
      const others=list=>list.filter(r=>r?.day!==record.day);
      setRecords(others);
      const stored=read(STORE,null);
      const savedCopy=write(STORE,others(Array.isArray(stored)?stored:records));
      if(record.recordId?draft.recordId===record.recordId:record.day===today)setDraft(fresh());
      setFlash(savedCopy?"기록을 지웠어요."
        :record.recordId?"서버 기록은 지웠지만 이 브라우저의 사본을 지우지 못했어요.":"이 브라우저의 기록을 지우지 못했어요.");
      setViewDay("");
      go("history");
    },setFlash);
  }
  useEffect(()=>{
    if(!(page==="today"||(page==="record"&&!rewriting))||!dayRecord?.recordId)return;
    let active=true;
    request(`/records/${dayRecord.recordId}/lp?view=saved`).then(lp=>{
      if(!active||!lp.confirmed_emotion)return;
      const mood=moodId(lp.confirmed_emotion), tracks=lpTracks(lp.songs,mood);
      setRecords(old=>old.map(record=>record===dayRecord?{
        ...record,input:lp.text,mood,response:lp.mood_after??record.response??"",queue:tracks,trackIds:tracks.map(track=>track.id),tracks:lpStates(lp.songs),
      }:record));
    }).catch(()=>{if(active)setFlash("서버에서 LP를 불러오지 못해 브라우저에 저장된 기록을 표시해요.");});
    return ()=>{active=false;};
  },[page,viewDay,rewriting,dayRecord?.recordId]);

  useEffect(()=>{
    if(!recovery)return;
    const isCurrent=activeView();
    let active=true;
    const path=`/records/${recovery.recordId}`;
    Promise.all([request(`${path}/lp`),request(`${path}/post-listening`)]).then(([lp,state])=>{
      if(!active||!isCurrent())return;
      if(lp.draft_version!==recovery.draftVersion||state.draft_version!==recovery.draftVersion){
        writePendingLP(null);
        setRecovery(null);
        setFlash("기록이 바뀌어 임시 LP를 불러오지 못했어요.");
        return;
      }
      const mood=moodId(lp.confirmed_emotion);
      if(!mood||(!state.mood_asked_at&&state.mood_after==null)){
        writePendingLP(null);
        setRecovery(null);
        return;
      }
      const destination=moodDestination(state);
      const queue=lpTracks(lp.songs,mood), tracks=lpStates(lp.songs);
      reactionStates.current=tracks;
      setDraft({...fresh(),day:recovery.day,recordId:recovery.recordId,draftVersion:lp.draft_version,input:lp.text,mood,queue,tracks,
        response:state.mood_after??recovery.response??"",askMood:destination==="complete",
        engrave:queue.filter(track=>tracks[track.id]?.liked).map(track=>track.id)});
      setRecovery(null);
      go(destination,false);
    }).catch(error=>{
      if(!active||!isCurrent())return;
      if(error.status===404){
        writePendingLP(null);
        setRecovery(null);
      }else setRecoveryError("저장한 기분을 불러오지 못했어요. 다시 시도해주세요.");
    });
    return ()=>{active=false;};
  },[recovery]);

  useEffect(()=>{
    if(recovery&&!["complete","engrave"].includes(page))setRecovery(null);
  },[page,recovery]);

  async function run(work,onError){
    return runAfterReactions(pending,reactions,work,error=>{
      const message=error.name==="TimeoutError"?"서버 응답이 늦어지고 있어요. 다시 시도해주세요."
        :error instanceof TypeError?"서버에 연결할 수 없어요. 백엔드 실행 상태를 확인해주세요.":error.message;
      onError(message);
    },setBusy);
  }
  const confirmReplacement=()=>draft.replacing||!todaysRecord||window.confirm("오늘 저장한 기록을 지금 내용으로 바꿀까요?");

  async function saveReaction(id,action){
    const track=queue.find(song=>song.id===id);
    if(!track)return;
    const previous=reactionStates.current[id]??{};
    if(action==="finish"&&previous.completed)return;
    const next=nextTrackState(previous,action);
    const body=action==="finish"?{is_skipped:false,is_completed:true}
      :{is_liked:next.liked,is_skipped:next.skipped};
    try{
      const saved=await request(`/records/${draft.recordId}/songs/${track.order}`,"PATCH",{
        ...body,draft_version:draft.draftVersion,
      });
      reactionStates.current={...reactionStates.current,[id]:songState(saved)};
    }catch(error){
      if(error.status!==409||isStaleDraft(error))throw error;
      const lp=await request(`/records/${draft.recordId}/lp`);
      if(lp.draft_version!==draft.draftVersion)throw error;
      reactionStates.current=lpStates(lp.songs);
    }
    const tracks=reactionStates.current;
    setDraft(old=>old.queue===queue?{...old,tracks,engrave:old.engrave.filter(key=>tracks[key]?.liked)}:old);
  }
  async function saveCompletion(id){
    await saveReaction(id,"finish");
    if(!reactionStates.current[id]?.completed)throw new Error("완청 기록을 저장하지 못했어요. 아래 버튼을 눌러 다시 시도해주세요.");
    unsavedCompletions.current.delete(id);
  }
  function setReaction(id,action){
    if(pending.current)return;
    if(action==="finish"&&!queueCompletion(unsavedCompletions.current,id,reactionStates.current[id]?.completed))return;
    reactions.current=reactions.current.then(()=>action==="finish"?saveCompletion(id):saveReaction(id,action))
      .catch(error=>setFlash(isStaleDraft(error)?error.message:action==="finish"?"완청 기록을 저장하지 못했어요. 아래 버튼을 누르면 다시 저장해요.":"곡 반응을 저장하지 못했어요. 다시 시도해주세요."));
  }
  function analyze(words,kind){
    if(pending.current)return;
    setPick(null);
    if(classify(words).kind==="risk"){go("risk");return;}
    if(!confirmReplacement())return;
    setDraft({...fresh(),input:words,mode:kind,replacing:true});
    go("loading");
    return run(async()=>{
      const body={text:words.trim()};
      let record, output;
      try{
        record=await request("/records/analyze","POST",body);
        output=analysisResult(record);
      }catch(error){
        if(isRiskError(error)){go("risk",false);return;}
        if(error.status!==503||error.detail?.code!=="analysis_unavailable"||!error.detail.expected_draft)throw error;
        record=await request("/records","POST",{...body,expected_draft:error.detail.expected_draft});
        output=emptyResult;
        setFlash("자동 분석을 사용할 수 없어 감정을 직접 선택해주세요.");
      }
      patch({recordId:record.record_id,draftVersion:record.draft_version});
      setResult(output);
      go(output.kind,false);
    },failed);
  }
  function accept(id){
    if(classify(draft.input).kind==="risk"){go("risk");return;}
    if(pending.current||(!draft.recordId&&!confirmReplacement()))return;
    // 유형 검사 권유는 한 번만 (건너뛰어도 다시 묻지 않음). 위험 표현에서는 권하지 않음
    if(!parseTaste(read(TASTE_KEY,null))&&!account?.tasteOffered){
      // 서버가 이 계정의 처음 요청에만 claimed를 줌: 두 탭이 동시에 물어도 권유는 한 번 (#55 건호 리뷰)
      setAccount(old=>old&&{...old,tasteOffered:true});
      const isCurrent=activeView();
      let claimed=false;
      return run(async()=>{claimed=!!(await request("/me/taste-offer","POST"))?.claimed;},()=>{}).then(()=>{
        if(!isCurrent())return;
        if(!claimed)return recommendFor(id); // 다른 탭이 이미 권했거나 확인 실패: 권유 없이 추천
        patch({mood:id});
        go("taste-offer");
      });
    }
    return recommendFor(id);
  }
  // 검사 결과를 계정에 저장. 실패하면 결과 화면에 "다시 저장하기"가 나옴
  async function saveTaste(answers){
    if(tasteSavePending.current)return;
    tasteSavePending.current=true;
    const setSaveStatus=serverSaved=>setQuiz(q=>q?.answers===answers?{...q,serverSaved}:q);
    setSaveStatus("saving");
    try{
      await request("/me/taste","PUT",{answers});
      setSaveStatus(true);
    }catch(error){
      if(error.name==="AbortError")return;
      setSaveStatus(false);
      if(route()!=="taste-result")setFlash("검사 결과를 계정에 저장하지 못했어요. 마이 → Day Type에서 다시 저장할 수 있어요.");
    }finally{
      tasteSavePending.current=false;
    }
  }
  function startQuiz(from){
    if(tasteSavePending.current)return;
    setQuiz({pos:0,answers:Array(QUESTIONS.length).fill(null),from});
    go("taste-quiz");
  }
  function answerQuiz(choice){
    if(tasteSavePending.current)return;
    const answers=quiz.answers.with(QUESTION_ORDER[quiz.pos],choice);
    if(quiz.pos<QUESTIONS.length-1){setQuiz({...quiz,pos:quiz.pos+1,answers});return;}
    const taste={sides:scoreTaste(answers),answers,takenAt:new Date().toISOString()};
    const tasteSaved=write(TASTE_KEY,taste);
    setQuiz({...quiz,answers,taste,tasteSaved});
    saveTaste(answers);
    go("taste-result",false);
  }
  function showRecommendation(update){
    reactionStates.current=update.tracks;
    unsavedCompletions.current.clear();
    setCompletionSaveFailed(false);
    setRecommendationRecovery(null);
    writePendingLP(null);
    patch({...update,askMood:false,engrave:[]});
    setIndex(0);
    go("recommend");
  }
  function resumeRecommendation(){
    const isCurrent=activeView();
    return run(async()=>{
      const current=await loadDraftRecommendation(request,recommendationRecovery.recordId);
      if(!isCurrent())return;
      if(!current){
        setFlash("이어갈 추천이 아직 없어요. 감정을 다시 확인해 주세요.");
        return;
      }
      reasonSeq.current++;
      showRecommendation({...current,replacing:true,saved:false});
    },message=>{if(isCurrent())setFlash(message);});
  }
  function recommendFor(id,{taste=parseTaste(read(TASTE_KEY,null))}={}){
    if(pending.current)return;
    const view=navigation.current;
    const isCurrent=activeView();
    setRecommendationRecovery(null);
    return run(async()=>{
      let recordId=draft.recordId, draftVersion=draft.draftVersion, tracks, songs;
      if(!recordId||draft.saved){
        const record=await request("/records","POST",{text:draft.input.trim()});
        recordId=record.record_id;
        draftVersion=record.draft_version;
        patch({recordId,draftVersion,replacing:true,saved:false});
      }
      const label=moodInfo(id).label;
      const side=tasteSideFor(taste,label);
      try{
        const recommended=await request("/recommendations","POST",{
          record_id:recordId,draft_version:draftVersion,confirmed_emotion:label,...(side?{taste_side:side}:{}),
        });
        const lp=await request(`/records/${recordId}/lp`);
        if(lp.draft_version!==recommended.draft_version)throw new Error("기록이 바뀌었어요. 다시 확인해 주세요.");
        draftVersion=lp.draft_version;
        songs=lpTracks(lp.songs,id);
        tracks=lpStates(lp.songs);
      }catch(error){
        if(isCurrent())setRecommendationRecovery({recordId,view});
        throw error;
      }
      if(!isCurrent())return;
      showRecommendation({mood:id,queue:songs,tracks,draftVersion,response:""});
      // 이유 한 줄은 기다리지 않음: 단계 이름이 먼저 보이고, 응답이 오면 그 칸만 바꿈
      const seq=++reasonSeq.current;
      request(`/records/${recordId}/reasons`,"POST").then(data=>{
        const action=reasonsAction(latestDraft.current,recordId,route(),data,seq,reasonSeq.current);
        if(action?.type==="risk")go("risk");
        else if(action)setDraft(old=>{const q=applyReasons(old.queue,recordId,old.recordId,data);return q?{...old,queue:q}:old;});
      }).catch(()=>{});
    },setFlash);
  }
  function manual(){if(classify(draft.input).kind==="risk"){go("risk");return;}setPick(null);go("manual");}
  function failed(text){setMessage(text);go("failure");}
  // 녹음 → 서버 받아쓰기 + 감정 분석 + 저장 (POST /records/voice). 응답 형식은 /records/analyze와 같음
  function analyzeVoice(blob){
    if(pending.current||!confirmReplacement())return false; // 보내지 않음 → 녹음 화면이 이번 녹음을 버리고 대기로
    setPick(null);
    go("loading");
    return run(async()=>{
      let data;
      try{data=await request("/records/voice","POST",blob);}
      catch(error){
        if(isRiskError(error)){go("risk",false);return;} // 서버가 받아쓴 글을 저장 전에 막음
        // 인사말 한 마디(잡음에서 지어낸 글일 수 있음): 서버는 저장하지 않았음 → 받아쓴 글을 보여 주고 사용자가 고르게 함
        const heard=uncertainTranscript(error);
        if(heard===null)throw error;
        setDraft({...fresh(),input:heard,mode:"voice"});
        go("heard",false);
        return;
      }
      const output=analysisResult(data);
      setDraft({...fresh(),input:data.text,mode:"voice",replacing:true,recordId:data.record_id,draftVersion:data.draft_version});
      setResult(output);
      setFlash(`받아쓴 글: ${data.text}`);
      go(output.kind,false);
    },failed);
  }
  function selectTrack(i){setAutoStart(true);setIndex(i);go("player");}
  // 나의 LP·내역에서 저장한 곡 다시 듣기: 오늘 기록과 따로 두어 좋아요·완청을 바꾸지 않음
  function replayTracks(queue,i,day,desc=`${dateLabel(day)} 기록의 곡을 다시 들어요.`){setReplay({queue,index:i,day,desc,origin:page==="history"?"history":page==="my-lp"||page==="emotion-lp"?"my-lp":"record"});setAutoStart(true);go("replay");}
  function openEmotionLP(mood){setLpMood(mood);go("emotion-lp");}
  // 홈 바로가기. 나의 LP는 나의 LP 화면, 내역은 날짜별 기록 화면으로 갑니다.
  function openFromHome(to){
    if(pending.current)return;
    setRewriting(false);
    go(to==="lp"?"my-lp":to);
  }
  function prepareLP(response){
    patch({response,askMood:false,engrave:queue.filter(t=>reactionStates.current[t.id]?.liked).map(t=>t.id)});
    go("engrave",page!=="complete");
  }
  function persist(ids,next){
    if(!draft.mood)return;
    return run(async()=>{
      const day=draft.day??today;
      const path=`/records/${draft.recordId}`;
      await request(`${path}/engrave`,"POST",{
        draft_version:draft.draftVersion,
        recommend_orders:queue.filter(t=>ids.includes(t.id)).map(t=>t.order),
      });
      const lp=await request(`${path}/lp?view=saved`);
      const input=lp.text, mood=moodId(lp.confirmed_emotion), songs=lpTracks(lp.songs,mood), tracks=lpStates(lp.songs);
      ids=songs.filter(t=>tracks[t.id].engraved).map(t=>t.id);
      reactionStates.current=tracks;
      const record={...makeRecord({...draft,input,mood,day,queue:songs,tracks,engrave:ids}),queue:songs,recordId:draft.recordId,response:lp.mood_after??""};
      const nextRecords=[record,...records.filter(r=>r.day!==day)];
      setRecords(nextRecords);
      setRewriting(false);
      patch({tracks,saved:true});
      setViewDay(day);
      if(!write(STORE,nextRecords))setFlash("이 브라우저에 기록 목록을 저장할 수 없어요.");
      else{
        if(readPendingLP()?.recordId===draft.recordId)writePendingLP(null);
        if(next==="today")setFlash("LP판에 기록했어요.");
      }
      go(next);
    },setFlash);
  }
  function rememberMood(response){
    writePendingLP({recordId:draft.recordId,draftVersion:draft.draftVersion,day:draft.day??today,response});
  }
  function advanceToLP(continueWithSaved=false){
    const isCurrent=activeView();
    return run(async()=>{
      if(!isCurrent())return;
      // run이 진행 중인 좋아요·완청 PATCH를 모두 기다립니다.
      if(!continueWithSaved){
        await retryCompletions(unsavedCompletions.current,saveCompletion,isCurrent);
        if(!isCurrent())return;
        if(unsavedCompletions.current.size){
          setCompletionSaveFailed(true);
          setFlash("일부 완청 기록을 저장하지 못했어요.");
          return;
        }
      }
      const lp=await finishListeningForLP(request,draft.recordId,draft.draftVersion,isCurrent);
      if(!lp)return;
      reactionStates.current=lpStates(lp.songs);
      patch({tracks:reactionStates.current});
      setCompletionSaveFailed(false);
      prepareLP(lp.mood_after??"");
    },message=>{if(isCurrent())setFlash(message);});
  }
  function submitMood(response){
    if(!draft.askMood||!response)return;
    const isCurrent=activeView();
    return run(async()=>{
      if(!isCurrent())return;
      const path=`/records/${draft.recordId}`;
      rememberMood(response);
      patch({response});
      const saved=await saveMoodAnswer(request,path,response,draft.draftVersion);
      if(isCurrent())prepareLP(saved.mood_after);
    },message=>{if(isCurrent())setFlash(message);});
  }
  useEffect(()=>{
    if(recovery)return;
    if(page==="complete"&&!draft.askMood){
      const saved=readPendingLP();
      if(saved){setRecoveryError("");setRecovery(saved);return;}
    }
    if(["recommend","player","complete","engrave"].includes(page)&&!draft.mood)go("record",false);
    if(page==="emotion-lp"&&!lpMood)go("my-lp",false); // 새로고침하면 고른 감정이 사라지므로 나의 LP로
    if(page==="replay"&&!replay)go("history",false); // 새로고침하면 다시 듣기 목록이 사라지므로 내역으로
    if(page==="heard"&&!draft.input)go("record",false); // 새로고침 등으로 받아쓴 글이 사라지면 기록 화면으로
    // 유형 검사 화면: 추천 흐름이면 고른 감정이 있어야 하고, 검사 진행·결과가 없으면 처음으로
    const fromDaytype=["daytype","welcome"].includes(quiz?.from); // 감정을 고르지 않고 시작한 검사
    if(page==="taste-offer"&&!draft.mood)go("record",false);
    if(page==="taste-quiz"&&!quiz)go(draft.mood?"taste-offer":"daytype",false);
    if(["taste-quiz","taste-result"].includes(page)&&!fromDaytype&&!draft.mood)go("record",false);
    if(page==="taste-result"&&!quiz?.taste&&!parseTaste(read(TASTE_KEY,null)))go(draft.mood?"taste-offer":"daytype",false);
    if(page==="voice"&&!agreed)go("consent",false);
    if(page==="complete"&&draft.mood&&!draft.askMood)go("recommend",false);
    if(page!=="complete"&&draft.askMood)patch({askMood:false});
  },[page,draft.mood,draft.askMood,agreed,recovery,quiz,replay,lpMood]);
  // 캐릭터는 계정에 저장해 다른 기기에서도 같게 보임. 저장 규칙(마지막 누른 것만, 실패하면 저장된 값으로)은 pet.js
  const choosePet=next=>{if(account)petSaver.current.choose(next,account.pet);};
  // 탭이 로그인 요청 하나만 처리하도록 잠그고, 서버 내역과 취향으로 사본을 채웁니다.
  async function signIn(mode,credentials){
    if(signingIn.current)throw new Error("로그인 요청을 확인 중이에요. 잠시 후 다시 시도해 주세요.");
    signingIn.current=true;
    try{
      const data=await request(`/auth/${mode}`,"POST",credentials);
      if(!data?.token||!data.login_id)throw new Error("서버에서 로그인 세션을 받지 못했어요.");
      setSession(data.token,()=>endSession(true));
      await enterAccount(data.login_id);
      setDraft(fresh());
      go(pageAfterSignIn(mode),false);
    }catch(error){logout();throw error;}
    finally{signingIn.current=false;}
  }
  // 로그인 직후와 새로고침 뒤: 서버의 계정·내역·취향으로 화면을 채움
  async function enterAccount(loginId){
    const [me,history,taste]=await Promise.all([request("/me"),request("/me/records"),request("/me/taste")]);
    loginId??=me?.login_id;
    if(!loginId)throw new Error("서버에서 계정 정보를 받지 못했어요.");
    claimTab(loginId);
    const server=historyRecords(history), days=new Set(server.map(r=>r.day)), local=read(STORE,[]);
    // 시연 모드 기록(서버 ID 없음)만 이 탭 사본에서 이어 씀
    const merged=[...server,...(Array.isArray(local)?local:[]).filter(r=>r&&!r.recordId&&typeof r.day==="string"&&!days.has(r.day))];
    write(STORE,merged);
    write(TASTE_KEY,tasteFromServer(taste));
    setRecords(merged);
    petSaver.current.reset(petOf(me?.pet));
    setAccount({loginId,tasteOffered:!!me?.taste_offered,pet:petOf(me?.pet)});
  }
  // 새로고침: 이 탭에 남은 토큰으로 로그인을 이어 감. 보던 화면(주소)은 그대로 둠.
  // 세션이 끝났으면(401) 세션 만료 처리로 로그인 화면, 서버에 닿지 못하면 토큰만 비우고 로그인 화면
  useEffect(()=>{
    const saved=savedSession();
    if(!saved)return;
    setSession(saved,()=>endSession(true));
    enterAccount().then(()=>setRestoring(false),()=>{setSession(null);setRestoring(false);});
  },[]);
  // 로그아웃·세션 만료: 서버를 기다리지 않고 토큰·사본을 지운 뒤 새로고침해 화면 상태도 비움
  function endSession(expired=false){
    logout();
    clearAppData();
    location.hash=expired?"#/login?expired":"#/login";
    location.reload();
  }
  const optionalVoice=()=>{patch({mode:"voice"});go(agreed?"voice":"consent");};

  const rewardCard=account&&dayRecord?.recordId&&(page==="today"||page==="engraved"||showTodayLP)
    ? <MinihomeReward key={dayRecord.day} day={dayRecord.day}/> : null;
  // 그날의 LP판: 오늘이면 기록 탭에서 재기록하기, 지난 날짜면 내역에서
  function dayLP(record,day){
    const isToday=day===today;
    return <DailyLP record={record} day={day} today={today} onPlay={replayTracks} reward={rewardCard}>
      <div className="actions">{isToday&&record&&<Btn onClick={startRewrite}>재기록하기</Btn>}
        <Btn variant="secondary" onClick={()=>go("history")}>지난 기록 보기</Btn>
        {!record&&<Btn onClick={startNew}>오늘을 기록하기</Btn>}
        {record&&<button className="link danger" disabled={busy} onClick={()=>deleteRecord(record)}>이 기록 삭제</button>}
      </div>
    </DailyLP>;
  }

  function screen(){
    if(restoring)return <p className="notice" role="status">로그인 상태를 확인하고 있어요.</p>;
    if(recovery&&["complete","engrave"].includes(page))return <>
      <Heading title="저장한 감상 후 기분 불러오기"/>
      {recoveryError?<><Notice>{recoveryError}</Notice><div className="actions">
        <Btn onClick={()=>{setRecoveryError("");setRecovery({...recovery});}}>다시 시도</Btn>
        <Btn variant="secondary" onClick={()=>{setRecovery(null);go("record",false);}}>기록 화면으로 돌아가기</Btn>
      </div></>
        :<p role="status">서버에서 LP 기록을 확인하고 있어요.</p>}
    </>;
    // 감정을 고르는 순간 이유 요청이 나가므로, 고르는 버튼 위에서 보여 줌 (건호 리뷰 #27)
    const claudeNotice=<Notice>감정을 고르면 곡마다 이유 한 줄을 Claude API(Anthropic)가 만들어요. 고른 감정, 추천곡의 순서·단계·밝기·에너지, 최근 7일의 날짜별 감정만 보내고 일기 글은 보내지 않아요.</Notice>;
    switch(page){
      case "minihome":return <><Heading title="미니홈피" desc="기록으로 받은 아이템으로 나만의 방을 꾸며보세요."/><Minihome/></>;
      case "audio-library":return <AudioLibrary/>;
      case "start":if(account)return <Home records={records} today={today} pet={pet} onRecord={()=>openFromHome("record")} onOpen={openFromHome}/>;
        // 새로고침 후 계정을 다시 불러오는 동안은 버튼 없이 하늘만(로그인 버튼이 잠깐 보였다 사라지지 않게)
        if(restoring)return <Sky className="start"/>;
        return <Start onLogin={()=>go("login")} onSignup={()=>go("signup")}/>;
      case "login":case "signup":return <Sky className="auth-sky"><Auth key={page} mode={page} onSignedIn={signIn} onSwitch={()=>go(page==="login"?"signup":"login",false)}/></Sky>;
      case "withdraw":return <Withdraw onDone={()=>{setSession(null);clearAppData();location.hash="#/login?withdrawn";location.reload();}}/>;
      case "survey":return <Survey hasTaste={!!parseTaste(read(TASTE_KEY,null))} onFlash={setFlash}/>;
      case "record":if(showTodayLP)return dayLP(dayRecord,today);
        return <><Heading title={rewriting?"오늘 다시 기록하기":"오늘의 기록"} desc={rewriting?"새로 기록을 마치면 오늘의 LP판이 이 기록으로 바뀌어요.":undefined}/>
          <RecordComposer value={draft.input} busy={busy} onChange={value=>patch({input:value,mode:"text",recordId:null})}
            onComplete={value=>analyze(value,"text")} onVoice={optionalVoice}>
            {rewriting&&records.some(record=>record.day===today)&&<button type="button" className="link" onClick={()=>{setRewriting(false);setDraft(fresh());}}>오늘의 LP판으로 돌아가기</button>}
          </RecordComposer></>;
      case "consent":return <><Heading title="음성 녹음 동의" desc="녹음을 시작하기 전에 확인해주세요."/><div className="surface consent"><Icon name="shield" size={32}/><h2>원본 음성은 저장하지 않아요</h2><p>녹음은 받아쓰기와 감정 추정을 위해 서버로 한 번 보내요. 서버는 받아쓴 글과 감정 결과를 저장해요. 녹음을 종료하거나 화면에서 나가면 마이크를 닫아요.</p><label className="checkline"><input type="checkbox" checked={agreed} onChange={e=>setAgreed(e.target.checked)}/> 안내를 읽고 마이크 사용에 동의해요.</label></div><div className="actions"><Btn disabled={!agreed} onClick={()=>go("voice")}>녹음 화면으로</Btn><Btn variant="secondary" onClick={()=>go("record")}>글로 기록하기</Btn></div></>;
      case "voice":return <Voice onAnalyze={analyzeVoice} onFail={failed} onBack={()=>go("record")}/>;
      case "loading":return <><Heading title="감정 분석 중" desc="오늘의 마음을 살펴보고 있어요."/><LP playing/><div className="dots" role="status" aria-label="분석 중"><i/><i/><i/></div><Notice>서버에서 입력한 글을 분석하고 있어요.</Notice></>;
      case "high":return <EmotionConfirmation mood={result.candidates[0]} onConfirm={accept} onManual={manual}/>;
      case "medium":return <><Heading title={PAGES.medium[0]} desc="기록에서 가까운 두 가지 감정을 골랐어요."/><LP/>{claudeNotice}<MoodSelect ids={result.candidates.length?result.candidates:["steady","low"]} stack onPick={accept}/><div className="actions"><button className="link" onClick={manual}>다른 감정 선택</button></div></>;
      case "low":case "manual":return <><Heading title={PAGES[page][0]} desc={page==="low"?"기록만으로는 판단하기 어려워요. 가까운 감정을 골라주세요.":"지금 마음에 가까운 감정을 하나 골라주세요."}/><LP/>{claudeNotice}<MoodSelect active={pick} onPick={id=>page==="low"?accept(id):setPick(id)}/>{page==="manual"&&<div className="actions"><Btn disabled={!pick} onClick={()=>accept(pick)}>선택 완료</Btn></div>}</>;
      case "recommend":return <><Heading title="오늘의 추천 음악"/><div className="center mood-row"><MoodConfirm id={draft.mood}/></div>
        <RecommendationCards items={queue} states={draft.tracks} onLike={id=>setReaction(id,"like")} onPlay={selectTrack}/>
        {completionSaveFailed&&<Notice kind="warn">일부 완청을 저장하지 못했어요. 다시 시도하거나 저장된 기록으로 계속할 수 있어요.</Notice>}
        <div className="actions"><Btn disabled={busy} onClick={()=>advanceToLP()}>{liked.length?"LP에 담을 곡 고르기":"오늘 기록 저장하기"}</Btn>
          {completionSaveFailed&&<Btn disabled={busy} variant="secondary" onClick={()=>advanceToLP(true)}>저장된 기록으로 계속</Btn>}
        </div></>;
      case "replay":return replay&&<Player key={`${replay.day}:${replay.queue[0]?.id}`} replay desc={replay.desc} queue={replay.queue} index={replay.index} onIndex={i=>setReplay(r=>({...r,index:i}))} onAction={()=>{}} onRecommend={()=>{}} autoStart={autoStart} onAutoStarted={()=>setAutoStart(false)}/>;
      case "player":return <Player queue={queue} index={index} onIndex={setIndex} onAction={setReaction} onRecommend={()=>go("recommend")} states={draft.tracks} autoStart={autoStart} onAutoStarted={()=>setAutoStart(false)}/>;
      case "complete":return draft.askMood&&<><Heading title="감상 완료"/><LP done/><p className="counter">{count}곡 감상 완료</p><div className="heading compact"><h2>음악을 듣고 난 지금 기분은 어떤가요?</h2></div><div className="actions">{RESPONSES.map(x=><Btn key={x} disabled={busy} variant={draft.response===x?"primary":"secondary"} aria-pressed={draft.response===x} onClick={()=>{rememberMood(x);patch({response:x});}}>{x}</Btn>)}<Btn disabled={busy||!draft.response} onClick={()=>submitMood(draft.response)}>계속하기</Btn><button className="link" disabled={busy} onClick={()=>submitMood(NO_MOOD_RESPONSE)}>건너뛰기</button></div></>;
      case "engrave":return <><Heading title={liked.length?"LP에 담을 곡 고르기":"오늘 기록 저장하기"} desc={liked.length?"좋아요한 곡 중 LP판에 남길 곡을 골라주세요.":"좋아요한 곡이 없어요. 감정과 기록만 남길 수 있어요."}/><LP/>{liked.length>0&&<div className="surface mini-list">{liked.map(t=><label className="checkline" key={t.id}><input type="checkbox" checked={draft.engrave.includes(t.id)} onChange={e=>setDraft(d=>({...d,engrave:e.target.checked?[...d.engrave,t.id]:d.engrave.filter(id=>id!==t.id)}))}/>{t.title}</label>)}</div>}<div className="actions"><Btn disabled={!draft.engrave.length} onClick={()=>persist(draft.engrave,"today")}>고른 곡 LP에 담기</Btn><Btn variant="secondary" onClick={()=>persist([],"today")}>기록만 저장하기</Btn></div></>;
      case "engraved":return <><Heading title="LP에 담기 완료" desc={`${Object.values(viewRecord?.tracks??{}).filter(t=>t.engraved).length}곡을 LP판에 담았어요.`}/>{rewardCard}<LP done/><div className="surface mini-list">{(viewRecord?.trackIds??[]).filter(id=>viewRecord?.tracks[id]?.engraved).map(id=><p key={id}><Icon name="check" size={16}/>{savedTrack(viewRecord,id)?.title}</p>)}</div><div className="actions"><Btn onClick={()=>goToday(viewDay||today)}>LP판 보기</Btn></div></>;
      case "today":return dayLP(viewRecord,viewDay||today);
      case "emotion-lp":return lpMood&&<EmotionLP key={`${account.loginId}:${lpMood}`} mood={lpMood} onPlay={(tracks,i)=>replayTracks(tracks,i,`lp:${lpMood}`,`${moodInfo(lpMood).label} LP의 곡을 들어요.`)}/>;
      case "my-lp":return <MyLPPage onOpen={openEmotionLP}/>;
      case "history":return <HistoryLPView key={account.loginId} owner={account.loginId} refreshKey={records} month={month} today={today} pet={pet}
        onMonthChange={setMonth} onSelect={day=>{if(day)revealCalendarDay();}} onPlay={replayTracks}
        onRewrite={startRewrite} onStart={startNew} onDelete={deleteRecord} busy={busy}
        rewardFor={record=><MinihomeReward key={`${account.loginId}:${record.day}`} day={record.day}/>}/>;
      case "me":return <><Heading title="마이페이지" desc="기록과 내 계정을 관리해요."/><ReviewMe records={records} month={today.slice(0,7)} pet={pet} onOpen={to=>{if(to!=="daytype")setMonth(today.slice(0,7));go(to);}}/><div className="surface"><h2>내 캐릭터</h2><p className="small">홈의 이번 주의 기록과 날짜별 기록 달력에 기록한 날마다 이 캐릭터가 그날의 감정 얼굴로 나와요. 다른 기기에서도 같아요.</p><div className="pet-picker">{PETS.map(p=><button key={p.id} type="button" className="pet-option" aria-pressed={pet===p.id} disabled={!account} onClick={()=>choosePet(p.id)}><PetFace pet={p.id} mood="good"/><span>{p.label}</span></button>)}</div></div><div className="surface"><h2>내 계정</h2><p>로그인 아이디 <strong className="account-id">{account?.loginId}</strong></p><div className="actions"><Btn onClick={()=>go("survey")}>평가 설문하기</Btn><Btn variant="secondary" onClick={()=>endSession()}>로그아웃</Btn></div><p className="small">로그아웃하면 이 기기에 남은 기록 사본을 지워요. 서버에 저장한 기록은 다시 로그인하면 볼 수 있어요.</p><button className="link danger" onClick={()=>go("withdraw")}>회원 탈퇴</button></div></>;
      case "monthly-mood":{
        const stats=monthlyMood(thisMonth),max=Math.max(1,...stats.map(x=>x.count)),mainMood=[...stats].sort((a,b)=>b.count-a.count)[0];
        return <><Heading title="월간 감정 분석" desc="저장한 기록의 감정을 모았어요."/><MonthSelect month={month} onChange={setMonth}/>{thisMonth.length?<div className="surface"><div className="month-character"><span style={{background:mainMood.color}}><MoodIcon id={mainMood.id} size={38}/></span><p>가장 많이 기록한 감정</p><strong>{mainMood.label}</strong></div>{stats.map(m=><div key={m.id} className="stats"><Mood id={m.id}/><div><i style={{width:`${m.count/max*100}%`,background:m.hue}}/></div><span>{m.count}일</span></div>)}</div>:<div className="empty"><SpotArt name="empty-crate"/><p>이 달에는 감정 기록이 없어요.</p></div>}<Notice>감정 분포를 보여주는 요약이에요. 성격이나 건강 상태를 판단하지 않아요.</Notice></>;
      }
      case "monthly-music":{const list=monthlyMusic(thisMonth);return <><Heading title="월간 음악 취향" desc="내가 좋아요하거나 끝까지 들은 시연 곡의 기록이에요."/><MonthSelect month={month} onChange={setMonth}/>{list.length?<div className="cards">{list.map(t=><div className="track-card" key={t.id}><div className="track-body"><strong>{t.title}</strong><small>완청 {t.completed} · 좋아요 {t.liked} · LP에 담음 {t.engraved}</small></div></div>)}</div>:<div className="empty"><SpotArt name="empty-crate"/><p>이 달에는 감상 기록이 없어요.</p></div>}</>;}
      case "taste-welcome":return <><Heading title="당신의 음악 취향이 궁금해요" desc="당신이 좋아하는 음악을 조금씩 알아갈게요."/><LP/><div className="actions"><Btn disabled={savingTaste} onClick={()=>startQuiz("welcome")}>시작하기</Btn><button type="button" className="link" onClick={()=>go("record")}>나중에 할게요</button></div></>;
      case "taste-offer":return <><Heading title="1분 검사로 더 맞는 노래를 골라 드려요" desc="12문항 · 둘 중 하나 고르기"/><LP/><div className="actions"><Btn disabled={busy||savingTaste} onClick={()=>startQuiz("flow")}>검사하기</Btn><Btn disabled={busy} variant="secondary" onClick={()=>recommendFor(draft.mood,{taste:null})}>건너뛰기</Btn></div></>;
      case "taste-quiz":return quiz&&<TasteQuestion questionIndex={QUESTION_ORDER[quiz.pos]} position={quiz.pos} onAnswer={answerQuiz}/>;
      case "taste-result":{
        const taste=quiz?.taste??parseTaste(read(TASTE_KEY,null));
        if(!taste)return null;
        const toFlow=!["daytype","welcome"].includes(quiz?.from)&&draft.mood;
        return <><Heading title="나의 취향 유형"/><TasteCard taste={taste} pet={pet}/>
          {quiz?.serverSaved===false&&<><Notice kind="warn">검사 결과를 계정에 저장하지 못했어요. 이 기기에서는 이번 결과로 추천하지만, 다시 로그인하면 사라져요.</Notice>
            <div className="actions"><Btn variant="secondary" onClick={()=>saveTaste(quiz.answers)}>다시 저장하기</Btn></div></>}
          {quiz?.serverSaved==="saving"&&<p className="notice" role="status">결과를 계정에 저장하고 있어요.</p>}
          {quiz?.tasteSaved===false&&<Notice kind="warn">검사 결과를 이 브라우저에 저장하지 못했어요. 이번 검사에서만 사용할 수 있어요.</Notice>}
          <div className="actions">{toFlow?<Btn disabled={busy||savingTaste} onClick={()=>recommendFor(draft.mood,{taste})}>추천 받으러 가기</Btn>
            :quiz?.from==="welcome"?<Btn disabled={savingTaste} onClick={()=>go("record")}>기록 시작하기</Btn>
            :<Btn disabled={savingTaste} onClick={()=>go("daytype")}>확인</Btn>}</div></>;
      }
      case "daytype":{const summary=dayType(todaysRecord?.mood),taste=parseTaste(read(TASTE_KEY,null));return <><Heading title="Day Type" desc="오늘 남긴 기록으로 하루를 돌아봐요."/>{quiz?.serverSaved===false&&<><Notice kind="warn">검사 결과를 계정에 저장하지 못했어요. 다시 로그인하면 사라져요.</Notice><div className="actions"><Btn variant="secondary" onClick={()=>saveTaste(quiz.answers)}>다시 저장하기</Btn></div></>}{quiz?.serverSaved==="saving"&&<p className="notice" role="status">결과를 계정에 저장하고 있어요.</p>}{taste?<><TasteCard taste={taste} pet={pet}/><div className="actions"><Btn disabled={savingTaste} variant="secondary" onClick={()=>startQuiz("daytype")}>다시 검사하기</Btn></div></>:<div className="actions"><Btn disabled={savingTaste} variant="secondary" onClick={()=>startQuiz("daytype")}>유형 검사하기</Btn></div>}<LP/>{summary?<div className="surface center"><h2>{summary.title}</h2><Mood id={todaysRecord.mood}/></div>:<div className="empty"><SpotArt name="empty-crate"/><p>오늘의 LP판을 저장하면 이곳에서 볼 수 있어요.</p></div>}<div className="actions"><Btn variant="secondary" onClick={()=>goToday(today)}>오늘의 LP판 보기</Btn></div></>;}
      case "heard":return <><Heading title="이렇게 들었어요" desc="소리가 짧거나 주변 소리일 수 있어서 아직 저장하지 않았어요."/><div className="surface center"><h2>“{draft.input}”</h2></div><div className="actions"><Btn onClick={manual}>이대로 기록하기</Btn><Btn variant="secondary" onClick={()=>go("voice")}>다시 녹음하기</Btn><button className="link" onClick={()=>go("record")}>글로 기록하기</button></div><Notice>이대로 기록하면 감정을 직접 골라 주세요. 다시 녹음하거나 나가면 오늘 기록은 그대로예요.</Notice></>;
      case "failure":return <><Heading title={PAGES.failure[0]} desc={message||"지금 마음은 직접 고를 수 있어요."}/><SpotArt name="pause-turntable" className="status-art"/><div className="actions"><Btn onClick={manual}>감정 직접 선택</Btn><Btn variant="secondary" onClick={()=>go("record")}>글로 다시 기록하기</Btn></div></>;
      case "risk":return <><Heading title="도움을 받을 수 있어요" desc="지금 힘들다면 혼자 감당하지 않아도 돼요."/><div className="surface"><h2>한국 자살예방상담전화</h2><p>109에서 24시간 상담을 받을 수 있어요. 지금 바로 안전을 지키기 어렵다면 119에 연락하세요.</p><div className="actions"><a className="btn primary" href="tel:109">109에 전화하기</a><a className="btn secondary" href="https://www.129.go.kr/109" target="_blank" rel="noreferrer">공식 상담 안내 보기</a></div></div><Notice>이 화면은 일부 문구를 확인하는 안내 시연이에요. 앱이 위기 여부를 진단하거나 상담을 연결해주지는 않아요.</Notice><div className="actions"><Btn variant="secondary" onClick={startNew}>기록 화면으로</Btn></div></>;
      case "error":return <><Heading title="문제가 발생했어요" desc={message||"현재 화면을 다시 열어주세요."}/><SpotArt name="pause-turntable" className="status-art"/><div className="actions"><Btn onClick={()=>{const p=navStack.at(-1);if(p&&p!=="error")back();else go("record");}}>다시 시도</Btn><Btn variant="secondary" onClick={()=>go("start")}>처음으로</Btn></div></>;
      default:return null;
    }
  }
  const pendingMood=!restoring&&!recovery&&showsPendingLP(page,!!account)?readPendingLP():null;
  const banner=bannerFor(page);
  const isHome=page==="start"&&!!account&&!restoring;
  const isGuestStart=page==="start"&&!isHome; // 로그인 전 첫 화면: 머리줄 없이 화면 전체가 그림
  const isSky=isGuestStart||page==="login"||page==="signup"; // 보라 하늘 배경 화면(로그인·회원가입은 머리줄을 하늘 위에 띄움)
  const tabs=!restoring&&showsTabs(page,!!account),active=activeTab(page,replay?.origin);
  return <div className="layout">
    <div className={`phone${page==="minihome"?" minihome-phone":""}${isHome?" home-phone":""}${isGuestStart?" start-phone":""}${isSky?" sky-phone":""}`}>
      <AppHeader page={page} loggedIn={!!account&&!restoring} onBack={back} onHome={()=>{if(!pending.current)go("start");}}
        onMe={()=>{if(!pending.current){setRewriting(false);go("me");}}}/>
      <main ref={main} className={`screen page-${page}${isHome?" page-home":""}${tabs?" with-tabs":""}`} inert={busy?"":undefined} aria-busy={busy}>
        {banner&&<Banner key={banner} name={banner}/>}
        {pendingMood&&<Btn variant="secondary" onClick={()=>{setRecoveryError("");setRecovery(pendingMood);go("complete");}}>감상 후 기록 이어서 하기</Btn>}
        {screen()}
        {recommendationRecovery?.view===navigation.current&&recommendationRecovery.recordId===draft.recordId&&
          <div className="actions"><Btn variant="secondary" disabled={busy} onClick={resumeRecommendation}>현재 초안의 추천 이어보기</Btn></div>}
      </main>
      {tabs&&<nav className="bottom-nav" aria-label="주 메뉴">{TABS.map(([id,label,ico])=><button key={id} aria-current={active===id?"page":undefined} onClick={()=>{if(pending.current)return;setRewriting(false);go(id);}}><TabIcon id={id} name={ico}/><span>{label}</span></button>)}</nav>}
      {flash&&<div className="toast" role="status">{flash}</div>}
    </div>
  </div>;
}

// UI 검증에서도 실제 화면과 같은 컴포넌트를 사용합니다.
export {AppHeader, TabIcon, Player, EmotionTrack, pageAfterSignIn, showsPendingLP, showsTabs, activeTab, DailyLP, HistoryCalendar, HistoryLPContent, HistoryLPView, EmotionShelf, MyLPPage, pageFromHash, EmotionConfirmation, Auth, TasteCard, TasteQuestion, RecordComposer, RecommendationCards, SavedTracks, LikeButton, IconAction};
