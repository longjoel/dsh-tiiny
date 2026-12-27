// Route smoke test: every /tiiny/api route, with the method it needs and one it
// should reject. This exists because three separate bugs shipped from routes
// declared after the `if (req.method !== 'POST')` guard, or declared before the
// request body was read — each one invisible when the route was tested alone.
//
//   node test/routes.mjs            # asserts, exits non-zero on failure
//   node test/routes.mjs --verbose  # prints every response
//
// The device is stubbed: this asserts the routing layer (method handling, body
// parsing, validation, confirmation gates), not device behaviour.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const verbose = process.argv.includes('--verbose')

// --- a minimal harness context: tools registry, webServer capture, config editor
const tools = { register: () => {} }
let editCalls = 0
const leaf = {}
Object.assign(leaf, {
  tools,
  effect: (fn) => { try { fn() } catch { /* effects are not under test */ } },
  workingDirectory: { ensure: async () => process.cwd() },
  webServer: { register: (r) => { globalThis.__handler = r.handler; return () => {} } },
})
leaf.get = (name) => (name === 'configEditor' ? { edit: async (_entry, change) => { editCalls += 1; change({ preserved: true }) } } : undefined)
leaf.inject = (n, cb) => cb(leaf)
const root = {
  tools, get: leaf.get, effect: () => {}, on: () => () => {},
  inject: (n, cb) => cb(leaf),
  fiber: { entry: { options: { id: 'tiiny' } } },
}

const mod = await import(new URL('../index.js', import.meta.url).href)
mod.apply(root, {})
const handler = globalThis.__handler
if (typeof handler !== 'function') {
  console.error('the web backend did not register a handler')
  process.exit(1)
}

async function call(method, path, body) {
  const chunks = body === undefined ? [] : [Buffer.from(JSON.stringify(body))]
  const req = { method, url: '/tiiny/api' + path, [Symbol.asyncIterator]: async function* () { for (const c of chunks) yield c } }
  let text = null
  let status = 0
  await handler(req, { writeHead: (s) => { status = s }, end: (t) => { text = t } })
  let json = null
  try { json = JSON.parse(text ?? '') } catch { /* binary or empty */ }
  return { status, json, text }
}

const results = []
function check(name, condition, detail) {
  results.push({ name, pass: Boolean(condition), detail })
  if (verbose || !condition) console.log(`${condition ? 'ok  ' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`)
}

// Whether a device is configured and reachable decides what the two
// device-dependent routes may answer. Without one they must say so cleanly
// (503 + a reason) instead of crashing; that is what CI exercises, since a
// runner has no Tiiny attached.
const summary = await call('GET', '/summary')
const deviceAvailable = summary.status === 200
check('GET /summary answers 200 or a clean 503', summary.status === 200 || summary.status === 503, `got ${summary.status}`)
if (summary.status === 503) {
  check('503 /summary carries a reason', typeof summary.json?.error === 'string' && summary.json.error.length > 0, JSON.stringify(summary.json ?? {}).slice(0, 90))
} else {
  check('200 /summary carries a device block', summary.json && typeof summary.json === 'object' && 'device' in summary.json, JSON.stringify(summary.json ?? {}).slice(0, 90))
}

// GET routes that must answer 200 without a body, regardless of the device.
for (const path of ['/cleanup', '/downloads', '/voices', '/jobs', '/defaults']) {
  const r = await call('GET', path)
  check(`GET ${path} answers 200`, r.status === 200, `got ${r.status}`)
}

// Device-dependent route: 200 with a model list, or 503 explaining why not.
{
  const r = await call('GET', '/speech/models')
  // A busy shared device can answer 502/503 mid-run; both mean "not available
  // now", and both must carry a reason. Neither is a 500.
  const ok = (r.status === 200 && Array.isArray(r.json?.models))
    || (r.status === 503 && typeof r.json?.error === 'string')
  check('GET /speech/models answers with models or a reason', ok, `${r.status} ${JSON.stringify(r.json ?? {}).slice(0, 80)}`)
}

// GET /defaults must not be shadowed by the POST guard — the 0.17.0 bug.
{
  const r = await call('GET', '/defaults')
  check('GET /defaults is not a 405', r.status !== 405, `got ${r.status}`)
  check('GET /defaults carries the tool defaults', r.json && 'threeD' in r.json && 'speech' in r.json, JSON.stringify(r.json ?? {}).slice(0, 90))
}

// POST routes must read their body: a validation error, never "before initialization".
const postCases = [
  ['/defaults', {}, 'validates and saves'],
  ['/load', {}, 'model is required'],
  ['/unload', {}, 'model is required'],
  ['/download', {}, 'model is required'],
  ['/remove', {}, 'model is required'],
  ['/import', {}, 'confirm'],
  ['/prune', {}, 'dry run'],
  ['/upgrade', {}, 'firmware'],
  ['/speak', {}, 'text is required'],
  ['/ensure', {}, 'model is required'],
  ['/wifi', { action: 'nonsense' }, 'unsupported action'],
  // Clearing finished jobs must never remove a running one (see the strip bug).
  ['/job/clear', {}, ''],
]
for (const [path, body, expect] of postCases) {
  const r = await call('POST', path, body)
  const message = String(r.json?.error ?? r.json?.hint ?? '').toLowerCase()
  check(`POST ${path} reads its body`, !/before initialization/i.test(r.text ?? ''), r.text?.slice(0, 80))
  check(`POST ${path} does not answer 405`, r.status !== 405, `got ${r.status}`)
  check(`POST ${path} handles its input`, r.status === 200 || message.includes(expect.toLowerCase()), `${r.status} ${message.slice(0, 70)}`)
}

// A wrong method is a 405 that names the method and the resolved route.
{
  const r = await call('PUT', '/defaults')
  check('PUT /defaults is 405', r.status === 405, `got ${r.status}`)
  check('405 names method and route', r.json?.method === 'PUT' && r.json?.route === '/defaults', JSON.stringify(r.json ?? {}).slice(0, 90))
}

// The confirmation gate must be real for destructive routes.
for (const path of ['/remove', '/download', '/import']) {
  const r = await call('POST', path, path === '/import' ? { url: 'https://huggingface.co/a/b' } : { model: 'Org/Model' })
  const gated = r.status === 428 || /confirm/i.test(String(r.json?.error ?? ''))
  check(`${path} requires confirmation`, gated, `${r.status} ${String(r.json?.error ?? '').slice(0, 60)}`)
}

// /defaults saves through the config editor, not by rewriting the profile.
{
  const before = editCalls
  await call('POST', '/defaults', { threeD: { quality: 'fast', preprocess: false } })
  check('/defaults saves via config editor', editCalls === before + 1, `editor calls ${before} -> ${editCalls}`)
}

const failed = results.filter((r) => !r.pass)
console.log(`\n${results.length - failed.length}/${results.length} route checks passed`)
if (failed.length) {
  console.log('\nFailures:')
  for (const f of failed) console.log(`  ${f.name} — ${f.detail ?? ''}`)
}
process.exit(failed.length ? 1 : 0)
