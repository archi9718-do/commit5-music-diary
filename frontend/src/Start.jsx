import React from "react";
import {ArtChain} from "./Home.jsx";

// 로그인 전 첫 화면: 보라 밤하늘 → MoodWave 로고 → 음악 행성 → 음파 → 로그인·회원가입 → 아래 구름
// 그림은 public/images/의 login-*.webp·cloud-*.webp를 쓰고, 없으면 기존 그림이나 CSS로 대신합니다.
// 픽셀 그림은 원래 칸 크기로 저장하고, 화면에서는 --pu 정수배로만 키웁니다(styles.css의 "로그인 전 첫 화면").

const IMG=`${import.meta.env?.BASE_URL??"/"}images/`;

// 음파 막대 높이(칸 수). 가운데가 가장 높고 양 끝으로 갈수록 낮음
const WAVE=[1,2,1,3,2,4,3,6,4,7,4,6,3,4,2,3,1,2,1];
// 반짝이 위치: [왼쪽 %, 위 %, 배율(1·2), 깜빡임 지연 초]
const SPARKS=[[14,11,2,0],[82,7,2,1.2],[8,27,1,.6],[70,24,1,2],[22,34,2,1.6],[86,44,1,.3],[12,52,1,2.4],[90,60,1,.9]];

// 부제목 양옆 분홍 꽃(7×7칸)
const FLOWER=["..ooo..",".oPPPo.","oPPyPPo","oPyyyPo","oPPyPPo",".oPPPo.","..ooo.."];
const FLOWER_COLORS={o:"#c45aa6",P:"#f7a6d6",y:"#fff9df"};
function Flower(){
  return <svg className="start-flower" viewBox="0 0 7 7" shapeRendering="crispEdges" aria-hidden="true" focusable="false">
    {FLOWER.flatMap((row,y)=>[...row].map((c,x)=>FLOWER_COLORS[c]&&<rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={FLOWER_COLORS[c]}/>))}
  </svg>;
}

function Spark({left,top,scale,delay}){
  return <img className={`start-spark x${scale}`} style={{left:`${left}%`,top:`${top}%`,animationDelay:`${delay}s`}}
    src={`${IMG}sparkle.webp`} alt="" draggable="false"/>;
}

// 보라 하늘 무대: 배경·반짝이·구름·테두리. 첫 화면과 로그인·회원가입 화면이 같이 씀
// 옆 구름은 크기를 섞어(2배 l1·r1, 1배 l2·r2) 같은 그림의 반복이 덜 보이게 함. 낮은 화면에서는 아래쪽 작은 구름을 숨김
export function Sky({className="",children}){
  return <div className={`sky ${className}`.trim()}>
    <ArtChain names={["login-bg"]} className="start-bg"/>
    <span className="start-deco" aria-hidden="true">
      {SPARKS.map(([left,top,scale,delay],i)=><Spark key={i} left={left} top={top} scale={scale} delay={delay}/>)}
      {["l1","r1","l2","r2"].map(id=><ArtChain key={id} names={["cloud-side","deco-cloud"]} className={`start-cloud side ${id}`}/>)}
      <ArtChain names={["cloud-bottom"]} className="start-cloud bottom"/>
      <span className="start-frame"><i className="tl"/><i className="tr"/><i className="bl"/><i className="br"/></span>
    </span>
    {children}
  </div>;
}

export default function Start({onLogin,onSignup}){
  return <Sky className="start">
    <div className="start-title">
      <h1 tabIndex={-1}><span className="start-logo">MoodWave</span>{" "}
        <span className="start-tagline"><Flower/><span>오늘의 마음을 음악으로</span><Flower/></span></h1>
    </div>

    <div className="start-orb-wrap" aria-hidden="true"><ArtChain names={["login-orb","start-hero"]} className="start-orb"/></div>
    <div className="start-wave" aria-hidden="true">
      {WAVE.map((h,i)=><i key={i} style={{"--h":h,animationDelay:`${(i%5)*-.24}s`}}/>)}
    </div>

    <div className="start-actions">
      <button type="button" className="start-login" onClick={onLogin}>
        <span className="start-login-edge"><span className="start-login-face">로그인</span></span>
      </button>
      <a className="start-signup" href="#/signup" onClick={event=>{event.preventDefault();onSignup();}}>회원가입</a>
    </div>
  </Sky>;
}
