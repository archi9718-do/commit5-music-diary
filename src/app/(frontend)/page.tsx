import { MoodWaveApp } from './components/MoodWaveApp'

export default function HomePage() {
  return <MoodWaveApp apiBase={process.env.NEXT_PUBLIC_API_BASE_URL || ''} evaluation={process.env.NEXT_PUBLIC_NGROK_EVALUATION === '1'} />
}
