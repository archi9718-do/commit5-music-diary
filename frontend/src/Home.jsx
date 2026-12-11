import React, {useState} from "react";
import {moodInfo, weekDays} from "./domain.js";

// 메인(홈) 화면: 상단 그림 → 기록하기 → 나의 LP·내역·미니홈피 → 이번 주의 기록
// 그림은 public/images/의 home-*.webp·deco-*.webp를 먼저 쓰고, 없으면 기존 그림이나 아래 픽셀 그림으로 대신합니다.
const IMG=`${import.meta.env?.BASE_URL??"/"}images/`;
const HERO_SOURCES=[430,860,1290].map(width=>`${IMG}home-hero-${width}.webp ${width}w`).concat(`${IMG}home-hero.webp 1670w`).join(", ");
const HERO_SIZES="(min-width:600px) and (pointer:coarse) 600px, (max-width:480px) 100vw, 424px";
const WEEK_LABELS=["월","화","수","목","금","토","일"];

// 문자 한 칸 = 픽셀 한 칸. 색이 없는 문자(.)는 투명
const PIXELS={
  note:{rows:[
    "..ooooooo",
    "..ooooooo",
    "..o.....o",
    "..o.....o",
    "..o.....o",
    "ooo...ooo",
    "ooo...ooo",
  ],colors:{o:"#9c7fd6"}},
  cloud:{rows:[
    "......oooo......",
    ".....owwwwo.....",
    "..ooowwwwwwooo..",
    ".owwwwwwwwwwwwo.",
    "owwwwwwwwwwwwwwo",
    "osssssssssssssso",
    ".oooooooooooooo.",
  ],colors:{o:"#d9c6f2",w:"#fbf4ff",s:"#f1e4fb"}},
};

function Pixels({name,className}){
  const {rows,colors}=PIXELS[name];
  return <svg className={className} viewBox={`0 0 ${rows[0].length} ${rows.length}`} shapeRendering="crispEdges" aria-hidden="true" focusable="false">
    {rows.flatMap((row,y)=>[...row].map((c,x)=>colors[c]&&<rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={colors[c]}/>))}
  </svg>;
}

// 반응형 그림이 실패하면 먼저 원본을 시도하고, 원본도 없으면 다음 그림으로 넘어갑니다.
// sizes·srcSet을 src보다 먼저 설정해 WebKit에서 큰 원본까지 중복 요청하지 않게 합니다.
export function ArtChain({names,className,srcSet,sizes,children=null}){
  const [index,setIndex]=useState(0);
  const [useSources,setUseSources]=useState(true);
  if(index>=names.length)return children;
  const sources=index===0&&useSources?srcSet:undefined;
  return <img key={`${index}-${sources?"responsive":"single"}`} className={className} sizes={sources?sizes:undefined} srcSet={sources} src={`${IMG}${names[index]}.webp`} alt="" draggable="false" onError={()=>sources?setUseSources(false):setIndex(i=>i+1)}/>;
}

// 장식(음표·구름): deco-<이름>.webp가 없으면 픽셀 그림
function Deco({name,className}){
  return <ArtChain names={[`deco-${name}`]} className={className}><Pixels name={name} className={className}/></ArtChain>;
}

const SHORTCUTS=[
  ["lp","나의 LP",["home-icon-lp","lp"]],
  ["history","내역",["home-icon-history","icon-list"]],
  ["minihome","미니홈피",["home-icon-minihome","icon-home"]],
];

// 네 글자 감정 이름(가라앉음)은 칸이 좁을 때(배율 150%·200%) 옆 칸 글자와 겹치지 않게 가운데에서만 줄을 나눔.
function moodLabelLines(label) {
  return label.length >= 4 ? [label.slice(0, 2), <wbr key="wbr"/>, label.slice(2)] : label;
}

// 이번 주의 기록: 가로 한 줄 7칸. 칸마다 요일 글자 + 내 캐릭터(강아지·고양이·햄스터)의 그날 감정 얼굴 + 감정 이름
// (기록 없는 날은 옅은 빈 동그라미). 얼굴은 24칸 높이 픽셀 그림(pet-*-px-*, 1배), 없으면 원래 얼굴 그림, 그것도 없으면 감정 LP 스티커
export function WeekRecords({records=[],today,pet="dog"}){
  const byDay=new Map(records.filter(r=>r?.day).map(r=>[r.day,r]));
  const days=weekDays(today);
  return <section className="home-week" aria-labelledby="home-week-title">
    <h2 id="home-week-title"><Spark/>이번 주의 기록<Spark/></h2>
    <ol className="home-week-days">{days.map((day,i)=>{
      const record=byDay.get(day),future=day>today,m=record&&moodInfo(record.mood);
      const [,mm,dd]=day.split("-");
      const label=m?m.label:future?"":"기록 없음";
      // 화면 읽기 프로그램은 아래 숨김 글자를 읽고, 보이는 요일·그림은 건너뜁니다.
      const spoken=`${WEEK_LABELS[i]}요일 ${Number(mm)}월 ${Number(dd)}일${day===today?" 오늘":""}${label?` ${m?`${label} 기록`:label}`:""}`;
      return <li key={day} className={`home-day${day===today?" today":""}${future?" future":""}${m?" has-record":" no-record"}`}
        style={m?{"--mood-ink":m.hue}:undefined}>
        <span className="sr-only">{spoken}</span>
        <span className="home-day-dow" aria-hidden="true">{WEEK_LABELS[i]}</span>
        {m?<span className="home-day-face" aria-hidden="true"><ArtChain key={`${pet}-${m.id}`} names={[`pet-${pet}-px-${m.id}`,`pet-${pet}-face-${m.id}`,`lp-sticker-${m.id}`]} className="home-day-pet"/></span>
          :<span className="home-day-face" aria-hidden="true"><ArtChain names={["week-blank","lp-sticker-blank"]} className="home-day-blank"/></span>}
        <span className="home-day-mood" aria-hidden="true">{m?moodLabelLines(m.label):""}</span>
      </li>;
    })}</ol>
  </section>;
}

function Spark({className=""}){return <img className={`home-spark ${className}`.trim()} src={`${IMG}sparkle.webp`} alt="" aria-hidden="true" draggable="false"/>;}

export default function Home({records,today,pet,onRecord,onOpen}){
  return <div className="home">
    <h1 className="sr-only" tabIndex={-1}>MoodWave 홈</h1>
    <div className="home-hero" aria-hidden="true"><ArtChain names={["home-hero","start-hero"]} className="home-hero-art" srcSet={HERO_SOURCES} sizes={HERO_SIZES}/></div>
    <div className="home-record-wrap">
      <span className="home-deco" aria-hidden="true">
        <Deco name="note" className="deco-note n1"/><Deco name="note" className="deco-note n2"/>
        <Spark className="s1"/><Spark className="s2"/><Spark className="s3"/>
      </span>
      <button type="button" className="home-record" onClick={onRecord}>
        <ArtChain names={["home-icon-record","icon-pencil"]} className="home-record-icon"/>
        <span>기록하기</span>
      </button>
    </div>
    <nav className="home-shortcuts" aria-label="바로가기">
      {SHORTCUTS.map(([id,label,art])=><button key={id} type="button" className={`home-shortcut shortcut-${id}`} onClick={()=>onOpen(id)}>
        <span className="home-shortcut-circle" aria-hidden="true"><ArtChain names={art} className="home-shortcut-icon"/></span>
        <span className="home-shortcut-label">{label}</span>
      </button>)}
    </nav>
    <WeekRecords records={records} today={today} pet={pet}/>
    <span className="home-clouds" aria-hidden="true"><Deco name="cloud" className="deco-cloud c1"/><Deco name="cloud" className="deco-cloud c2"/></span>
  </div>;
}
