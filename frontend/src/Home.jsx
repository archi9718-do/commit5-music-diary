import React, {useState} from "react";
import {moodInfo, weekDays} from "./domain.js";

// 메인(홈) 화면: 상단 그림 → 기록하기 → 감정LP·내역·미니홈피 → 이번 주의 기록
// 그림은 public/images/의 home-*.webp, weather-*.webp를 먼저 쓰고, 없으면 기존 그림이나 아래 픽셀 그림으로 대신합니다.
const IMG=`${import.meta.env?.BASE_URL??"/"}images/`;
const WEEK_LABELS=["월","화","수","목","금","토","일"];

// 문자 한 칸 = 픽셀 한 칸. 색이 없는 문자(.)는 투명
const PIXELS={
  good:{rows:[
    "......rr......",
    ".r....rr....r.",
    "..r........r..",
    "....oooooo....",
    "...oyyyyyyo...",
    "..oyyyyyyyyo..",
    "rroyyeyyeyyorr",
    "rroyyyyyyyyorr",
    "..oyyyeeyyyo..",
    "...oyyyyyyo...",
    "....oooooo....",
    "..r........r..",
    ".r....rr....r.",
    "......rr......",
  ],colors:{r:"#f5a524",o:"#c9822f",y:"#ffd45c",e:"#5a3d2b"}},
  steady:{rows:[
    "......oooo......",
    ".....owwwwo.....",
    "..ooowwwwwwooo..",
    ".owwwwwwwwwwwwo.",
    "owwwwwwwwwwwwwwo",
    "owwwwewwwwewwwwo",
    "owwwwwweewwwwwwo",
    "owwwwwwwwwwwwwwo",
    "osssssssssssssso",
    ".oooooooooooooo.",
  ],colors:{o:"#8a78c2",w:"#fffdf8",s:"#e6defa",e:"#5b4a86"}},
  low:{rows:[
    "......oooo......",
    ".....owwwwo.....",
    "..ooowwwwwwooo..",
    ".owwwwwwwwwwwwo.",
    "owwwwwwwwwwwwwwo",
    "owwwwewwwwewwwwo",
    "owwwwwweewwwwwwo",
    "osssssssssssssso",
    ".oooooooooooooo.",
    "................",
    "...d....d....d..",
    "...d....d....d..",
  ],colors:{o:"#6279ba",w:"#dfe6fb",s:"#c3cff2",e:"#3f4f86",d:"#7d97dc"}},
  tender:{rows:[
    "......oo......",
    "......oo......",
    ".o...oppo...o.",
    "..o..oppo..o..",
    "...ooppppoo...",
    "oooppppppppooo",
    ".oppeppppeppo.",
    "..opppeepppo..",
    "..oppppppppo..",
    ".oppppppppppo.",
    "oopppoooopppoo",
    "..oppo..oppo..",
    ".opo......opo.",
    ".o..........o.",
  ],colors:{o:"#c4528a",p:"#f7a8d0",e:"#7a2f55"}},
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

// 앞의 그림이 없으면 다음 그림, 모두 없으면 children을 보여 줍니다.
export function ArtChain({names,className,children=null}){
  const [index,setIndex]=useState(0);
  if(index>=names.length)return children;
  return <img key={names[index]} className={className} src={`${IMG}${names[index]}.webp`} alt="" draggable="false" onError={()=>setIndex(i=>i+1)}/>;
}

export function WeatherIcon({mood,className="weather-icon"}){
  const id=moodInfo(mood).id;
  return <ArtChain names={[`weather-${id}`]} className={className}><Pixels name={id} className={className}/></ArtChain>;
}

// 장식(음표·구름): deco-<이름>.webp가 없으면 픽셀 그림
function Deco({name,className}){
  return <ArtChain names={[`deco-${name}`]} className={className}><Pixels name={name} className={className}/></ArtChain>;
}

const SHORTCUTS=[
  ["lp","감정LP",["home-icon-lp","lp"]],
  ["history","내역",["home-icon-history","icon-list"]],
  ["minihome","미니홈피",["home-icon-minihome","icon-home"]],
];

export function WeekRecords({records=[],today}){
  const byDay=new Map(records.filter(r=>r?.day).map(r=>[r.day,r]));
  return <section className="home-week" aria-labelledby="home-week-title">
    <h2 id="home-week-title"><Spark/>이번 주의 기록<Spark/></h2>
    <ol className="home-week-days">{weekDays(today).map((day,i)=>{
      const record=byDay.get(day),future=day>today,m=record&&moodInfo(record.mood);
      const [,mm,dd]=day.split("-");
      const label=m?m.label:future?"":"기록 없음";
      // 화면 읽기 프로그램은 아래 숨김 글자를 읽고, 보이는 요일·그림·감정 글자는 건너뜁니다.
      const spoken=`${WEEK_LABELS[i]}요일 ${Number(mm)}월 ${Number(dd)}일${day===today?" 오늘":""}${label?` ${m?`${label} 기록`:label}`:""}`;
      return <li key={day} className={`home-day${day===today?" today":""}${future?" future":""}${m?"":" no-record"}`}
        style={m?{"--mood":m.color,"--mood-ink":m.hue}:undefined}>
        <span className="sr-only">{spoken}</span>
        <span className="home-day-name" aria-hidden="true">{WEEK_LABELS[i]}</span>
        <span className="home-day-body" aria-hidden="true">
          {m?<WeatherIcon mood={m.id}/>:<span className="home-day-blank"/>}
          <span className="home-day-mood">{m?m.label:future?"":"–"}</span>
        </span>
      </li>;
    })}</ol>
  </section>;
}

function Spark({className=""}){return <img className={`home-spark ${className}`.trim()} src={`${IMG}sparkle.webp`} alt="" aria-hidden="true" draggable="false"/>;}

export default function Home({records,today,onRecord,onOpen}){
  return <div className="home">
    <h1 className="sr-only" tabIndex={-1}>MoodWave 홈</h1>
    <div className="home-hero" aria-hidden="true"><ArtChain names={["home-hero","start-hero"]} className="home-hero-art"/></div>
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
    <WeekRecords records={records} today={today}/>
    <span className="home-clouds" aria-hidden="true"><Deco name="cloud" className="deco-cloud c1"/><Deco name="cloud" className="deco-cloud c2"/></span>
  </div>;
}
