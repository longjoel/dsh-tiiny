// The "Waiting on Tiiny" strip must collapse, and must not linger.
//
//   node test/livestrip.mjs
//
// Rendered with the real component and React, no browser: the bug this pins is
// that several finished jobs forced the list open, so "Hide" did nothing.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

// React is what the harness supplies at runtime, not a dependency of this
// package. Skip cleanly when it is absent rather than failing a build that has no
// reason to install it; CI installs it so the check actually runs there.
const require = createRequire(import.meta.url)
let React = null
let renderToStaticMarkup = null
try {
  React = require('react')
  ;({ renderToStaticMarkup } = require('react-dom/server'))
} catch {
  console.log('skip strip checks: react and react-dom are not installed here')
  console.log('     npm install --no-save react@18.3.1 react-dom@18.3.1')
  process.exit(0)
}

const here = dirname(fileURLToPath(import.meta.url))
globalThis.window = { __ModuleLoader__: { load: ({ factory }) => { globalThis.__factory = factory } } }
await import(new URL('../lib/client.js', import.meta.url).href)
const client = globalThis.__factory((id) => (id === 'react' ? React : {}))
const Strip = client.__testing?.TiinyLiveStrip
let failures = 0
const check = (label, ok, detail = '') => {
  if (ok) console.log(`ok   ${label}`)
  else { failures += 1; console.error(`FAIL ${label}${detail ? ` — ${detail}` : ''}`) }
}
if (!Strip) { console.error('FAIL TiinyLiveStrip is not exported'); process.exit(1) }

const now = Date.now()
const finished = (id, ageMs) => ({ id, kind: 'video', label: `Video: ${id}`, status: 'completed', percent: 100, result: `Video saved: /tmp/${id}.mp4 (100 bytes)`, startedAt: now - ageMs - 1000, finishedAt: now - ageMs })
const running = { id: 'run', kind: 'image', label: 'Image: running', status: 'running', percent: 40, progress: 'generating', startedAt: now - 5000, finishedAt: null }
const render = (jobs, open, extra = {}) => renderToStaticMarkup(React.createElement(Strip, { jobs, open, onToggle: () => {}, onClear: () => {}, onKill: () => {}, ...extra }))

// Three finished jobs, collapsed: the header and a Details button, no list.
const collapsed = render([finished('a', 1000), finished('b', 2000), finished('c', 3000)], false)
check('three finished jobs do not force the list open', !collapsed.includes('tiiny-live-list'), collapsed.slice(0, 120))
check('the header still offers Details', /Details \(3\)/.test(collapsed))
check('the header offers Clear', /Clear/.test(collapsed))

// Opened on request, the list appears.
const opened = render([finished('a', 1000), finished('b', 2000)], true)
check('opening shows the list', opened.includes('tiiny-live-list'))
check('the toggle then says Hide', /Hide/.test(opened))

// A running job keeps the strip, without a list until asked.
const live = render([running], false)
check('a running job shows the waiting header', /Waiting on Tiiny/.test(live))
check('a running job does not auto-expand', !live.includes('tiiny-live-list'))
// Stop lives in the row, so opening Details is what reveals it.
check('a collapsed running job has no Stop button', !/Stop/.test(live))
check('opening Details reveals Stop', /Stop/.test(render([running], true)))

// Jobs finished long ago are gone: the strip renders nothing at all.
const stale = render([finished('old', 10 * 60 * 1000)], false)
check('stale finished jobs render nothing', stale === '', stale.slice(0, 80))

// Nothing at all.
check('no jobs renders nothing', render([], false) === '')

if (failures > 0) { console.error(`\n${failures} strip check(s) failed`); process.exit(1) }
console.log('\nAll strip checks passed')
