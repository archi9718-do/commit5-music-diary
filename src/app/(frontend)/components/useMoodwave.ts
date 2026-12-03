'use client'

import { useEffect, useRef, useState } from 'react'
import { MoodwaveClient, emotionId } from '../../../lib/moodwave-client.js'
import { QUESTION_ORDER } from '../../../../frontend/src/taste.js'
import { hasCompletedPlayback } from '../../../../frontend/src/domain.js'

type Emotion = 'happy' | 'calm' | 'sadness' | 'irritable'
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
type Track = {
  id: string
  title: string
  artist: string
  reason: string
  audio_url: string | null
  order: number
}
const today = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
const trackList = (songs: any[]): Track[] =>
  songs.map((song, index) => ({
    id: song.song_id || song.audio_id,
    title: song.title || song.song_id || song.audio_id,
    artist: song.artist || '',
    reason: song.step || '',
    audio_url: song.audio_url,
    order: song.recommend_order || index + 1,
  }))

export function useMoodwave(options: { apiBase?: string; evaluation?: boolean } = {}) {
  const api = useRef(
    new MoodwaveClient({ base: options.apiBase, evaluation: options.evaluation }),
  ).current
  const [screen, setScreen] = useState<Screen>('login')
  const [tab, setTab] = useState<'record' | 'history' | 'lp'>('record')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [authError, setAuthError] = useState('')
  const [busy, setBusy] = useState(false)
  const locked = useRef(false)
  const operation = useRef(0)
  const [tasteIndex, setTasteIndex] = useState(0)
  const [tasteAnswers, setTasteAnswers] = useState<number[]>([])
  const [story, setStory] = useState('')
  const [emotion, setEmotion] = useState<Emotion>('calm')
  const [selectedEmotion, setSelectedEmotion] = useState<Emotion>('calm')
  const [confidence, setConfidence] = useState('')
  const [candidates, setCandidates] = useState<Emotion[]>([])
  const [activeTrack, setActiveTrack] = useState(0)
  const [playing, updatePlaying] = useState(false)
  const [progress, setProgress] = useState<number[]>([0, 0, 0])
  const [liked, setLiked] = useState<number[]>([])
  const [completed, setCompleted] = useState<number[]>([])
  const [engraved, setEngraved] = useState<number | null>(null)
  const [lpEmotion, setLpEmotion] = useState<Emotion>('happy')
  const [savedToday, setSavedToday] = useState(false)
  const [notice, setNotice] = useState('')
  const [kstDate, setKstDate] = useState(today)
  const [viewDate, setViewDate] = useState('')
  const [records, setRecords] = useState<any[]>([])
  const [tracks, setTracks] = useState<Track[]>([])
  const [readOnly, setReadOnly] = useState(false)
  const audio = useRef<HTMLAudioElement | null>(null)
  const recording = useRef<MediaRecorder | null>(null)
  const preparingMicrophone = useRef(false)
  const readOnlyOrigin = useRef<'history' | 'lp'>('history')
  const microphone = useRef<MediaStream | null>(null)
  const recordingTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const playback = useRef({ index: 0, tracks, readOnly, completed })
  playback.current = { index: activeTrack, tracks, readOnly, completed }
  const dragStart = useRef<number | null>(null)

  function resetPlayback() {
    audio.current?.pause()
    if (audio.current) audio.current.removeAttribute('src')
    setTracks([])
    setProgress([0, 0, 0])
    setLiked([])
    setCompleted([])
    setEngraved(null)
    setActiveTrack(0)
  }

  function enterApp() {
    setScreen('app')
    setTab('record')
  }

  function fail(error: any) {
    if (error?.name === 'AbortError') return
    audio.current?.pause()
    if (error.status === 401) {
      api.clear()
      resetPlayback()
      setRecords([])
      setStory('')
      setSavedToday(false)
      setAuthError('다시 로그인해 주세요.')
      setScreen('login')
    } else {
      setNotice(
        error.detail?.code === 'risk_text'
          ? '지금은 안전이 우선이에요. 도움 안내를 확인해 주세요.'
          : error.message || '요청을 처리하지 못했어요.',
      )
      enterApp()
    }
  }

  async function perform(work: () => Promise<any>, done: (result: any) => void) {
    if (locked.current) return
    locked.current = true
    setBusy(true)
    const sent = ++operation.current
    try {
      const result = await work()
      if (sent === operation.current) done(result)
    } catch (error) {
      if (sent === operation.current) fail(error)
    } finally {
      locked.current = false
      setBusy(false)
    }
  }

  async function reloadRecords() {
    const data = await api.records()
    setRecords(data.records)
    setSavedToday(data.records.some((record: any) => record.record_date === today()))
    return data.records
  }

  useEffect(() => {
    const player = new Audio()
    player.preload = 'metadata'
    audio.current = player
    player.onplay = () => updatePlaying(true)
    player.onpause = () => updatePlaying(false)
    player.ontimeupdate = () => {
      const index = playback.current.index
      if (Number.isFinite(player.duration) && player.duration > 0) {
        setProgress((current) =>
          current.map((value, i) =>
            i === index ? Math.min(100, (player.currentTime / player.duration) * 100) : value,
          ),
        )
      }
    }
    player.onended = () => {
      if (!hasCompletedPlayback(player.played, player.duration)) return
      const current = playback.current
      const complete = () =>
        setCompleted((items) => (items.includes(current.index) ? items : [...items, current.index]))
      if (current.readOnly) complete()
      else
        api
          .feedback(current.tracks[current.index].order, { is_completed: true, is_skipped: false })
          .then(complete)
          .catch(fail)
    }
    player.onerror = () => {
      if (player.getAttribute('src'))
        fail(new Error('음원을 재생하지 못했어요. 다시 시도해 주세요.'))
    }
    return () => {
      operation.current += 1
      player.pause()
      player.removeAttribute('src')
      player.load()
      if (recordingTimer.current) clearTimeout(recordingTimer.current)
      microphone.current?.getTracks().forEach((track) => track.stop())
      api.clear()
    }
  }, [api])

  useEffect(() => {
    const timer = setInterval(() => {
      const next = today()
      if (next !== kstDate) {
        operation.current += 1
        resetPlayback()
        api.draft = null
        setStory('')
        setKstDate(next)
        setSavedToday(false)
        if (api.token) reloadRecords().catch(fail)
        enterApp()
      }
    }, 30000)
    return () => clearInterval(timer)
  }, [kstDate, api])

  async function authenticate(signup: boolean) {
    if (locked.current) return false
    if (!/^[a-z0-9]{4,20}$/.test(username) || password.length < 8 || password.length > 64) {
      setAuthError('아이디는 영문 소문자·숫자 4~20자, 비밀번호는 8~64자로 입력해 주세요.')
      return false
    }
    locked.current = true
    setBusy(true)
    setAuthError('')
    resetPlayback()
    setRecords([])
    setStory('')
    setSavedToday(false)
    try {
      const result = await api.signIn(username, password, signup)
      setPassword('')
      setTasteAnswers([])
      setTasteIndex(0)
      await reloadRecords()
      if (result.offer) setScreen('taste-intro')
      else enterApp()
      return true
    } catch (error: any) {
      api.clear()
      setAuthError(error.message)
      return false
    } finally {
      locked.current = false
      setBusy(false)
    }
  }

  function applyAnalysis(result: any) {
    const predicted = emotionId(result.emotion) as Emotion | undefined
    setStory(result.text || '')
    setConfidence(result.confidence)
    const ranked = Object.entries(result.probs || {})
      .sort((a: any, b: any) => b[1] - a[1])
      .map(([label]) => emotionId(label) as Emotion)
    setCandidates(result.confidence === '중간' ? ranked.slice(0, 2) : [])
    if (predicted) {
      setEmotion(predicted)
      setSelectedEmotion(predicted)
    }
    setScreen(result.confidence === '높음' && predicted ? 'confirm' : 'select')
  }

  async function analyzeStory() {
    if (!story.trim()) {
      setNotice('오늘의 이야기를 입력해 주세요.')
      return
    }
    resetPlayback()
    setNotice('')
    await perform(async () => {
      setScreen('analyzing')
      return api.analyze(story)
    }, applyAnalysis)
  }

  async function recordVoice() {
    if (recording.current?.state === 'recording') {
      recording.current.stop()
      return
    }
    if (locked.current || preparingMicrophone.current) return
    if (!navigator.mediaDevices?.getUserMedia) {
      fail(new Error('이 브라우저에서 마이크를 사용할 수 없어요.'))
      return
    }
    const generation = api.generation
    preparingMicrophone.current = true
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (generation !== api.generation) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      microphone.current = stream
      const recorder = new MediaRecorder(stream)
      recording.current = recorder
      const chunks: Blob[] = []
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data)
      }
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop())
        if (recordingTimer.current) clearTimeout(recordingTimer.current)
        setNotice('')
        if (generation !== api.generation) return
        resetPlayback()
        perform(async () => {
          setScreen('analyzing')
          try {
            return await api.voice(new Blob(chunks, { type: recorder.mimeType }))
          } catch (error: any) {
            if (error.detail?.code === 'uncertain_transcript') setStory(error.detail.text || '')
            throw error
          }
        }, applyAnalysis)
      }
      recorder.start()
      setNotice('녹음 중이에요. 다시 누르면 마치고, 최대 10초까지 녹음해요.')
      recordingTimer.current = setTimeout(() => {
        if (recorder.state === 'recording') recorder.stop()
      }, 10000)
    } catch {
      microphone.current?.getTracks().forEach((track) => track.stop())
      fail(new Error('마이크 권한과 연결 상태를 확인해 주세요.'))
    } finally {
      preparingMicrophone.current = false
    }
  }

  async function recommend(selected: Emotion) {
    audio.current?.pause()
    setNotice('')
    await perform(
      () => api.recommend(selected, story),
      (lp) => {
        setSelectedEmotion(selected)
        setReadOnly(false)
        setViewDate('')
        setTracks(trackList(lp.songs))
        setProgress([0, 0, 0])
        setLiked([])
        setCompleted([])
        setEngraved(null)
        setActiveTrack(0)
        setScreen('player')
        const generation = api.generation
        const version = api.draft?.version
        api
          .reasons(lp.record_id)
          .then((result) => {
            if (
              generation !== api.generation ||
              api.draft?.id !== lp.record_id ||
              api.draft?.version !== version
            )
              return
            setTracks((current) =>
              current.map((track) => ({
                ...track,
                reason:
                  result.reasons.find((reason: any) => reason.song_id === track.id)?.text ||
                  track.reason,
              })),
            )
          })
          .catch(() => {})
      },
    )
  }

  async function pickTrack(index: number) {
    try {
      const track = tracks[index]
      if (!track?.audio_url) throw new Error('이 곡의 재생 주소를 사용할 수 없어요.')
      const player = audio.current!
      if (
        index !== activeTrack &&
        !readOnly &&
        player.currentTime > 0 &&
        !completed.includes(activeTrack)
      ) {
        await api.feedback(tracks[activeTrack].order, { is_skipped: true, is_liked: false })
        setLiked((items) => items.filter((item) => item !== activeTrack))
      }
      const src = api.url(track.audio_url)
      if (player.getAttribute('src') !== src) {
        player.pause()
        player.src = src
      }
      setActiveTrack(index)
      playback.current.index = index
      await player.play()
    } catch (error) {
      fail(error)
    }
  }

  function toggleLike(index: number) {
    if (readOnly) return
    perform(
      () =>
        api.feedback(tracks[index].order, { is_liked: !liked.includes(index), is_skipped: false }),
      (result) => {
        setLiked((items) =>
          result.is_liked
            ? [...new Set([...items, index])]
            : items.filter((item) => item !== index),
        )
        if (!result.is_liked && engraved === index) setEngraved(null)
      },
    )
  }

  function finishListening() {
    audio.current?.pause()
    if (readOnly) {
      backFromPlayer()
      return
    }
    perform(
      () => api.finish(),
      () => setScreen('engrave'),
    )
  }

  function finalizeRecord(withSong = true) {
    perform(
      async () => {
        await api.save(withSong && engraved !== null ? [tracks[engraved].order] : [])
        return reloadRecords()
      },
      () => {
        setSavedToday(true)
        enterApp()
      },
    )
  }

  function openHistory(record: any) {
    readOnlyOrigin.current = 'history'
    if (!record.songs?.length) {
      setNotice(record.record_text || '저장한 음악이 없어요.')
      enterApp()
      return
    }
    audio.current?.pause()
    setReadOnly(true)
    setSelectedEmotion(emotionId(record.emotion_final) as Emotion)
    setViewDate(record.record_date)
    setTracks(trackList(record.songs))
    setActiveTrack(0)
    setProgress(record.songs.map(() => 0))
    setLiked(record.songs.flatMap((song: any, index: number) => (song.is_liked ? [index] : [])))
    setScreen('player')
  }

  function openCollection(selected: Emotion) {
    setLpEmotion(selected)
    if (selected !== lpEmotion) return
    perform(
      () => api.collection(selected),
      (collection) => {
        if (!collection.songs.length) {
          setNotice('이 감정의 LP에 저장된 음악이 없어요.')
          enterApp()
          return
        }
        readOnlyOrigin.current = 'lp'
        setReadOnly(true)
        setSelectedEmotion(selected)
        setViewDate('')
        setTracks(trackList(collection.songs.slice(0, 3)))
        setActiveTrack(0)
        setProgress([0, 0, 0])
        setLiked([])
        setScreen('player')
      },
    )
  }

  function backFromPlayer() {
    audio.current?.pause()
    if (!api.token) setScreen('login')
    else if (readOnly) {
      setScreen('app')
      setTab(readOnlyOrigin.current)
    } else setScreen('select')
  }

  const monthLabel = new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: 'long',
  }).format(new Date(`${kstDate}T12:00:00+09:00`))
  return {
    screen,
    setScreen: (next: Screen) => {
      if (next === 'select' && screen === 'confirm') setCandidates([])
      setScreen(next)
    },
    tab,
    setTab,
    username,
    setUsername,
    password,
    setPassword,
    authError,
    setAuthError,
    busy,
    tasteIndex,
    tasteAnswers,
    story,
    setStory,
    emotion,
    selectedEmotion,
    setSelectedEmotion,
    confidence,
    candidates,
    activeTrack,
    playing,
    progress,
    liked,
    completed,
    engraved,
    setEngraved,
    lpEmotion,
    setLpEmotion,
    savedToday,
    notice,
    kstDate,
    playDate: viewDate || kstDate,
    records,
    tracks,
    readOnly,
    dragStart,
    monthLabel,
    login: () => authenticate(false),
    signup: () => authenticate(true),
    enterApp,
    analyzeStory,
    recordVoice,
    chooseTaste: (choice: number) => {
      setTasteAnswers((answers) => [...answers, choice])
      setTasteIndex((index) => Math.min(index + 1, 11))
    },
    saveTaste: () =>
      perform(() => {
        const answers = Array<string>(12)
        QUESTION_ORDER.forEach((question: number, index: number) => {
          answers[question] = tasteAnswers[index] === 0 ? '가' : '나'
        })
        return api.saveTaste(answers)
      }, enterApp),
    skipTaste: () => {
      setTasteAnswers([])
      setTasteIndex(0)
      enterApp()
    },
    cancelAnalysis: () => {
      operation.current += 1
      enterApp()
    },
    recommend,
    pickTrack,
    toggleLike,
    finishListening,
    finalizeRecord,
    openHistory,
    openCollection,
    backFromPlayer,
    setPlaying: (value: boolean) => {
      if (!value) audio.current?.pause()
      updatePlaying(value)
    },
    publicLibrary: () =>
      perform(
        () => api.library(),
        (result) => {
          if (!result.tracks.length) throw new Error('등록된 재생 음원이 없어요.')
          setReadOnly(true)
          setTracks(trackList(result.tracks.slice(0, 3)))
          setProgress([0, 0, 0])
          setLiked([])
          setActiveTrack(0)
          setScreen('player')
        },
      ),
  }
}
