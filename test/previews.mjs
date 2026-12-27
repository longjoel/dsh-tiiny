// Every document preview the client registers must have a pane body, or the
// sidebar tab opens empty. Catches a preview declared but never wired.
globalThis.window = { __ModuleLoader__: { load: ({ factory }) => { globalThis.__factory = factory } } }
const react = { createElement: () => null, useState: () => [null, () => {}], useEffect: () => {}, useRef: () => ({ current: null }), useCallback: (fn) => fn, useMemo: (fn) => fn(), Fragment: 'fragment' }
await import(new URL('../lib/client.js', import.meta.url).href)
const client = globalThis.__factory((id) => (id === 'react' ? react : {}))
const registrations = []
const slots = []
const inner = {
  effect: (fn) => { try { return fn() } catch { return () => {} } },
  slots: {
    inject: (name, cb) => { cb(); return () => {} },
    register: (def) => { slots.push(`${def.name}:${def.key ?? def.id ?? '?'}`); return () => {} },
    provideRoot: () => {}, registerFactory: () => {},
  },
  documentPreviews: { register: (def) => { registrations.push(def); return () => {} } },
  remote: { workspaceFiles: { readBytes: async () => new Uint8Array() } },
}
const ctx = {
  ...inner,
  inject: (names, cb) => cb(inner),
  get: () => undefined,
  tools: { register: () => {} },
}
client.apply(ctx, {})
console.log('document previews registered:')
for (const r of registrations) console.log(`  ${String(r.id).padEnd(26)} ${(r.extensions ?? []).join(', ')}`)
const wired = slots.filter((s) => s.startsWith('sidebar.right.tab.document')).map((s) => s.split(':')[1])
console.log('pane bodies:', wired.join(', '))
const missing = registrations.filter((r) => !wired.includes(r.id))
if (missing.length > 0) {
  console.error('MISSING pane body for: ' + missing.map((m) => m.id).join(', '))
  process.exit(1)
}
console.log(`\nAll ${registrations.length} document previews are registered and wired`)
