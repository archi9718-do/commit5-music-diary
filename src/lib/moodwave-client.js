// FastAPI 계약과 PR 화면의 감정 ID를 연결합니다. 토큰은 메모리에만 보관합니다.
export const emotionLabels = {
  happy: '좋음',
  calm: '무난함',
  sadness: '가라앉음',
  irritable: '예민함',
}
export const emotionId = (label) =>
  Object.keys(emotionLabels).find((id) => emotionLabels[id] === label)

export class MoodwaveClient {
  constructor({ base = '', evaluation = false, fetcher = globalThis.fetch.bind(globalThis) } = {}) {
    this.base = base.replace(/\/+$/, '')
    this.evaluation = evaluation
    this.fetcher = fetcher
    this.token = null
    this.draft = null
    this.generation = 0
    this.pending = Promise.resolve()
  }

  url(path) {
    return `${this.base}${path}`
  }

  async request(path, method = 'GET', body, publicRequest = false) {
    const generation = this.generation
    const headers = {}
    if (this.token && !publicRequest) {
      headers[this.evaluation ? 'X-MoodWave-Session' : 'Authorization'] = this.evaluation
        ? this.token
        : `Bearer ${this.token}`
    }
    const raw = typeof Blob !== 'undefined' && body instanceof Blob
    if (body !== undefined)
      headers['Content-Type'] = raw ? body.type || 'application/octet-stream' : 'application/json'
    const response = await this.fetcher(this.url(`/api${path}`), {
      method,
      headers,
      signal: AbortSignal.timeout(30000),
      ...(body === undefined ? {} : { body: raw ? body : JSON.stringify(body) }),
    })
    if (generation !== this.generation)
      throw new DOMException('로그인 상태가 바뀌었어요.', 'AbortError')
    const data = response.status === 204 ? null : await response.json().catch(() => undefined)
    if (!response.ok) {
      const detail = data?.detail
      const error = new Error(
        typeof detail === 'string' ? detail : detail?.message || '서버 요청을 처리하지 못했어요.',
      )
      error.status = response.status
      error.detail = detail
      throw error
    }
    if (data === undefined) throw new Error('서버 응답 형식을 확인해 주세요.')
    return data
  }

  mutate(work) {
    const generation = this.generation
    const result = this.pending.then(() => {
      if (generation !== this.generation)
        throw new DOMException('로그인 상태가 바뀌었어요.', 'AbortError')
      return work()
    })
    this.pending = result.catch(() => {})
    return result
  }

  async signIn(loginId, password, signup = false) {
    this.clear()
    const session = await this.request(
      signup ? '/auth/signup' : '/auth/login',
      'POST',
      { login_id: loginId, password },
      true,
    )
    this.token = session.token
    const account = await this.request('/me')
    const taste = await this.request('/me/taste')
    const offer = taste ? false : (await this.request('/me/taste-offer', 'POST')).claimed
    return { account, taste, offer }
  }

  clear() {
    this.generation += 1
    this.token = null
    this.draft = null
    this.pending = Promise.resolve()
  }

  async logout() {
    try {
      if (this.token) await this.request('/auth/logout', 'POST')
    } finally {
      this.clear()
    }
  }

  saveTaste(answers) {
    return this.request('/me/taste', 'PUT', { answers })
  }
  records(month) {
    return this.request(`/me/records${month ? `?month=${encodeURIComponent(month)}` : ''}`)
  }
  collection(emotion) {
    return this.request(`/me/lps?emotion=${encodeURIComponent(emotionLabels[emotion])}`)
  }
  library() {
    return this.request('/audio', 'GET', undefined, true)
  }

  analyze(text) {
    return this.mutate(async () => {
      let result
      try {
        result = await this.request('/records/analyze', 'POST', { text })
      } catch (error) {
        if (
          error.status !== 503 ||
          error.detail?.code !== 'analysis_unavailable' ||
          !error.detail.expected_draft
        )
          throw error
        result = await this.request('/records', 'POST', {
          text,
          expected_draft: error.detail.expected_draft,
        })
        result.confidence = '낮음'
      }
      this.draft = { id: result.record_id, version: result.draft_version }
      return result
    })
  }

  voice(blob) {
    return this.mutate(async () => {
      const result = await this.request('/records/voice', 'POST', blob)
      this.draft = { id: result.record_id, version: result.draft_version }
      return result
    })
  }

  recommend(emotion, text) {
    return this.mutate(async () => {
      if (!this.draft) {
        const record = await this.request('/records', 'POST', { text })
        this.draft = { id: record.record_id, version: record.draft_version }
      }
      const result = await this.request('/recommendations', 'POST', {
        record_id: this.draft.id,
        draft_version: this.draft.version,
        confirmed_emotion: emotionLabels[emotion],
      })
      this.draft.version = result.draft_version
      return this.request(`/records/${this.draft.id}/lp`)
    })
  }

  reasons(recordId) {
    return this.request(`/records/${recordId}/reasons`, 'POST')
  }

  feedback(order, changes) {
    const draft = { ...this.draft }
    return this.mutate(() =>
      this.request(`/records/${draft.id}/songs/${order}`, 'PATCH', {
        ...changes,
        draft_version: draft.version,
      }),
    )
  }

  finish() {
    const draft = { ...this.draft }
    return this.mutate(() =>
      this.request(`/records/${draft.id}/flow/end`, 'POST', { draft_version: draft.version }),
    )
  }

  save(orders) {
    const draft = { ...this.draft }
    return this.mutate(() =>
      this.request(`/records/${draft.id}/engrave`, 'POST', {
        draft_version: draft.version,
        recommend_orders: orders,
      }),
    )
  }
}
