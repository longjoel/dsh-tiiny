import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

// A finished background image must not become a turn of its own.
// Which inbox method does a finished background image use?
const calls = []
const agent = {
  id: 'a1',
  inject: (m) => calls.push(['inject', m.content[0]?.text]),
  followup: (m) => calls.push(['followup', m.content[0]?.text]),
  send: (m) => calls.push(['send', m.content[0]?.text]),
}
const tools = new Map()
const node = {}
const services = {
  agents: { get: (id) => (id === 'a1' ? agent : undefined) },
  attachments: { saveImage: async ({ data, mediaType, name }) => ({ attachmentId: 'att-1', mediaType, bytes: data.length, width: 2, height: 2, name }) },
  workingDirectory: { ensure: async () => '/tmp/inbox-test' },
}
Object.assign(node, {
  tools: { register: (t) => tools.set(t.name, t) },
  effect: () => {}, on: () => () => {}, webServer: { register: () => () => {} },
  get: (s) => services[s], inject: (n, cb) => cb(node),
})
// Resolve against this file, never a developer's absolute path, so the test
// runs on any machine and in CI.
const here = dirname(fileURLToPath(import.meta.url))   // .../test
const mod = await import(pathToFileURL(join(here, '..', 'index.js')).href)
mod.apply(node, {})
// Call the internal helper through the same path finishImage uses.
const notify = mod.__inboxTesting?.notifyBackgroundImage
if (!notify) { console.error('FAIL: notifyBackgroundImage is not exported for testing'); process.exit(1) }
const exec = { agent, signal: undefined, deferContext: () => calls.push(['deferContext', 'x']) }
const image = { attachmentId: 'att-1', mediaType: 'image/png', bytes: 4, width: 2, height: 2 }
await notify(node, exec, image, 'Tiiny image (m): /p.png')
// A finished background image must NOT become a turn of its own: `followup`
// queues "the sole ordinary message of its own turn" and wakes the driver, so
// twelve renders left twelve turns stuck in the composer. `inject` logs the
// message and lets it enter the next step instead.
const kinds = calls.map((c) => c[0])
const failures = []
if (kinds.includes('followup')) failures.push('it still queues a turn (followup)')
if (!kinds.includes('inject')) failures.push('it was not injected as context')
const message = calls.find((c) => c[0] === 'inject')?.[1]
if (message !== 'Tiiny image (m): /p.png') failures.push(`unexpected message: ${message}`)
console.log(failures.length === 0
  ? 'ok   background image is injected as context, not a turn'
  : `FAIL ${failures.join('; ')}`)
process.exit(failures.length === 0 ? 0 : 1)
