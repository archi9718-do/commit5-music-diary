'use client'

import { useMoodwave } from './useMoodwave'
import { emotionId } from '../../../lib/moodwave-client.js'
import { QUESTIONS, QUESTION_ORDER } from '../../../../frontend/src/taste.js'
import { motion } from 'motion/react'
import { LpShader } from './LpShader'

type Emotion = 'happy' | 'calm' | 'sadness' | 'irritable'
type Tab = 'record' | 'history' | 'lp'
type NavTab = Tab | 'my'
type Screen =
  | 'login'
  | 'signup'
  | 'taste-intro'
  | 'taste'
  | 'record'
  | 'analyzing'
  | 'confirm'
  | 'select'
  | 'player'
  | 'engrave'
  | 'app'

const emotions: Record<Emotion, { label: string; english: string; color: string; lp: string }> = {
  happy: {
    label: '좋음',
    english: 'Happy',
    color: '#EB1A1A',
    lp: '/assets/47927.svg',
  },
  calm: {
    label: '무난함',
    english: 'Calm',
    color: '#54BEDB',
    lp: '/assets/eb9a4.svg',
  },
  sadness: {
    label: '가라앉음',
    english: 'Sadness',
    color: '#737373',
    lp: '/assets/ef7f2.svg',
  },
  irritable: {
    label: '예민함',
    english: 'Irritable',
    color: '#CC00FF',
    lp: '/assets/0a59e.svg',
  },
}

const questions = QUESTION_ORDER.map((index: number) => {
  const question = QUESTIONS[index]
  return [question.text, question.a, question.b]
})

const tabs: Array<{ id: NavTab; label: string }> = [
  { id: 'record', label: '투데이' },
  { id: 'lp', label: '나의 LP' },
  { id: 'history', label: '내역' },
  { id: 'my', label: '마이' },
]

function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      aria-label="뒤로가기"
      className="absolute left-1/2 top-[29px] z-40 size-[68px] -translate-x-1/2"
      onClick={onClick}
      type="button"
    >
      <img alt="" className="size-[68px]" src="/assets/90086.svg" />
    </button>
  )
}

function Orbit({
  className = '',
  src = '/assets/c8c06.svg',
}: {
  className?: string
  src?: string
}) {
  return <img alt="" className={`pointer-events-none max-w-none select-none ${className}`} src={src} />
}

function PrimaryButton({
  children,
  onClick,
  disabled,
}: {
  children: React.ReactNode
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <button
      className="h-14 w-full rounded-[24px] bg-[#fff9fd] px-5 text-[17px] font-bold text-[#3b244d] shadow-[0_8px_24px_rgba(59,36,77,.08)] transition active:scale-[.98] disabled:opacity-45"
      disabled={disabled}
      onClick={onClick}
      type="button"
    >
      {children}
    </button>
  )
}

function EmotionSprite({ emotion, size = 62 }: { emotion: Emotion; size?: number }) {
  const crop = {
    happy: { height: '231.61%', width: '331.23%', left: '-57.26%', top: '-9.77%' },
    calm: { height: '236.36%', width: '350.43%', left: '-179.42%', top: '-11.73%' },
    sadness: { height: '232.95%', width: '348.42%', left: '-59.94%', top: '-118.79%' },
    irritable: { height: '233.62%', width: '287.17%', left: '-138.72%', top: '-119.13%' },
  }[emotion]
  return (
    <span
      aria-hidden="true"
      className="emotion-glass relative inline-block overflow-hidden rounded-full"
      style={{ width: size, height: size }}
    >
      <img alt="" className="absolute max-w-none" src="/assets/4c50f.png" style={crop} />
    </span>
  )
}

export function MoodWaveApp(options: { apiBase?: string; evaluation?: boolean } = {}) {
  const {
    screen, setScreen, tab, setTab, username, setUsername, password, setPassword,
    authError, setAuthError, busy, tasteIndex, tasteAnswers, story, setStory,
    emotion, selectedEmotion, setSelectedEmotion, confidence, candidates,
    activeTrack, playing, progress, liked, engraved, setEngraved, lpEmotion,
    setLpEmotion, savedToday, notice, kstDate, playDate, records, tracks,
    readOnly, dragStart, monthLabel, login, signup, enterApp, analyzeStory,
    recordVoice, chooseTaste, saveTaste, skipTaste, cancelAnalysis, recommend,
    pickTrack, toggleLike, finishListening, finalizeRecord, openHistory,
    openCollection, setPlaying, publicLibrary, backFromPlayer,
  } = useMoodwave(options)

  if (screen === 'login' || screen === 'signup') {
    const isSignup = screen === 'signup'
    return (
      <main className="mw-screen relative bg-[#da81a8] text-[#3b244d]">
        <h1 className="font-mood absolute left-1/2 top-[52px] -translate-x-1/2 whitespace-nowrap text-[40px] font-bold tracking-[-2.4px] text-white">
          MOOD WAVE
        </h1>
        <img
          alt=""
          className="absolute left-1/2 top-[123px] h-[206px] w-[304px] -translate-x-1/2"
          src="/assets/0c6ef.svg"
        />
        <section className="liquid-glass liquid-glass--opaque absolute left-1/2 top-[378px] h-[340px] w-[356px] -translate-x-1/2 rounded-[24px] px-[23px] pt-[40px]">
          {isSignup && (
            <p className="absolute left-1/2 top-3 -translate-x-1/2 text-sm font-black">회원가입</p>
          )}
          <label className="mb-3 block text-[16px] font-bold" htmlFor="username">
            아이디
          </label>
          <input
            className="mb-[15px] h-[50px] w-full rounded-xl border border-[#d2afd9] bg-[#fff9fd] px-4 text-[14px] outline-none focus:ring-2 focus:ring-[#3b244d]/20"
            id="username"
            onChange={(event) => setUsername(event.target.value)}
            placeholder="아이디를 입력하세요"
            value={username}
          />
          <label className="mb-[15px] block text-[14px] font-bold" htmlFor="password">
            비밀번호
          </label>
          <input
            className="mb-6 h-[50px] w-full rounded-xl border border-[#d2afd9] bg-[#fff9fd] px-4 text-[14px] outline-none focus:ring-2 focus:ring-[#3b244d]/20"
            id="password"
            onChange={(event) => setPassword(event.target.value)}
            placeholder="비밀번호를 입력하세요"
            type="password"
            value={password}
          />
          {authError && (
            <p className="absolute inset-x-5 bottom-[74px] text-center text-[11px] font-bold text-red-700">
              {authError}
            </p>
          )}
          <button
            className="absolute bottom-[33px] left-[23px] h-[56px] w-[calc(100%-46px)] rounded-[24px] border border-[#d2afd9] bg-[#fff9fd] text-[17px] font-bold"
            disabled={busy}
            onClick={isSignup ? signup : login}
          >
            {busy ? '잠시만요…' : isSignup ? '가입하기' : '로그인'}
          </button>
        </section>
        <button
          className="liquid-glass liquid-glass--button absolute left-1/2 top-[724px] h-10 w-[356px] -translate-x-1/2 rounded-full text-[15px] font-bold text-white"
          onClick={() => setScreen(isSignup ? 'login' : 'signup')}
        >
          {isSignup ? '로그인으로 돌아가기' : '회원가입'}
        </button>
        {!isSignup && (
          <button
            className="liquid-glass liquid-glass--button absolute left-1/2 top-[770px] h-10 w-[356px] -translate-x-1/2 rounded-full text-[14px] font-bold text-white"
            onClick={() => setAuthError('아이디·비밀번호 찾기 화면은 로그인으로 돌아옵니다.')}
          >
            ID / PW 찾기
          </button>
        )}
        {!isSignup && (
          <button
            className="liquid-glass liquid-glass--button absolute left-1/2 top-[816px] h-10 w-[356px] -translate-x-1/2 rounded-full text-[14px] font-bold text-white"
            onClick={publicLibrary}
            type="button"
          >
            등록 음원 듣기
          </button>
        )}
      </main>
    )
  }

  if (screen === 'taste-intro') {
    return (
      <main className="mw-screen flex flex-col items-center bg-[#da81a8] px-7 pb-16 pt-24 text-center text-white">
        <span className="font-mood text-5xl">Mood Type</span>
        <div className="relative my-12 size-64">
          <Orbit className="h-full w-full animate-[float_4s_ease-in-out_infinite]" />
        </div>
        <h1 className="text-3xl font-black">나에게 맞는 음악을 찾아볼까요?</h1>
        <p className="mt-4 max-w-[300px] text-sm leading-6">
          12개의 가벼운 질문으로 나만의 Day Type을 만들어요.
        </p>
        <div className="mt-auto w-full space-y-3">
          <PrimaryButton onClick={() => setScreen('taste')}>시작</PrimaryButton>
          <button
            className="h-14 w-full rounded-[24px] border-2 border-white font-bold"
            onClick={skipTaste}
          >
            취향 검사 건너뛰기
          </button>
        </div>
      </main>
    )
  }

  if (screen === 'taste') {
    const question = questions[tasteIndex]
    const finished = tasteAnswers.length === 12
    return (
      <main className="mw-screen relative bg-[#da81a8] text-center">
        {!finished && (
          <button
            className="absolute right-6 top-10 z-10 text-[13px] font-bold text-white underline underline-offset-4"
            onClick={skipTaste}
            type="button"
          >
            건너뛰기
          </button>
        )}
        <h1 className="absolute left-1/2 top-[178px] w-[354px] max-w-[calc(100%-48px)] -translate-x-1/2 whitespace-pre-line text-[24px] font-bold leading-[34px] text-white">
          {finished ? '당신의 음악 취향을 찾았어요' : question[0]}
        </h1>
        {!finished && (
          <div className="absolute left-1/2 top-[300px] w-[354px] max-w-[calc(100%-48px)] -translate-x-1/2 space-y-4">
            {[question[1], question[2]].map((answer, index) => (
              <button
                className={`h-[52px] w-full rounded-[26px] border border-black text-[22px] font-medium transition ${index === 0 ? 'bg-[#3b244d] text-white' : 'text-white'}`}
                key={answer}
                onClick={() => chooseTaste(index)}
              >
                {answer}
              </button>
            ))}
          </div>
        )}
        <div className="absolute inset-x-0 top-[500px] text-[24px] font-medium text-black">
          {Math.min(tasteAnswers.length + (finished ? 0 : 1), 12)}/12
        </div>
        <div
          aria-label={`${tasteAnswers.length}개 완료`}
          className="absolute inset-x-0 top-[548px] flex justify-center gap-1 text-[20px] text-red-600"
        >
          {Array.from({ length: 12 }, (_, index) => (
            <span key={index}>{index < tasteAnswers.length ? '♥' : '♡'}</span>
          ))}
        </div>
        <div className="absolute left-1/2 top-[720px] w-[346px] max-w-[calc(100%-56px)] -translate-x-1/2">
          <PrimaryButton disabled={!finished} onClick={saveTaste}>
            내 취향 저장하기
          </PrimaryButton>
        </div>
      </main>
    )
  }

  if (screen === 'analyzing') {
    return (
      <main
        aria-busy="true"
        aria-live="polite"
        className="mw-screen mood-gradient relative text-center text-white"
      >
        <BackButton
          onClick={cancelAnalysis}
        />
        <motion.div
          animate={{ opacity: [0.35, 1, 0.35], scale: [0.96, 1.03, 0.96] }}
          className="absolute left-1/2 top-[220px] h-[253px] w-[374px] -translate-x-1/2"
          transition={{ duration: 1.4, ease: 'easeInOut', repeat: Infinity }}
        >
          <Orbit className="h-full w-full" src="/assets/8d94a.svg" />
        </motion.div>
        <div className="liquid-glass absolute left-1/2 top-[505px] w-[300px] -translate-x-1/2 rounded-[28px] px-6 py-7">
          <p className="text-[24px] font-black">오늘의 감정을 찾고 있어요</p>
          <div className="mx-auto mt-5 flex w-fit gap-2" aria-hidden="true">
            {[0, 1, 2].map((index) => (
              <motion.span
                animate={{ opacity: [0.25, 1, 0.25], y: [0, -5, 0] }}
                className="size-2 rounded-full bg-white"
                key={index}
                transition={{ delay: index * 0.16, duration: 0.8, repeat: Infinity }}
              />
            ))}
          </div>
        </div>
      </main>
    )
  }

  if (screen === 'confirm') {
    return (
      <main className="mw-screen mood-gradient relative text-center text-white">
        <BackButton onClick={() => setScreen('app')} />
        <motion.h1
          animate={{ opacity: [0, 0, 1, 1] }}
          className="absolute inset-x-0 top-[144px] whitespace-nowrap text-[34px] font-bold"
          initial={{ opacity: 0 }}
          transition={{
            opacity: {
              duration: 2,
              ease: ['linear', [0.5, 0, 0.5, 1], 'linear'],
              times: [0, 0.3698, 0.7698, 1],
            },
          }}
        >
          오늘 이런 기분이었나요?
        </motion.h1>
        <motion.div
          animate={{ opacity: [0, 0, 1, 1], scale: [10, 10, 1, 1] }}
          className="absolute left-1/2 top-[232px] h-[253px] w-[374px] -translate-x-1/2"
          initial={{ opacity: 0, scale: 10 }}
          transition={{
            duration: 2,
            ease: ['linear', [0.5, 0, 0.5, 1], 'linear'],
            times: [0, 0.2071, 0.6763, 1],
          }}
        >
          <Orbit className="h-full w-full" src="/assets/8d94a.svg" />
        </motion.div>
        <motion.div
          animate={{ opacity: [0, 0, 1, 1], scale: [10, 10, 1, 1] }}
          className="liquid-glass absolute left-1/2 top-[399px] h-[37px] w-[220px] -translate-x-1/2 rounded-full pt-[6px] text-[18px] font-bold"
          initial={{ opacity: 0, scale: 10 }}
          transition={{
            duration: 2,
            ease: ['linear', [0.5, 0, 0.5, 1], 'linear'],
            times: [0, 0.4007, 0.6013, 1],
          }}
        >
          AI가 찾은 감정 🔎
        </motion.div>
        <motion.div
          animate={{ opacity: [0, 1, 1], scale: [10, 1, 1] }}
          className="liquid-glass absolute left-1/2 top-[448px] h-[146px] w-[348px] -translate-x-1/2 rounded-[20px] pt-[17px]"
          initial={{ opacity: 0, scale: 10 }}
          transition={{
            duration: 2,
            ease: [[0.5, 0, 0.5, 1], 'linear'],
            times: [0, 0.501, 1],
          }}
        >
          <EmotionSprite emotion={emotion} size={60} />
          <p className="mt-1 text-[40px] font-black text-black">{emotions[emotion].label}</p>
        </motion.div>
        <motion.div
          animate={{ opacity: [0, 0, 1] }}
          className="absolute left-1/2 top-[665px] w-[346px] -translate-x-1/2 space-y-3"
          initial={{ opacity: 0 }}
          transition={{ duration: 2, ease: ['linear', [0.5, 0, 0.5, 1]], times: [0, 0.6, 1] }}
        >
          <PrimaryButton
            disabled={busy}
            onClick={() => recommend(emotion)}
          >
            맞아요
          </PrimaryButton>
          <button
            className="liquid-glass liquid-glass--button h-14 w-full rounded-[24px] text-[17px] font-bold"
            onClick={() => setScreen('select')}
          >
            다른 감정이에요
          </button>
        </motion.div>
        <p className="absolute inset-x-0 top-[804px] text-[12px] font-bold">
          확신도 {confidence}
        </p>
      </main>
    )
  }

  if (screen === 'select') {
    return (
      <main className="mw-screen mood-gradient relative text-center text-white">
        <BackButton onClick={() => setScreen(confidence === '낮음' ? 'app' : 'confirm')} />
        <h1 className="absolute inset-x-0 top-[141px] whitespace-nowrap text-[28px] font-bold">
          지금 마음을 선택해 주세요
        </h1>
        <motion.div
          animate={{ y: [0, 20, 0] }}
          className="absolute left-1/2 top-[205px] h-[206px] w-[304px] -translate-x-1/2"
          initial={{ y: 0 }}
          transition={{ duration: 4, ease: 'linear', repeat: Infinity, times: [0, 0.5, 1] }}
        >
          <Orbit className="h-full w-full" />
        </motion.div>
        <p className="absolute inset-x-0 top-[465px] text-[18px] font-bold">
          {candidates.length ? '가까운 감정을 골라요' : '네 가지 감정 중 가장 가까운 것을 골라요'}
        </p>
        <div className="absolute left-1/2 top-[533px] grid w-[348px] max-w-[calc(100%-54px)] -translate-x-1/2 grid-cols-2 gap-x-4 gap-y-[25px]">
          {(candidates.length ? candidates : Object.keys(emotions) as Emotion[]).map((item) => (
            <button
              className={`liquid-glass h-[72px] rounded-[17px] text-lg font-bold text-[#3b244d] ${selectedEmotion === item ? 'liquid-glass--selected' : ''}`}
              key={item}
              onClick={() => setSelectedEmotion(item)}
            >
              {emotions[item].label}
            </button>
          ))}
        </div>
        <div className="absolute left-1/2 top-[743px] w-[346px] max-w-[calc(100%-56px)] -translate-x-1/2">
          <PrimaryButton disabled={busy} onClick={() => recommend(selectedEmotion)}>감정 확정 · 음악 추천 →</PrimaryButton>
        </div>
      </main>
    )
  }

  if (screen === 'player') {
    return (
      <main className="mw-screen mood-gradient relative text-black">
        <BackButton onClick={backFromPlayer} />
        <div className="absolute left-1/2 top-[130px] flex -translate-x-1/2 items-start gap-2">
          <img alt="" className="h-[103px] w-[152px] object-contain" src="/assets/f9945.svg" />
          <div className="w-[92px] text-center">
            <EmotionSprite emotion={selectedEmotion} size={50} />
            <p className="text-[30px] font-black leading-none">{emotions[selectedEmotion].label}</p>
          </div>
        </div>
        <p className="absolute inset-x-0 top-[243px] text-center text-[22px] font-black">
          {playDate.slice(5).replace('-', '/')}
        </p>
        <p className="absolute inset-x-0 top-[310px] text-center text-[20px] font-semibold leading-6">
          감정 분석 결과 “{emotions[selectedEmotion].label}”이 나왔어요
          <br />
          {emotions[selectedEmotion].label} 감정 대표곡 3곡 추천드릴게요
        </p>
        <div className="absolute left-1/2 top-[407px] w-[353px] max-w-[calc(100%-49px)] -translate-x-1/2 space-y-5">
          {tracks.map((track, index) => (
            <motion.article
              animate={{ scale: activeTrack === index ? 1 : 0.985 }}
              className={`liquid-glass relative h-[117px] overflow-hidden rounded-[40px] ${activeTrack === index ? 'liquid-glass--active' : ''}`}
              key={track.id}
              transition={{ duration: 0.2, ease: 'easeOut' }}
            >
              <div
                className={`absolute inset-y-[9px] left-[17px] rounded-[30px] bg-white/90 transition-[width] duration-500 ${activeTrack === index ? '' : 'opacity-0'}`}
                style={{ width: `${progress[index]}%` }}
              />
              <div className="relative z-10 flex h-full items-center px-[16px]">
                <div className="min-w-0 flex-1 text-left">
                  <h2 className="truncate text-[26px] font-semibold">{track.title}</h2>
                  <p className="text-[20px]">{track.artist}</p>
                  <p className="sr-only">{track.reason}</p>
                </div>
                <button
                  aria-label={activeTrack === index && playing ? '일시정지' : '재생'}
                  className="mr-3 flex size-[55px] shrink-0 items-center justify-center text-[46px] leading-none"
                  onClick={() =>
                    activeTrack === index && playing ? setPlaying(false) : pickTrack(index)
                  }
                >
                  {activeTrack === index && playing ? 'Ⅱ' : '▷'}
                </button>
                <button
                  aria-label={liked.includes(index) ? '좋아요 취소' : '좋아요'}
                  className="text-[38px] leading-none text-red-500"
                  disabled={readOnly || busy}
                  onClick={() => toggleLike(index)}
                >
                  {liked.includes(index) ? '♥' : '♡'}
                </button>
              </div>
            </motion.article>
          ))}
        </div>
        <button
          className="absolute bottom-4 left-1/2 h-10 w-[220px] -translate-x-1/2 rounded-full bg-[#3b244d] text-sm font-bold text-white"
          onClick={finishListening}
        >
          감상 마치기
        </button>
      </main>
    )
  }

  if (screen === 'engrave') {
    return (
      <main className="mw-screen mood-gradient relative flex flex-col px-7 pb-14 pt-36 text-center">
        <BackButton onClick={() => setScreen('player')} />
        <h1 className="text-3xl font-black text-white">오늘의 LP에 새길까요?</h1>
        <p className="mt-3 text-sm text-white">좋아한 곡 중 한 곡만 선택할 수 있어요.</p>
        <div className="mt-12 space-y-4">
          {liked.length ? (
            liked.map((index) => (
              <button
                className={`flex w-full items-center rounded-3xl border border-white p-5 text-left ${engraved === index ? 'bg-white' : 'bg-white/20'}`}
                key={tracks[index].id}
                onClick={() => setEngraved(index)}
              >
                <img alt="" className="mr-4 size-14" src={emotions[selectedEmotion].lp} />
                <span>
                  <b className="block text-lg">{tracks[index].title}</b>
                  <small>{emotions[selectedEmotion].label} LP · 빈 슬롯에 저장</small>
                </span>
              </button>
            ))
          ) : (
            <p className="rounded-3xl bg-white/20 p-8 text-white">
              좋아요 한 곡이 없어요. 기록만 저장할 수 있어요.
            </p>
          )}
        </div>
        <div className="mt-auto space-y-3">
          <PrimaryButton disabled={busy || engraved === null} onClick={() => finalizeRecord(true)}>
            선택한 곡 새기기
          </PrimaryButton>
          <button
            className="h-14 w-full rounded-[24px] border-2 border-white font-bold text-white"
            disabled={busy}
            onClick={() => finalizeRecord(false)}
          >
            기록만 저장하기
          </button>
        </div>
      </main>
    )
  }

  return (
    <main
      className={`mw-screen relative overflow-hidden text-black ${tab === 'record' ? "today-sky bg-[url('/assets/75195.png')] bg-cover bg-center" : 'bg-gradient-to-b from-[#d986ae] to-[#ffc0dc]'}`}
    >
      <div className="h-[calc(100%-136px)] min-h-[602px] overflow-y-auto">
        {tab === 'record' && (
          <RecordHome
            date={kstDate}
            notice={notice}
            savedToday={savedToday}
            story={story}
            setStory={setStory}
            onAnalyze={analyzeStory}
            onVoice={recordVoice}
          />
        )}
        {tab === 'history' && (
          <History
            monthLabel={monthLabel}
            onBack={() => setTab('record')}
            records={records}
            date={kstDate}
            onOpen={openHistory}
          />
        )}
        {tab === 'lp' && (
          <LpHome
            emotion={lpEmotion}
            onChange={openCollection}
            onDragStart={(y) => {
              dragStart.current = y
            }}
            onDragEnd={(y) => {
              if (dragStart.current === null || Math.abs(y - dragStart.current) < 35) return
              const list = Object.keys(emotions) as Emotion[]
              const index = list.indexOf(lpEmotion)
              setLpEmotion(list[(index + (y < dragStart.current ? 1 : 3)) % 4])
            }}
          />
        )}
      </div>
      <nav className="liquid-glass liquid-glass--nav absolute inset-x-0 bottom-0 z-50 grid h-[136px] grid-cols-4 px-1 pt-6">
        {tabs.map((item) => (
          <button
            aria-label={item.id === 'my' ? '마이페이지 준비 중' : item.label}
            className={`motion-control flex flex-col items-center gap-[8px] text-[16px] font-bold ${item.id === 'my' ? 'cursor-not-allowed opacity-45' : ''}`}
            disabled={item.id === 'my'}
            key={item.id}
            onClick={() => {
              if (item.id !== 'my') setTab(item.id)
            }}
            title={item.id === 'my' ? '마이페이지 준비 중' : undefined}
          >
            <span className="relative block size-[50px]">
              <img alt="" className="absolute inset-0 size-[50px]" src="/assets/89455.svg" />
              {item.id === 'record' && (
                <img
                  alt=""
                  className="absolute left-[17px] top-[11px] h-[22px] w-[19px]"
                  src="/assets/8fa54.svg"
                />
              )}
              {item.id === 'lp' && (
                <>
                  <img
                    alt=""
                    className="absolute left-[13px] top-[12px] size-[24px]"
                    src="/assets/72261.svg"
                  />
                  <img
                    alt=""
                    className="absolute left-[20px] top-[20px] size-[8px]"
                    src="/assets/91802.svg"
                  />
                </>
              )}
              {item.id === 'history' && (
                <img
                  alt=""
                  className="absolute left-[13px] top-[12px] size-[24px]"
                  src="/assets/10004.svg"
                />
              )}
              {item.id === 'my' && (
                <>
                  <img
                    alt=""
                    className="absolute left-[14px] top-[20px] h-[12px] w-[22px]"
                    src="/assets/8c5f0.svg"
                  />
                  <img
                    alt=""
                    className="absolute left-[18px] top-[10px] size-[14px]"
                    src="/assets/5f528.svg"
                  />
                </>
              )}
            </span>
            <span>{item.label}</span>
          </button>
        ))}
      </nav>
    </main>
  )
}

function RecordHome({
  date,
  notice,
  savedToday,
  story,
  setStory,
  onAnalyze,
  onVoice,
}: {
  date: string
  notice: string
  savedToday: boolean
  story: string
  setStory: (value: string) => void
  onAnalyze: () => void
  onVoice: () => void
}) {
  const display = new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul',
    month: 'long',
    day: 'numeric',
  }).format(new Date(`${date}T12:00:00+09:00`))
  return (
    <section className="relative min-h-[738px] overflow-hidden">
      <h1 className="font-mood absolute left-[45px] top-[53px] text-[40px] font-bold tracking-[-2.4px] text-white">
        MOOD WAVE
      </h1>
      <Orbit className="absolute -left-[220px] top-[198px] h-[389.22px] w-[575px]" />
      <Orbit
        className="absolute -left-[220px] top-[198px] h-[389.22px] w-[575px]"
        src="/assets/d8760.svg"
      />
      <div
        aria-hidden="true"
        className="liquid-glass pointer-events-none absolute -left-[95.5px] top-[224px] size-[327px] rounded-full"
      />
      <Orbit
        className="absolute -left-[220px] top-[198px] h-[389.22px] w-[575px]"
        src="/assets/orbit-arc.svg"
      />
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute -left-[220px] top-[198px] h-[389.22px] w-[575px] max-w-none"
        preserveAspectRatio="none"
        viewBox="0 0 304.329 206"
      >
        <defs>
          <linearGradient
            gradientUnits="userSpaceOnUse"
            id="arcHighlight"
            x1="15"
            x2="300"
            y1="160"
            y2="60"
          >
            <stop stopColor="white" stopOpacity="0.15" />
            <stop offset="0.5" stopColor="white" stopOpacity="0.95" />
            <stop offset="1" stopColor="white" stopOpacity="0.15" />
          </linearGradient>
        </defs>
        <path
          className="arc-glass-highlight"
          d="M238 59 C275 55 299 59 302 68 C307 88 247 124 163 148 C79 172 13 174 7 160 C4 153 11 143 22 136 C44 145 77 146 154 131 C227 110 280 80 278 66 C276 59 260 57 238 59 Z"
          fill="none"
          pathLength="100"
          stroke="url(#arcHighlight)"
          strokeLinecap="round"
          strokeWidth="3.5"
        />
      </svg>
      <div className="liquid-glass absolute left-[201px] top-[167px] h-[213px] w-[188px] rounded-[50px] text-center text-white">
        <p className="mt-[14px] bg-gradient-to-t from-white to-white/0 bg-clip-text text-[26px] font-[350] text-transparent opacity-75">
          어제
        </p>
        <div className="absolute left-1/2 top-[53px] h-[48px] w-[161px] -translate-x-1/2 rounded-[22px] border border-white" />
        <p className="absolute inset-x-0 top-[54px] text-[29px] font-bold">{display}</p>
        <p className="absolute inset-x-0 top-[107px] bg-gradient-to-b from-white to-white/0 bg-clip-text text-[26px] font-[350] text-transparent opacity-75">
          내일
        </p>
        <p className="absolute inset-x-0 top-[140px] text-[28px] font-black">오늘의 이야기</p>
      </div>
      <div className="liquid-glass absolute left-[27px] top-[528px] h-[173px] w-[286px] rounded-[23px] p-4">
        <textarea
          aria-label="오늘의 이야기"
          className="h-[116px] w-full resize-none bg-transparent text-[16px] text-black outline-none placeholder:text-black/55"
          maxLength={300}
          onChange={(event) => setStory(event.target.value)}
          placeholder={
            savedToday
              ? '새로운 이야기는 저장을 마칠 때까지 기존 기록을 바꾸지 않아요.'
              : '오늘의 이야기를 들려주세요.'
          }
          value={story}
        />
        <span className="absolute bottom-2 left-4 text-[11px] font-bold">{story.length}/300</span>
      </div>
      <button
        aria-label="음성으로 기록하기"
        className="absolute left-[287px] top-[551px] size-[48px]"
        onClick={onVoice}
      >
        <img alt="" className="size-[48px]" src="/assets/7c29d.svg" />
      </button>
      <button
        aria-label="감정 알아보기"
        className="absolute left-[270px] top-[659px] size-[37px]"
        onClick={onAnalyze}
      >
        <img alt="" className="size-[37px]" src="/assets/162b9.svg" />
      </button>
      {notice && (
        <p className="absolute inset-x-7 top-[475px] z-20 rounded-2xl bg-white/90 p-3 text-sm font-bold text-red-800">
          {notice}
        </p>
      )}
    </section>
  )
}

function History({
  monthLabel,
  records,
  date,
  onOpen,
  onBack,
}: {
  monthLabel: string
  records: any[]
  date: string
  onOpen: (record: any) => void
  onBack: () => void
}) {
  const month = date.slice(0, 7)
  const [year, number] = month.split('-').map(Number)
  const previous = new Date(Date.UTC(year, number - 2, 1)).toISOString().slice(0, 7)
  const next = new Date(Date.UTC(year, number, 1)).toISOString().slice(0, 7)
  const days = new Date(Date.UTC(year, number, 0)).getUTCDate()
  const previousDays = new Date(Date.UTC(year, number - 1, 0)).getUTCDate()
  const firstWeekday = new Date(Date.UTC(year, number - 1, 1)).getUTCDay()
  const dayCell = (day: number, key: string, targetMonth = month) => {
    const record = records.find((entry) => entry.record_date === `${targetMonth}-${String(day).padStart(2, '0')}`)
    const item = record ? emotionId(record.emotion_final) as Emotion : undefined
    return (
      <button
        className="flex aspect-square items-center justify-center rounded-[13px] border border-white text-[22px] font-black shadow-sm"
        key={key}
        disabled={!record}
        onClick={() => record && onOpen(record)}
        style={
          item
            ? {
                background: emotions[item].color,
                color: item === 'sadness' ? 'white' : 'black',
              }
            : undefined
        }
      >
        {day}
      </button>
    )
  }
  return (
    <section className="relative min-h-[900px] px-5 pb-12 pt-[148px]">
      <button
        aria-label="투데이로 돌아가기"
        className="absolute left-[15px] top-[63px] size-[45px] rounded-full border-2 border-black text-[32px] leading-none"
        onClick={onBack}
        type="button"
      >
        ←
      </button>
      <div className="grid grid-cols-7 gap-2">
        {Array.from({ length: 14 }, (_, index) => dayCell(previousDays - 13 + index, `strip-${index}`, previous))}
      </div>
      <h1 className="mt-12 w-fit border-b-2 border-black pb-1 text-[25px] font-black">
        {monthLabel.replace(/\d{4}년\s*/, '')}
      </h1>
      <div className="mt-1 grid grid-cols-7 text-center text-[10px] font-bold">
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((day, index) => (
          <span
            className={index === 0 ? 'text-red-600' : index === 6 ? 'text-blue-700' : ''}
            key={`${day}-${index}`}
          >
            {day}
          </span>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-7 gap-2">
        {Array.from({ length: firstWeekday }, (_, index) => <span key={`empty-${index}`} />)}
        {Array.from({ length: days }, (_, index) => dayCell(index + 1, `month-${index}`))}
      </div>
      <h2 className="mt-12 w-fit border-b-2 border-black pb-1 text-[25px] font-black">{Number(next.slice(5))}월</h2>
      <div className="mt-2 grid grid-cols-7 gap-2">
        {Array.from({ length: 12 }, (_, index) => dayCell(index + 1, `next-${index}`, next))}
      </div>
    </section>
  )
}

function LpHome({
  emotion,
  onChange,
  onDragStart,
  onDragEnd,
}: {
  emotion: Emotion
  onChange: (emotion: Emotion) => void
  onDragStart: (y: number) => void
  onDragEnd: (y: number) => void
}) {
  const list = Object.keys(emotions) as Emotion[]
  const selectedIndex = list.indexOf(emotion)
  const lpPositions: Record<Emotion, string> = {
    happy: 'left-[480px] top-[240px]',
    calm: 'left-[240px] top-[480px]',
    sadness: 'left-0 top-[240px]',
    irritable: 'left-[240px] top-0',
  }

  return (
    <section
      className="relative min-h-full touch-none overflow-hidden"
      onPointerDown={(event) => onDragStart(event.clientY)}
      onPointerUp={(event) => onDragEnd(event.clientY)}
    >
      <LpShader />
      <motion.div
        animate={{ rotate: selectedIndex * -90 }}
        className="absolute -left-[390px] top-1/2 z-10 size-[760px] -translate-y-1/2"
        initial={false}
        transition={{ duration: 0.72, ease: [0.5, 0, 0.5, 1] }}
      >
        {list.map((item) => {
          return (
            <button
              aria-label={`${emotions[item].label} LP 선택`}
              className={`lp-liquid absolute size-[280px] rounded-full transition-all duration-500 ${lpPositions[item]} ${emotion === item ? 'lp-liquid--selected scale-110' : 'opacity-55'}`}
              key={item}
              onClick={() => onChange(item)}
            >
              <img
                alt={`${emotions[item].label} LP`}
                className="h-full w-full"
                draggable={false}
                src={emotions[item].lp}
              />
            </button>
          )
        })}
      </motion.div>
      <div className="absolute right-7 top-24 z-30 text-right">
        <p className="font-script text-6xl" style={{ color: emotions[emotion].color }}>
          {emotions[emotion].english}
        </p>
        <p className="mt-2 text-xl font-bold">{emotions[emotion].label}</p>
        <p className="mt-3 text-sm">위아래로 밀어 LP를 골라보세요</p>
      </div>
      <div className="absolute bottom-[152px] right-5 z-30 flex gap-1">
        {list.map((item) => (
          <EmotionSprite emotion={item} key={item} size={54} />
        ))}
      </div>
    </section>
  )
}

