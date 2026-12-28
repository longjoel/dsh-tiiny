// Every tool's declared output schema must match what it returns.
//
//   node test/toolschema.mjs
//
// The bug this pins: tiiny_activity returned { text, ...fields } while declaring
// the default string schema, so the harness rejected its result with "returned
// invalid output: value must be a string" — which reads as a harness fault.
//
// A tool is exercised only when it needs nothing external; the rest are checked
// structurally (an object-returning tool must declare an object schema).
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const ROOT = join(here, '..')
const tools = new Map()
const node = {}
Object.assign(node, {
  tools: { register: (tool) => tools.set(tool.name, tool) },
  effect: () => {}, on: () => () => {},
  workingDirectory: { ensure: async () => '/tmp' },
  webServer: { register: () => () => {} },
  get: () => undefined,
})
node.inject = (names, cb) => cb(node)
const mod = await import(pathToFileURL(join(ROOT, 'index.js')).href)
mod.apply(node, {})

let failures = 0
const check = (label, ok, detail = '') => {
  if (ok) console.log(`ok   ${label}`)
  else { failures += 1; console.error(`FAIL ${label}${detail ? ` — ${detail}` : ''}`) }
}

// 1. Structural: a registration that returns `{ text, … }` must declare an object
//    schema. Read from source so it covers tools a test cannot call.
function findOffenders(source) {
  const blocks = source.split(/registerGuarded\((?:ctx|child)\.tools, config, /).slice(1)
  const offenders = []
  for (const block of blocks) {
    const name = /name: '([a-z_]+)'/.exec(block)?.[1]
    if (!name) continue
    const body = block.slice(0, block.indexOf('\n  }))'))
    // `return { text, ... }` uses shorthand, so match the property with or without a colon.
    const returnsObject = /return \{\s*(?:\n\s*)?text\b/.test(body)
    const declaresObject = /output: \{\s*\n?\s*schema: \{\s*\n?\s*type: 'object'/.test(body) || /output: (textWithFields|statusOutput|jobsOutput)/.test(body)
    if (returnsObject && !declaresObject) offenders.push(name)
  }
  return offenders
}

// The checker itself must be able to fail: a pattern that never matches would
// pass every tool and this file would be decoration.
const synthetic = `registerGuarded(ctx.tools, config, textTool({
    name: 'synthetic_tool',
    description: 'x',
    parameters: params(),
    async execute() {
      return { text: 'x', extra: 1 }
    },
  }))`
check('the checker flags a tool that returns an object without a schema', findOffenders(synthetic).includes('synthetic_tool'), findOffenders(synthetic).join(','))

const offenders = findOffenders(readFileSync(join(ROOT, 'index.js'), 'utf8'))
check('no tool returns an object without an object schema', offenders.length === 0, offenders.join(', '))

// 2. Runtime: the tools that need no device answer their declared type.
const exec = { agent: { id: 'schema-test' }, signal: undefined, deferContext: () => {} }
const { __assetTesting: store } = mod
const workspace = '/tmp/tiiny-schema-workspace'
for (const name of ['tiiny_assets']) {
  const tool = tools.get(name)
  let value = null
  try { value = await tool.execute({ action: 'list' }, exec) } catch (error) { value = { __error: String(error.message) } }
  const declared = tool.output?.schema?.type
  const ok = declared === 'object' ? (value && typeof value === 'object' && typeof value.text === 'string') : typeof value === declared
  check(`${name} answers its declared type (${declared})`, ok, JSON.stringify(value).slice(0, 90))
}

// 3. Every tool declares a schema the harness accepts: one type per property.
const unions = []
const walk = (schema, path) => {
  if (!schema || typeof schema !== 'object') return
  if (Array.isArray(schema.type)) unions.push(`${path} ${JSON.stringify(schema.type)}`)
  for (const [key, value] of Object.entries(schema.properties ?? {})) walk(value, `${path}.${key}`)
  if (schema.items) walk(schema.items, `${path}[]`)
}
for (const [name, tool] of tools) walk(tool.output?.schema, name)
check('no output schema uses a union type', unions.length === 0, unions.slice(0, 3).join(' | '))

// 4. Every tool declares an output at all.
const missing = [...tools].filter(([, tool]) => !tool.output?.schema).map(([name]) => name)
check('every tool declares an output schema', missing.length === 0, missing.join(', '))

if (failures > 0) { console.error(`\n${failures} tool schema check(s) failed`); process.exit(1) }
console.log(`\nAll tool schema checks passed (${tools.size} tools)`)
