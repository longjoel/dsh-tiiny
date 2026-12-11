// Renders the client bundle's components with real React so a UI change can be
// reviewed and screenshotted without the live harness. Not shipped: `files` in
// package.json excludes test/.
//
//   node test/render-client.mjs <ComponentName> [--data <json>] [--html <path>] [--shot <png>]
//
// Data: a JSON file/string, or "live" to call the host audit against the device.
import { createRequire } from 'node:module'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(join(ROOT, 'node_modules/'))
let React, renderToStaticMarkup
try {
  React = require('react')
  ;({ renderToStaticMarkup } = require('react-dom/server'))
} catch {
  console.error('Needs react + react-dom. Install them as a dev dependency:')
  console.error('  npm install --no-save react@18.3.1 react-dom@18.3.1')
  process.exit(2)
}

const args = process.argv.slice(2)
const name = args.find((a) => !a.startsWith('--')) ?? 'ModelGrid'
const flag = (key) => { const i = args.indexOf('--' + key); return i >= 0 ? args[i + 1] : null }

// The bundle registers through window.__ModuleLoader__ and takes React from us.
globalThis.window = { __ModuleLoader__: { load: ({ factory }) => { globalThis.__factory = factory } } }
await import(new URL('../lib/client.js', import.meta.url).href)
const client = globalThis.__factory((id) => (id === 'react' ? React : {}))
client.apply({
  effect: () => {}, on: () => () => {},
  inject: (n, cb) => cb({ effect: () => {}, slots: { inject: () => {}, register: () => () => {} }, documentPreviews: { register: () => () => {} } }),
  tools: { register: () => {} },
  documentPreviews: { register: () => () => {} },
  slots: { inject: () => {}, register: () => () => {} },
})

let payload = null
let downloads = null
const dataArg = flag('data')
if (dataArg === 'live') {
  const host = await import(new URL('../index.js', import.meta.url).href)
  payload = await host.__testing.cleanupAudit({})
  globalThis.__defaults = {
    imageDefaults: {},
    threeD: { quality: 'balance', preprocess: true },
    speech: { format: 'wav', speed: null },
    imageModels: await host.__testing.imageModelSummary({}),
  }
  downloads = { ok: true, tasks: [], firmware: { cli: { installed: true }, device: { current: '0.1.62', available: '0.1.62', updateAvailable: false, phase: 'SUCCESS' } } }
} else if (dataArg && existsSync(dataArg)) {
  payload = JSON.parse(readFileSync(dataArg, 'utf8'))
}

// Components fetch their own data in an effect. Supply the fetch the effect makes
// so the first render already carries data, and pass it in where the component
// accepts it as a prop.
globalThis.setInterval = () => 0
globalThis.fetch = async (url) => {
  const u = String(url)
  const body = u.includes('/cleanup') ? payload ?? {}
    : u.includes('/defaults') ? globalThis.__defaults ?? {}
    : { ok: true, tasks: [], firmware: { cli: { installed: false }, device: null } }
  return { ok: true, status: 200, text: async () => JSON.stringify(body) }
}

const Component = client.__testing[name]
if (typeof Component !== 'function') {
  console.error(`Unknown component "${name}". Available: ${Object.keys(client.__testing).filter((k) => typeof client.__testing[k] === 'function').join(', ')}`)
  process.exit(1)
}
const preset = payload ? { audit: payload, downloads } : null
const html = renderToStaticMarkup(React.createElement(Component, { data: preset, models: [], busy: null, onLoad: () => {}, onUnload: () => {}, onUnloadAll: () => {} }))

const src = readFileSync(join(ROOT, 'lib/client.js'), 'utf8')
const a = src.indexOf('var css = [') + 'var css = ['.length
const b = src.indexOf("].join('')", a)
const css = eval('[' + src.slice(a, b) + ']').join('')
// Theme tokens the harness cannot read from the live shell: use the dark palette
// the screenshots in docs/ were taken against.
const tokens = '--dsw-alias-bg-layer-1:#232323;--dsw-alias-bg-layer-2:#2c2c2e;--dsw-alias-border-l2:#3a3a3c;--dsw-alias-label-primary:#e8eaed;--dsw-alias-label-secondary:#c0c0c3;--dsw-alias-label-tertiary:#9a9a9e;--dsw-alias-state-success-primary:#4ade80;--dsw-alias-state-warn-primary:#fbbf24;--dsw-alias-state-error-primary:#f87171;--dsw-alias-state-business-primary:#60a5fa'
const page = `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;background:#141414;color:#e8eaed;font-family:system-ui,sans-serif;padding:18px;width:900px;${tokens}}</style><style>${css}</style></head><body>${html}</body></html>`

const outHtml = resolve(flag('html') ?? join(ROOT, 'test', `${name}.html`))
writeFileSync(outHtml, page)
console.log(`rendered ${name} -> ${outHtml} (${html.length} bytes)`)

const shot = flag('shot')
if (shot) {
  const shell = process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-linux64/chrome-headless-shell'
  if (!existsSync(shell)) { console.error('headless chrome not found; skipped --shot'); process.exit(0) }
  execFileSync(shell, ['--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--window-size=940,1200', '--screenshot=' + resolve(shot), 'file://' + outHtml], { stdio: 'ignore', timeout: 60000 })
  console.log(`screenshot -> ${shot}`)
}
