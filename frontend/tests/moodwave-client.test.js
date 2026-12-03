import assert from 'node:assert/strict'
import test from 'node:test'
import { MoodwaveClient } from '../../src/lib/moodwave-client.js'

function clientWith(responses, evaluation = false) {
  const calls = []
  const client = new MoodwaveClient({
    base: 'https://example.test',
    evaluation,
    fetcher: async (url, init) => {
      calls.push({
        url,
        ...init,
        parsed: init.body && !(init.body instanceof Blob) ? JSON.parse(init.body) : init.body,
      })
      const next = responses.shift()
      assert.ok(next, `unexpected request ${url}`)
      return new Response(next.status === 204 ? null : JSON.stringify(next.body), {
        status: next.status || 200,
      })
    },
  })
  return { client, calls }
}

test('브라우저 fetch의 Window 수신 객체를 유지한다', async () => {
  const previous = globalThis.fetch
  globalThis.fetch = function () {
    assert.equal(this, globalThis)
    return Promise.resolve(new Response(JSON.stringify({ records: [] })))
  }
  try {
    assert.deepEqual(await new MoodwaveClient().records(), { records: [] })
  } finally {
    globalThis.fetch = previous
  }
})

test('기존 가입·로그인·취향 권유 계약과 세션 헤더를 사용한다', async () => {
  const { client, calls } = clientWith([
    { body: { token: 'session', login_id: 'member' } },
    { body: { login_id: 'member', taste_offered: false } },
    { body: null },
    { body: { claimed: true } },
  ])
  const result = await client.signIn('member', 'password', true)
  assert.deepEqual(
    calls.map((call) => new URL(call.url).pathname),
    ['/api/auth/signup', '/api/me', '/api/me/taste', '/api/me/taste-offer'],
  )
  assert.deepEqual(calls[0].parsed, { login_id: 'member', password: 'password' })
  assert.equal(calls[1].headers.Authorization, 'Bearer session')
  assert.equal(result.offer, true)
})

test('평가 주소에서는 앱 토큰을 X-MoodWave-Session으로 보낸다', async () => {
  const { client, calls } = clientWith([{ body: { records: [] } }, { status: 204 }], true)
  client.token = 'session'
  await client.records('2026-12')
  await client.logout()
  assert.equal(calls[0].headers['X-MoodWave-Session'], 'session')
  assert.equal(calls[0].headers.Authorization, undefined)
  assert.equal(client.token, null)
})

test('분석 실패 시 서버가 준 초안 기준으로 기록하고 직접 선택으로 진행한다', async () => {
  const baseline = { record_date: '2026-12-03', record_id: 7, draft_version: 2 }
  const { client, calls } = clientWith([
    { status: 503, body: { detail: { code: 'analysis_unavailable', expected_draft: baseline } } },
    { body: { record_id: 7, draft_version: 3, text: '기록' } },
  ])
  const result = await client.analyze('기록')
  assert.equal(result.confidence, '낮음')
  assert.deepEqual(calls[1].parsed.expected_draft, baseline)
  assert.deepEqual(client.draft, { id: 7, version: 3 })
})

test('위험 문구 오류에서는 수동 저장으로 우회하지 않는다', async () => {
  const { client, calls } = clientWith([{ status: 422, body: { detail: { code: 'risk_text' } } }])
  await assert.rejects(client.analyze('검사 대상'), (error) => error.detail.code === 'risk_text')
  assert.equal(calls.length, 1)
  assert.equal(client.draft, null)
})

test('추천 후 최신 버전과 실제 곡 응답을 사용하고 피드백·새김을 직렬 저장한다', async () => {
  const songs = [{ song_id: 'custom_1', recommend_order: 1, audio_url: '/api/audio/custom_1' }]
  const { client, calls } = clientWith([
    { body: { songs, draft_version: 4 } },
    { body: { record_id: 7, songs, draft_version: 4 } },
    { body: { is_liked: true } },
    { body: [] },
  ])
  client.draft = { id: 7, version: 3 }
  const result = await client.recommend('happy', '기록')
  assert.deepEqual(calls[0].parsed, { record_id: 7, draft_version: 3, confirmed_emotion: '좋음' })
  assert.equal('taste_side' in calls[0].parsed, false)
  assert.equal(result.songs[0].audio_url, '/api/audio/custom_1')
  await Promise.all([client.feedback(1, { is_liked: true }), client.save([1])])
  assert.equal(calls[2].parsed.draft_version, 4)
  assert.deepEqual(calls[3].parsed, { draft_version: 4, recommend_orders: [1] })
})

test('새김 실패는 실패로 전달하고 다음 재시도가 가능하다', async () => {
  const { client } = clientWith([{ status: 500, body: { detail: '저장 실패' } }, { body: [] }])
  client.draft = { id: 7, version: 3 }
  await assert.rejects(client.save([]), /저장 실패/)
  assert.deepEqual(await client.save([]), [])
})

test('녹음 Blob은 raw body와 실제 MIME 형식으로 보낸다', async () => {
  const { client, calls } = clientWith([{ body: { record_id: 7, draft_version: 1 } }])
  const blob = new Blob(['voice'], { type: 'audio/webm' })
  await client.voice(blob)
  assert.equal(calls[0].url, 'https://example.test/api/records/voice')
  assert.equal(calls[0].headers['Content-Type'], 'audio/webm')
  assert.equal(calls[0].body, blob)
})

test('로그아웃 뒤 도착한 다른 계정의 응답을 버린다', async () => {
  let complete
  const client = new MoodwaveClient({
    fetcher: () =>
      new Promise((resolve) => {
        complete = resolve
      }),
  })
  client.token = 'old-session'
  const pending = client.records()
  client.clear()
  complete(new Response(JSON.stringify({ records: [{ record_text: 'private' }] })))
  await assert.rejects(pending, (error) => error.name === 'AbortError')
})
