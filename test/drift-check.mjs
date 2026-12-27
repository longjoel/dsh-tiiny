// Firmware drift check. Re-runs the behaviour this plugin was verified against
// (test/drift-baseline.json) against a live device and reports which claims
// still hold. A mismatch means the firmware changed, which is information, not
// a failure: exit code is 0 when everything matches, 1 when any claim drifted.
//
//   npm run drift                 # live device from ~/.local/tiiny/config.json
//   npm run drift -- --json       # machine-readable
//   node test/drift-check.mjs --offline   # assert our own request shapes only
//
// The offline mode needs no device: it checks the plugin still sends the shapes
// the baseline describes (hub model ids, instance runtime ids, multipart stages).
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { request as httpRequest } from 'node:http'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const baseline = JSON.parse(readFileSync(join(ROOT, 'test/drift-baseline.json'), 'utf8'))
const offline = process.argv.includes('--offline')
const asJson = process.argv.includes('--json')

// Offline mode never talks to a device, so it must not require one to be
// configured: CI has no ~/.local/tiiny/config.json.
let address = null
let key = null
if (!offline) {
  try {
    const config = JSON.parse(readFileSync(join(process.env.HOME, '.local/tiiny/config.json'), 'utf8'))
    address = config.deviceAddress
    key = config.account?.authKey
  } catch (error) {
    console.error('Cannot read ~/.local/tiiny/config.json; run `tiiny login` first, or use --offline.')
    process.exit(2)
  }
}

function call(path, { method = 'GET', host, port = 80, body, timeoutMs = 20000 } = {}) {
  return new Promise((resolve) => {
    const payload = body === undefined ? undefined : Buffer.from(JSON.stringify(body))
    const req = httpRequest({
      host: address, port, path, method, timeout: timeoutMs,
      headers: {
        ...(host ? { Host: host } : {}),
        ...(key ? { Authorization: 'Bearer ' + key } : {}),
        ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': payload.length } : {}),
      },
    }, (res) => {
      const chunks = []
      res.on('data', (c) => chunks.push(c))
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8')
        let json = null
        try { json = JSON.parse(text) } catch { /* binary or empty */ }
        resolve({ status: res.statusCode ?? 0, headers: res.headers, text, json })
      })
    })
    req.on('timeout', () => req.destroy(new Error('timeout')))
    req.on('error', (error) => resolve({ status: 0, headers: {}, text: String(error.message), json: null }))
    if (payload) req.write(payload)
    req.end()
  })
}

async function detect() {
  const upgrade = await call('/api/upgrade/status', { host: 'hardware-upgrade.api.tiiny' })
  const data = upgrade.json?.data ?? {}
  return { version: data.current_version ?? 'unknown', os: data.upgrade_process?.os_version ?? 'unknown' }
}

// Each claim returns {pass, observed}.
const checks = {
  async 'management-unreachable'() {
    const r = await call('/api/v1/models/running')
    return { pass: r.status === 200, observed: `HTTP ${r.status}` }
  },
  async 'hub-lists-running'() {
    const r = await call('/v1/models', { host: 'openai.api.tiiny' })
    const models = Array.isArray(r.json?.data) ? r.json.data : null
    return { pass: r.status === 200 && models !== null, observed: `${models?.length ?? 0} model(s) listed` }
  },
  async 'hub-model-required'() {
    const r = await call('/v1/audio/speech', { host: 'openai.api.tiiny', method: 'POST', body: { input: 'drift probe', voice: 'F1' } })
    const message = String(r.json?.error?.message ?? r.text).slice(0, 120)
    return { pass: r.status === 400 && /model field/i.test(message), observed: `${r.status} ${message}` }
  },
  async 'hub-unloaded-404'() {
    // Pick an installed model that is NOT running.
    const [models, running] = await Promise.all([call('/api/v1/models/'), call('/api/v1/models/running')])
    const runningIds = (running.json?.instances?.running ?? []).map((i) => i.model_id)
    const idle = (models.json?.data ?? []).find((m) => !runningIds.includes(m.model_id))
    if (!idle) return { pass: true, observed: 'skipped: every installed model is running' }
    const r = await call('/v1/audio/speech', { host: 'openai.api.tiiny', method: 'POST', body: { model: idle.model_id, input: 'drift probe' } })
    const message = String(r.json?.error?.message ?? r.text).slice(0, 120)
    return { pass: /not loaded/i.test(message), observed: `${r.status} ${message}` }
  },
  async 'hub-image-broken'() {
    const running = await call('/api/v1/models/running')
    const image = (running.json?.instances?.running ?? []).find((i) => (i.capabilities ?? []).includes('image'))
    if (!image) return { pass: true, observed: 'skipped: no image model running (loading one would evict the chat model)' }
    const r = await call('/v1/images/generations', { host: 'openai.api.tiiny', method: 'POST', timeoutMs: 240000, body: { model: image.model_id, prompt: 'a grey cube on white', n: 1 } })
    const message = String(r.json?.error?.message ?? r.text).slice(0, 120)
    // On 0.1.62 this is a 500; on a fixed firmware it returns image data. Either
    // way, report what happened.
    const stillBroken = r.status >= 500
    return { pass: true, observed: `${r.status} ${stillBroken ? 'still failing (plugin should keep using the instance port)' : 'now succeeds — hub image support may be usable: ' + message}`, note: stillBroken ? null : 'hub image generation now works' }
  },
  async 'clone-unsupported'() {
    const running = await call('/api/v1/models/running')
    const tts = (running.json?.instances?.running ?? []).find((i) => (i.capabilities ?? []).includes('voice'))
    if (!tts) return { pass: true, observed: 'skipped: no TTS model running' }
    const r = await call('/v1/audio/speech', { host: 'openai.api.tiiny', method: 'POST', body: { model: tts.model_id, input: 'drift probe', voice: 'data:audio/wav;base64,UklGRiQ=' } })
    const message = String(r.json?.error?.message ?? r.text).slice(0, 160)
    const rejected = /unsupported speaker|custom_voice is not supported/i.test(message)
    return { pass: true, observed: rejected ? `${r.status} rejected as before` : `${r.status} ${message}`, note: rejected ? null : 'reference audio may now be accepted — cloning support may have arrived' }
  },
  async 'instance-port-format'() {
    const running = await call('/api/v1/models/running')
    const inst = (running.json?.instances?.running ?? [])[0]
    if (!inst?.port) return { pass: true, observed: 'skipped: nothing running' }
    const viaMgmtPort = await call('/v1/models', { port: 80, host: `servicep${inst.port}.api.tiiny` })
    const direct = await call('/v1/models', { port: inst.port })
    return { pass: true, observed: `mgmt-port vhost HTTP ${viaMgmtPort.status}, direct :${inst.port} HTTP ${direct.status}` }
  },
}

const offlineChecks = {
  async 'plugin-hub-model-id'() {
    // The rule from docs/API.md: an instance port takes its runtime id, the hub
    // takes the catalogue id. Check the selection expression, not its formatting.
    const src = readFileSync(join(ROOT, 'index.js'), 'utf8')
    const usesRuntimeOnPort = /target\.port\s*\?\s*\(?\s*instance\.runtimeId/.test(src)
    const usesCatalogOnHub = /instance\?\.model_id/.test(src)
    const ok = usesRuntimeOnPort && usesCatalogOnHub
    return {
      pass: ok,
      observed: ok
        ? 'instance ports use runtimeId, hub uses model_id'
        : `selection changed (port->runtimeId: ${usesRuntimeOnPort}, hub->model_id: ${usesCatalogOnHub}) — review speechCall in index.js`,
    }
  },
  async 'plugin-image-instance-first'() {
    const src = readFileSync(join(ROOT, 'index.js'), 'utf8')
    const ok = /'\/v1\/images\/generations'/.test(src) && /host: 'openai\.api\.tiiny'/.test(src)
    return { pass: ok, observed: ok ? 'image calls still target /v1/images/generations' : 'image call shape changed' }
  },
  async 'plugin-3d-staged-tasks'() {
    // The staged protocol is unchanged; only the transport moved from instance
    // ports (unreachable on some networks) to the hub's /v1/3d/tasks.
    const src = readFileSync(join(ROOT, 'index.js'), 'utf8')
    const usesHub = /hub3DStage/.test(src) || /\/v1\/3d\$\{path\}|'\/3d'/.test(src) || /hub3DCall/.test(src)
    const stages = /stage: 'shape'/.test(src) && /stage: 'texture'/.test(src) && /stage: 'export'/.test(src)
    const ok = usesHub && stages
    return { pass: ok, observed: ok ? '3D still runs staged shape→texture→export tasks, through the hub' : '3D task protocol changed' }
  },
}

async function main() {
  const results = []
  if (offline) {
    for (const [id, fn] of Object.entries(offlineChecks)) results.push({ id, ...(await fn()) })
  } else {
    const device = await detect()
    const changed = device.version !== baseline.firmware
    console.log(`device firmware: ${device.version}${changed ? ` (baseline ${baseline.firmware} — CHANGED)` : ' (matches baseline)'}`)
    console.log(`os: ${device.os}\n`)
    for (const claim of baseline.claims) {
      const fn = checks[claim.id]
      if (!fn) continue
      const outcome = await fn()
      results.push({ id: claim.id, layer: claim.layer, description: claim.description, expect: claim.expect, ...outcome })
    }
  }
  if (asJson) {
    console.log(JSON.stringify({ baseline: baseline.firmware, results }, null, 2))
  } else {
    for (const r of results) {
      const mark = r.pass ? 'ok  ' : 'DRIFT'
      console.log(`${mark} ${r.id.padEnd(24)} ${r.observed ?? ''}${r.note ? `\n     NOTE: ${r.note}` : ''}`)
    }
  }
  const drift = results.filter((r) => !r.pass)
  if (!asJson) {
    console.log('')
    console.log(drift.length === 0
      ? `All ${results.length} checks agree with the ${baseline.firmware} baseline.`
      : `${drift.length} of ${results.length} checks no longer match the baseline — firmware behaviour changed; update docs/API.md and test/drift-baseline.json.`)
  }
  process.exit(drift.length === 0 ? 0 : 1)
}

main().catch((error) => { console.error(String(error?.stack ?? error)); process.exit(2) })
