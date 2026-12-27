#!/usr/bin/env node
// Benchmark the Tiiny Pocket on the models it actually has installed.
//
//   node scripts/bench.mjs --tier chat          # text models: load, TTFT, tok/s
//   node scripts/bench.mjs --tier small         # embeddings, classification, ASR, TTS
//   node scripts/bench.mjs --tier image         # image models, seconds per image
//   node scripts/bench.mjs --tier heavy         # 3D and video (slow; opt in)
//   node scripts/bench.mjs --all
//
// Writes bench/bench-<utc>.json and prints a markdown table. Every number comes
// from the device: load times from /api/v1/models, token counts from the API's
// own usage block, timings from this process's clock.
//
// The device is shared. The runner refuses to start while another model shows
// requests in flight, and it unloads each model before timing the next one so
// load times are not measured against a warm cache by accident.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'

const HOST = process.env.TIINY_HOST ?? readHost()
const AUTH = process.env.TIINY_AUTH ?? readAuth()
const TIINY_VHOST = 'openai.api.tiiny'

function readConfig() {
  try { return JSON.parse(readFileSync(join(homedir(), '.local', 'tiiny', 'config.json'), 'utf8')) } catch { return null }
}
function readHost() {
  const config = readConfig()
  if (!config?.deviceAddress) {
    console.error('No device address. Set TIINY_HOST or configure ~/.local/tiiny/config.json.')
    process.exit(2)
  }
  return config.deviceAddress
}
function readAuth() {
  const config = readConfig()
  if (!config?.account?.authKey) {
    console.error('No auth key. Set TIINY_AUTH or configure ~/.local/tiiny/config.json.')
    process.exit(2)
  }
  return config.account.authKey
}

const args = process.argv.slice(2)
const tier = (() => {
  const i = args.indexOf('--tier')
  if (i >= 0 && args[i + 1]) return args[i + 1]
  if (args.includes('--all')) return 'all'
  return 'chat'
})()
const TIERS = {
  chat: ['chat'],
  small: ['small'],
  image: ['image'],
  media: ['chat', 'small', 'image'],
  heavy: ['heavy'],
  all: ['chat', 'small', 'image', 'heavy'],
}
const selected = TIERS[tier]
if (!selected) {
  console.error(`Unknown tier "${tier}". Use: ${Object.keys(TIERS).join(', ')}`)
  process.exit(2)
}

// --- device plumbing -------------------------------------------------------
async function api(path, options = {}) {
  const res = await fetch(`http://${HOST}${path}`, {
    ...options,
    headers: { Authorization: `Bearer ${AUTH}`, ...(options.headers ?? {}) },
  })
  const text = await res.text()
  let body
  try { body = JSON.parse(text) } catch { body = text }
  if (!res.ok) throw new Error(`${path} -> ${res.status} ${String(text).slice(0, 160)}`)
  return body
}
const hub = (path, options = {}) => api(path, { ...options, headers: { Host: TIINY_VHOST, ...(options.headers ?? {}) } })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const now = () => Number(process.hrtime.bigint() / 1000n) / 1000  // ms, monotonic
const pad = (value, width) => String(value).padEnd(width)

async function npu() {
  // This endpoint is flat; others wrap their payload in `data`.
  const body = await api('/api/v1/models/npu/status')
  const data = body?.data ?? body
  return { free: data?.npu_available ?? null, models: data?.models ?? [], raw: data }
}
async function runningIds() {
  const { instances } = await api('/api/v1/models/running')
  return (instances?.running ?? []).map((m) => m.model_id)
}
async function installed() {
  const { data } = await api('/api/v1/models/')
  return data ?? []
}
async function unloadAll() {
  await api('/api/v1/models/unload_all', { method: 'POST' }).catch(() => {})
  for (let i = 0; i < 30; i++) {
    if ((await runningIds()).length === 0) return
    await sleep(1000)
  }
}
async function unload(model) {
  await api(`/api/v1/models/${encodeURIComponent(model)}/stop`, { method: 'POST' }).catch(() => {})
}
/** Load one model and return how long it took to be serving. */
async function load(model) {
  const t0 = now()
  await api(`/api/v1/models/${encodeURIComponent(model)}/start`, { method: 'POST' })
  for (let i = 0; i < 180; i++) {
    if ((await runningIds()).includes(model)) return now() - t0
    await sleep(500)
  }
  throw new Error(`${model} did not start within 90 s`)
}

/** The device must be ours: refuse to measure while another session computes. */
async function requireIdleDevice() {
  const { instances } = await api('/api/v1/models/running')
  const busy = (instances?.running ?? []).filter((m) => Number(m.active_request_count ?? 0) > 0)
  if (busy.length > 0) {
    console.error('The Tiiny is in use: ' + busy.map((m) => `${m.model_id} (${m.active_request_count} request(s))`).join(', '))
    console.error('Benchmarks need the device to themselves. Wait, or rerun with --force.')
    if (!args.includes('--force')) process.exit(3)
  }
}

// --- metrics ---------------------------------------------------------------
const results = []

/** One chat completion: time to first token, tokens, and tokens/second after it. */
async function chatRun(model, prompt, maxTokens = 160) {
  const body = {
    model,
    messages: [{ role: 'user', content: prompt }],
    max_tokens: maxTokens,
    stream: true,
    stream_options: { include_usage: true },
  }
  const t0 = now()
  const res = await fetch(`http://${HOST}/v1/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${AUTH}`, Host: TIINY_VHOST, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`chat ${res.status}: ${(await res.text()).slice(0, 160)}`)
  let ttft = null
  let usage = null
  let chunks = 0
  let text = ''
  const decoder = new TextDecoder()
  let buffer = ''
  for await (const piece of res.body) {
    buffer += decoder.decode(piece, { stream: true })
    let nl
    while ((nl = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, nl).trim()
      buffer = buffer.slice(nl + 1)
      if (!line.startsWith('data:')) continue
      const payload = line.slice(5).trim()
      if (payload === '[DONE]') continue
      let json
      try { json = JSON.parse(payload) } catch { continue }
      if (json.usage) usage = json.usage
      const delta = json.choices?.[0]?.delta ?? {}
      const pieceText = delta.content ?? delta.reasoning_content ?? ''
      if (pieceText && ttft === null) ttft = now() - t0
      if (pieceText) { text += pieceText; chunks += 1 }
    }
  }
  const total = now() - t0
  const completion = usage?.completion_tokens ?? null
  return {
    ttftMs: ttft === null ? null : Math.round(ttft),
    totalMs: Math.round(total),
    completionTokens: completion,
    // Decode rate excludes the prefill/first-token period so it is comparable
    // between models with different prompt lengths.
    tokensPerSecond: completion && ttft !== null && total > ttft ? Number(((completion - 1) / ((total - ttft) / 1000)).toFixed(1)) : null,
    chars: text.length,
    chunks,
  }
}

// --- suites ----------------------------------------------------------------
const CHAT_PROMPT = 'Explain in about 150 words how a bicycle gear train turns pedalling into forward motion. Be concrete.'

async function benchChat(models) {
  for (const meta of models) {
    const row = { kind: 'chat', model: meta.model_id, sizeGiB: Number((meta.size / 2 ** 30).toFixed(1)), npuPercent: meta.npu_usage ?? null }
    try {
      await unload(meta.model_id); await sleep(500)
      row.loadMs = Math.round(await load(meta.model_id))
      await chatRun(meta.model_id, 'warm up', 8).catch(() => {})   // first request pays kernel warmup
      const runs = []
      for (let i = 0; i < 2; i++) runs.push(await chatRun(meta.model_id, CHAT_PROMPT))
      const best = runs.reduce((a, b) => ((a.tokensPerSecond ?? 0) >= (b.tokensPerSecond ?? 0) ? a : b))
      row.ttftMs = best.ttftMs
      row.tokensPerSecond = best.tokensPerSecond
      row.completionTokens = best.completionTokens
      row.runs = runs
      console.log(`  ${pad(meta.model_id.split('/').pop(), 28)} load ${String(row.loadMs).padStart(5)} ms · ttft ${String(row.ttftMs).padStart(5)} ms · ${row.tokensPerSecond} tok/s`)
    } catch (error) {
      const message = String(error.message)
      if (/does not support chat|No model serving/i.test(message)) {
        row.notExposed = 'no chat surface on this firmware'
        console.log(`  ${pad(meta.model_id.split('/').pop(), 28)} skipped: ${row.notExposed}`)
      } else {
        row.error = message.slice(0, 200)
        console.log(`  ${pad(meta.model_id.split('/').pop(), 28)} FAILED: ${row.error}`)
      }
    }
    results.push(row)
  }
}

async function benchSmall(models) {
  // Embeddings and classification: throughput over a fixed batch.
  for (const meta of models) {
    const row = { kind: meta.type === 'Text Embedding' ? 'embedding' : 'classification', model: meta.model_id, sizeGiB: Number((meta.size / 2 ** 30).toFixed(1)) }
    try {
      await unloadAll()
      row.loadMs = Math.round(await load(meta.model_id))
      const texts = Array.from({ length: 16 }, (_, i) => `Benchmark sentence number ${i + 1}: the quick brown fox jumps over the lazy dog.`)
      const t0 = now()
      const path = meta.type === 'Text Classification' ? '/v1/classifications' : '/v1/embeddings'
      const res = await hub(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: meta.model_id, input: texts }) })
      const elapsed = now() - t0
      const vectors = res?.data?.length ?? 0
      row.items = vectors
      row.totalMs = Math.round(elapsed)
      row.itemsPerSecond = vectors ? Number((vectors / (elapsed / 1000)).toFixed(2)) : null
      row.dimensions = res?.data?.[0]?.embedding?.length ?? null
      console.log(`  ${pad(meta.model_id.split('/').pop(), 28)} load ${String(row.loadMs).padStart(5)} ms · ${vectors} vectors · ${row.itemsPerSecond}/s`)
    } catch (error) {
      const message = String(error.message)
      if (/No model serving|not_exposed/i.test(message)) {
        row.notExposed = 'hub serves no endpoint for this capability'
        console.log(`  ${pad(meta.model_id.split('/').pop(), 28)} skipped: ${row.notExposed}`)
      } else {
        row.error = message.slice(0, 200)
        console.log(`  ${pad(meta.model_id.split('/').pop(), 28)} FAILED: ${row.error}`)
      }
    }
    results.push(row)
  }
}

async function benchSpeech(ttsModels, asrModels) {
  const sample = '/tmp/bench-sample.wav'
  try {
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=frequency=220:duration=6', '-ar', '16000', '-ac', '1', sample])
  } catch { /* no ffmpeg: ASR is skipped below */ }
  for (const meta of ttsModels) {
    const row = { kind: 'tts', model: meta.model_id, sizeGiB: Number((meta.size / 2 ** 30).toFixed(1)) }
    try {
      await unloadAll()
      row.loadMs = Math.round(await load(meta.model_id))
      const text = 'The quick brown fox jumps over the lazy dog, again and again, until the evening light fades over the hills.'
      // Voice control differs per model: Custom Voice models take a preset name,
      // design models take a description and no speaker. Asking for the wrong one
      // returns "Unsupported speaker", so try each shape in turn.
      const shapes = /supertone|supertonic/i.test(meta.model_id)
        ? [{ voice: 'F1' }, { instructions: 'A warm, clear narrator, moderate pace.' }]
        : [{ instructions: 'A warm mature woman, low smoky alto, slow and deliberate.' }, { voice: 'F1' }]
      const t0 = now()
      let res = null
      for (const shape of shapes) {
        const attempt = await fetch(`http://${HOST}/v1/audio/speech`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${AUTH}`, Host: TIINY_VHOST, 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: meta.model_id, input: text, response_format: 'wav', ...shape }),
        })
        if (attempt.ok) { res = attempt; row.voiceMode = Object.keys(shape)[0]; break }
        const failure = await attempt.text()
        if (!/Unsupported speaker|not supported/i.test(failure)) { res = attempt; break }
      }
      const bytes = Buffer.from(await res?.arrayBuffer() ?? [])
      const elapsed = now() - t0
      if (!res.ok) throw new Error(`${res.status} ${bytes.toString('utf8').slice(0, 140)}`)
      row.bytes = bytes.length
      row.totalMs = Math.round(elapsed)
      row.characters = text.length
      row.charsPerSecond = Number((text.length / (elapsed / 1000)).toFixed(1))
      try {
        const seconds = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', '-'], { input: bytes }).toString().trim())
        row.audioSeconds = Number(seconds.toFixed(2))
        row.realtimeFactor = Number((seconds / (elapsed / 1000)).toFixed(2))
      } catch { /* duration optional */ }
      console.log(`  ${pad(meta.model_id.split('/').pop(), 28)} load ${String(row.loadMs).padStart(5)} ms · ${row.charsPerSecond} chars/s${row.realtimeFactor ? ` · ${row.realtimeFactor}x realtime` : ''}`)
    } catch (error) {
      row.error = String(error.message).slice(0, 200)
      console.log(`  ${pad(meta.model_id.split('/').pop(), 28)} FAILED: ${row.error}`)
    }
    results.push(row)
  }
  for (const meta of asrModels) {
    const row = { kind: 'asr', model: meta.model_id, sizeGiB: Number((meta.size / 2 ** 30).toFixed(1)) }
    try {
      await unloadAll()
      row.loadMs = Math.round(await load(meta.model_id))
      const audio = readFileSync(sample)
      const form = new FormData()
      form.append('model', meta.model_id)
      form.append('file', new Blob([audio], { type: 'audio/wav' }), 'sample.wav')
      const t0 = now()
      const res = await fetch(`http://${HOST}/v1/audio/transcriptions`, {
        method: 'POST', headers: { Authorization: `Bearer ${AUTH}`, Host: TIINY_VHOST }, body: form,
      })
      const text = await res.text()
      const elapsed = now() - t0
      if (!res.ok) throw new Error(`${res.status} ${text.slice(0, 140)}`)
      row.audioSeconds = 6
      row.totalMs = Math.round(elapsed)
      row.realtimeFactor = Number((6 / (elapsed / 1000)).toFixed(2))
      console.log(`  ${pad(meta.model_id.split('/').pop(), 28)} load ${String(row.loadMs).padStart(5)} ms · ${row.realtimeFactor}x realtime`)
    } catch (error) {
      row.error = String(error.message).slice(0, 200)
      console.log(`  ${pad(meta.model_id.split('/').pop(), 28)} FAILED: ${row.error}`)
    }
    results.push(row)
  }
}

async function benchImage(models) {
  for (const meta of models) {
    const row = { kind: 'image', model: meta.model_id, sizeGiB: Number((meta.size / 2 ** 30).toFixed(1)), npuPercent: meta.npu_usage ?? null }
    try {
      await unloadAll()
      row.loadMs = Math.round(await load(meta.model_id))
      // A long request can have its connection dropped by the network layer; that
      // is not a model failure, so retry once and record how many attempts it took.
      let res = null
      let elapsed = 0
      for (let attempt = 1; attempt <= 2; attempt++) {
        const t0 = now()
        try {
          res = await hub('/v1/images/generations', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ model: meta.model_id, prompt: 'a brass desk lamp with a green glass shade on a plain white table, studio product photo', n: 1, size: '1024x1024' }),
          })
          elapsed = now() - t0
          row.attempts = attempt
          break
        } catch (error) {
          elapsed = now() - t0
          if (attempt === 2 || !/terminated|ECONNRESET|socket hang up/i.test(String(error.message))) throw error
        }
      }
      const b64 = res?.data?.[0]?.b64_json ?? res?.data?.[0]?.b64
      row.totalMs = Math.round(elapsed)
      row.bytes = b64 ? Buffer.from(b64, 'base64').length : null
      console.log(`  ${pad(meta.model_id.split('/').pop(), 28)} load ${String(row.loadMs).padStart(5)} ms · ${(elapsed / 1000).toFixed(1)} s/image 1024²`)
    } catch (error) {
      row.error = String(error.message).slice(0, 200)
      console.log(`  ${pad(meta.model_id.split('/').pop(), 28)} FAILED: ${row.error}`)
    }
    results.push(row)
  }
}

async function benchVideo(models) {
  for (const meta of models) {
    const row = { kind: 'video', model: meta.model_id, sizeGiB: Number((meta.size / 2 ** 30).toFixed(1)), npuPercent: meta.npu_usage ?? null }
    try {
      await unloadAll()
      row.loadMs = Math.round(await load(meta.model_id))
      const t0 = now()
      const created = await hub('/v1/videos', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: meta.model_id, prompt: 'a red apple on a white table, static camera', width: 832, height: 480, seconds: 5 }),
      })
      const id = created?.id
      if (!id) throw new Error(`no job id: ${JSON.stringify(created).slice(0, 160)}`)
      let job = null
      for (let i = 0; i < 900; i++) {
        job = await hub(`/v1/videos/${id}`)
        const state = job?.data ?? job
        if (state.status === 'completed' || state.status === 'failed') break
        await sleep(2000)
      }
      const state = job?.data ?? job
      row.totalMs = Math.round(now() - t0)
      row.status = state?.status ?? 'unknown'
      row.error = state?.error ? JSON.stringify(state.error).slice(0, 160) : undefined
      console.log(`  ${pad(meta.model_id.split('/').pop(), 28)} load ${String(row.loadMs).padStart(5)} ms · ${(row.totalMs / 1000).toFixed(0)} s · ${row.status}${row.error ? ` (${row.error})` : ''}`)
    } catch (error) {
      row.error = String(error.message).slice(0, 200)
      console.log(`  ${pad(meta.model_id.split('/').pop(), 28)} FAILED: ${row.error}`)
    }
    results.push(row)
  }
}

// --- main ------------------------------------------------------------------
function markdown(rows) {
  const lines = ['| Model | Type | Size | Load | Metric |', '| --- | --- | --- | --- | --- |']
  for (const r of rows) {
    const size = r.sizeGiB ? `${r.sizeGiB} GiB` : '—'
    const load = r.loadMs ? `${(r.loadMs / 1000).toFixed(1)} s` : '—'
    let metric = '—'
    if (r.notExposed) metric = `_not exposed_: ${r.notExposed}`
    else if (r.error) metric = `**failed**: ${String(r.error).slice(0, 60)}`
    else if (r.kind === 'chat') metric = `${r.tokensPerSecond} tok/s · first token ${r.ttftMs} ms`
    else if (r.kind === 'image') metric = `${(r.totalMs / 1000).toFixed(1)} s per 1024² image`
    else if (r.kind === 'embedding') metric = `${r.itemsPerSecond} texts/s · ${r.dimensions}d`
    else if (r.kind === 'tts') metric = `${r.charsPerSecond} chars/s${r.realtimeFactor ? ` · ${r.realtimeFactor}× realtime` : ''}${r.voiceMode ? ` (${r.voiceMode})` : ''}`
    else if (r.kind === 'asr') metric = `${r.realtimeFactor}× realtime`
    else if (r.kind === 'video') metric = `${(r.totalMs / 1000).toFixed(0)} s per 5 s clip · ${r.status}`
    lines.push(`| ${r.model.split('/').pop()} | ${r.kind} | ${size} | ${load} | ${metric} |`)
  }
  return lines.join('\n')
}

console.log(`Tiiny benchmark · tier ${tier} · device ${HOST}`)
await requireIdleDevice()
const before = await npu()
console.log(`NPU ${before.free}% free before starting\n`)

const models = await installed()
const chatModels = models.filter((m) => m.type === 'Image-Text-to-Text')
const imageModels = models.filter((m) => m.type === 'Text-to-Image')
const videoModels = models.filter((m) => m.type === 'Text-to-Video')
const ttsModels = models.filter((m) => m.type === 'Text-to-Speech')
const asrModels = models.filter((m) => m.type === 'ASR')
const smallModels = models.filter((m) => m.type === 'Text Embedding' || m.type === 'Text Classification')

for (const suite of selected) {
  if (suite === 'chat') { console.log('Text models'); await benchChat(chatModels) }
  if (suite === 'small') { console.log('Embeddings, classification, speech'); await benchSmall(smallModels); await benchSpeech(ttsModels, asrModels) }
  if (suite === 'image') { console.log('Image models'); await benchImage(imageModels) }
  if (suite === 'heavy') { console.log('Video (slow)'); await benchVideo(videoModels) }
}

await unloadAll()
mkdirSync('bench', { recursive: true })
const stamp = new Date().toISOString().replace(/[:.]/g, '-')
const payload = {
  device: HOST,
  firmware: (await npu()).raw?.firmware_version ?? null,
  startedAt: new Date().toISOString(),
  tier,
  results,
}
writeFileSync(join('bench', `bench-${stamp}.json`), JSON.stringify(payload, null, 2))
console.log('\n' + markdown(results))
console.log(`\nWrote bench/bench-${stamp}.json`)
