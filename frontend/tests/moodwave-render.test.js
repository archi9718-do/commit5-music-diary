import assert from 'node:assert/strict'
import test from 'node:test'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

test('PR 화면은 서버 렌더링에서 로그인 화면과 기존 디자인 클래스를 유지한다', async () => {
  const server = await createServer({
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, watch: null, ws: false },
  })
  try {
    const { MoodWaveApp } = await server.ssrLoadModule(
      '../src/app/(frontend)/components/MoodWaveApp.tsx',
    )
    const html = renderToStaticMarkup(React.createElement(MoodWaveApp))
    assert.match(html, /MOOD WAVE/)
    assert.match(html, /bg-\[#da81a8\]/)
    assert.match(html, /id="username"/)
    assert.match(html, /id="password"/)
    assert.ok(!html.includes('QA Track'))
  } finally {
    await server.close()
  }
})
