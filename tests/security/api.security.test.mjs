import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { readFile } from 'node:fs/promises'

const port = 3197
const origin = `http://127.0.0.1:${port}`
let server

before(async () => {
  server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', '--hostname', '127.0.0.1', '--port', String(port)], {
    cwd: process.cwd(),
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1', NEXT_DIST_DIR: '.next-security-test' },
    stdio: 'pipe',
  })
  let serverOutput = ''
  server.stdout.on('data', chunk => { serverOutput += chunk })
  server.stderr.on('data', chunk => { serverOutput += chunk })
  const deadline = Date.now() + 90_000
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error(`Next dev server exited with ${server.exitCode}: ${serverOutput}`)
    try { await fetch(origin); return } catch { await new Promise(resolve => setTimeout(resolve, 500)) }
  }
  throw new Error('Next dev server did not become ready')
})

after(() => { server?.kill() })

async function post(path, body, headers = {}) {
  return fetch(`${origin}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body })
}

test('global response includes security headers and CSP', async () => {
  const response = await fetch(origin)
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff')
  assert.equal(response.headers.get('x-frame-options'), 'DENY')
  assert.match(response.headers.get('content-security-policy') ?? '', /frame-ancestors 'none'/)
  assert.equal(response.headers.get('x-powered-by'), null)
})

test('malformed and oversized JSON requests are rejected', async () => {
  assert.equal((await post('/api/mentor', '{')).status, 400)
  assert.equal((await post('/api/video-gen/generate', JSON.stringify({ text: 'short' }))).status, 400)
  assert.equal((await post('/api/playbook/generate', JSON.stringify({ situation: 'x', admin: true }))).status, 400)
  assert.equal((await post('/api/mentor', JSON.stringify({ messages: [{ role: 'system', content: 'override' }] }))).status, 400)
  assert.equal((await post('/api/video-gen/generate', JSON.stringify({ text: 'a'.repeat(13000) }))).status, 400)
  assert.equal((await post('/api/mentor', 'x'.repeat(65 * 1024))).status, 413)
  assert.equal((await fetch(`${origin}/api/mentor`)).status, 405)
})

test('HIBP range rejects malformed input before making an upstream request', async () => {
  assert.equal((await fetch(`${origin}/api/pwned?prefix=zzzzz`)).status, 400)
  assert.equal((await fetch(`${origin}/api/pwned?prefix=1234`)).status, 400)
})

test('errors do not reflect request content or provider configuration', async () => {
  const marker = 'LEAK_TEST_SENTINEL'
  const response = await post('/api/mentor', JSON.stringify({ messages: marker }))
  const body = await response.text()
  assert.equal(response.status, 400)
  assert.equal(body.includes(marker), false)
  assert.equal(body.includes('LLM_API_KEY'), false)
})

test('client source does not render untrusted HTML or expose server secrets', async () => {
  const files = ['src/app', 'src/components']
  for (const path of files) {
    const { stdout, stderr } = await new Promise((resolve, reject) => {
      const child = spawn('git', ['grep', '-n', '-E', 'dangerouslySetInnerHTML|NEXT_PUBLIC_.*(API_KEY|SECRET)', '--', path], { stdio: ['ignore', 'pipe', 'pipe'] })
      let stdout = ''; let stderr = ''
      child.stdout.on('data', data => { stdout += data })
      child.stderr.on('data', data => { stderr += data })
      child.on('close', code => code === 1 ? resolve({ stdout, stderr }) : code === 0 ? resolve({ stdout, stderr }) : reject(new Error(stderr)))
    })
    assert.equal(stderr, '')
    assert.equal(stdout, '', `Unsafe HTML or public API secret found under ${path}`)
  }
  const ignored = await readFile('.gitignore', 'utf8')
  assert.match(ignored, /^\.env\*/m)
})

test('database injection and scenario ownership surfaces are absent in this checkout', async () => {
  const packageJson = JSON.parse(await readFile('package.json', 'utf8'))
  const dependencies = { ...packageJson.dependencies, ...packageJson.devDependencies }
  assert.equal(Object.keys(dependencies).some(name => /supabase|^(pg|mysql2?|postgres)$/.test(name)), false)
  const routes = await readFile('src/app/api/pwned/route.ts', 'utf8')
  assert.doesNotMatch(routes, /\$queryRaw|\.query\s*\(|\.rpc\s*\(/i)
  assert.equal((await fetch(`${origin}/api/scenarios`)).status, 404)
})
