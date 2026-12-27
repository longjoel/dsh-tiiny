// CAD smoke test: the Sculta-Pipe tools run on the host, with no device.
//
//   node test/cad.mjs
//
// This asserts the plugin surface (tool registration, script evaluation, export
// paths, per-session persistence, snapshots, and the inspect reports), not the
// modeling kernel itself — Sculta owns that.
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const work = mkdtempSync(join(tmpdir(), 'tiiny-cad-'))
let failures = 0

function assert(label, condition, detail = '') {
  if (condition) console.log(`ok   ${label}`)
  else {
    failures += 1
    console.error(`FAIL ${label}${detail ? ` — ${detail}` : ''}`)
  }
}

// The CAD tool executes the script through `sculta-3d`, an optional peer
// dependency. A machine (or a CI runner) without it must not fail this test —
// that is the plugin's documented degraded mode — so say so and stop cleanly.
try {
  await import('sculta-3d')
} catch {
  console.log('skip CAD checks: sculta-3d is not installed here')
  console.log('     install it with `npm install sculta-3d` to run them')
  process.exit(0)
}

// --- a minimal harness context, as test/routes.mjs builds one ---------------
const tools = new Map()
const registry = { register: (tool) => { tools.set(tool.name, tool) } }
const leaf = {}
Object.assign(leaf, {
  tools: registry,
  effect: (fn) => { try { fn() } catch { /* effects are not under test */ } },
  workingDirectory: { ensure: async () => work },
  webServer: { register: () => () => {} },
})
leaf.get = (name) => (name === 'configEditor' ? { edit: async () => {} } : undefined)
leaf.inject = (n, cb) => cb(leaf)
const root = {
  tools: registry, get: leaf.get, effect: () => {}, on: () => () => {},
  inject: (n, cb) => cb(leaf),
  fiber: { entry: { options: { id: 'tiiny' } } },
}

const mod = await import(new URL('../index.js', import.meta.url).href)
mod.apply(root, {})

const cad = tools.get('tiiny_cad')
const inspect = tools.get('tiiny_cad_inspect')
assert('tiiny_cad registers', cad !== undefined)
assert('tiiny_cad_inspect registers', inspect !== undefined)
if (cad === undefined || inspect === undefined) {
  rmSync(work, { recursive: true, force: true })
  process.exit(1)
}

const exec = { agent: { id: 'cad-test' } }

// --- evaluate, export, and read the files back ------------------------------
const glb = join(work, 'parts/bracket.glb')
const step = join(work, 'parts/bracket.step')
const png = join(work, 'parts/bracket.png')
// tiiny_cad returns { text, files }; these assertions read the text.
const textOf = (result) => (typeof result === 'string' ? result : String(result?.text ?? ''))
const first = await cad.execute({
  code: 'bracket = box(60, 40, 10) | bevel(top_rim, 1.5) | shell(2.5, open_top=true) | cut(cyl(3.2, 40), at=[(-18, -10, 0), (18, -10, 0), (-18, 10, 0), (18, 10, 0)])\nunits("mm")',
  out: [glb, step, png],
  size: 128,
  view: 'iso',
}, exec)
assert('eval reports the part', textOf(first).includes('bracket'))
assert('GLB written', existsSync(glb) && readFileSync(glb).subarray(0, 4).toString() === 'glTF')
assert('STEP written', existsSync(step) && readFileSync(step, 'utf8').includes('ISO-10303-21'))
assert('exports are reported as files', Array.isArray(first?.files) && first.files.length === 3, JSON.stringify(first?.files ?? null))
assert('PNG written', existsSync(png) && readFileSync(png).subarray(1, 4).toString() === 'PNG')
assert('export receipt names the path', textOf(first).includes(glb))

// --- strict mode rejects, and rolls back ------------------------------------
let rejected = false
try {
  await cad.execute({ code: 'bad = box(4, 4, 4) | shell(3)' }, exec)
} catch {
  rejected = true
}
assert('strict rollback surfaces as an error', rejected)

// --- the scene persists between calls --------------------------------------
const second = await cad.execute({ code: 'boss = cyl(2, 6) | move(0, 0, 8)' }, exec)
assert('second call sees the first part', textOf(second).includes('bracket') && textOf(second).includes('boss'))

// --- snapshots --------------------------------------------------------------
const checkpoint = await cad.execute({ action: 'checkpoint', tag: 'before-boss' }, exec)
assert('checkpoint reports the label', textOf(checkpoint).includes('before-boss'))
await cad.execute({ action: 'undo' }, exec)
const afterUndo = await cad.execute({ code: 'probe = box(1, 1, 1)' }, exec)
assert('undo removed the later part', !textOf(afterUndo).includes('boss'))

// --- inspect reports stay compact ------------------------------------------
const features = await inspect.execute({ part: 'bracket' }, exec)
assert('features name the four bores', (features.match(/bore axis=\+z r=3\.200/g) ?? []).length === 4)
assert('features stay textual, not JSON', !features.trimStart().startsWith('{'))
assert('features report wall thickness', textOf(features).includes('wall_med='))
const lint = await inspect.execute({ lint: true }, exec)
assert('lint reports clean geometry', textOf(lint).includes('0 findings'))
const scene = await inspect.execute({}, exec)
assert('scene invariants list the part', textOf(scene).includes('bracket'))
assert('language reference is served', (await inspect.execute({ spec: true }, exec)).includes('Sculta-Pipe'))

// --- tool-level validation --------------------------------------------------
let missingCode = false
try {
  await cad.execute({}, exec)
} catch {
  missingCode = true
}
assert('code is required for action=eval', missingCode)

// --- the shipped example must actually hold together ----------------------
// A watertight part can still be several shells: the fantasy shield once had a
// rivet left at the origin and a spike that only grazed the tip, and WT=ok said
// nothing about it. The assembly lint is the check that catches that.
const examplePath = join(ROOT, 'examples/fantasy-sword-and-shield.sculta')
if (existsSync(examplePath)) {
  const example = readFileSync(examplePath, 'utf8')
  const built = textOf(await cad.execute({ code: example, unit: 'cm' }, exec))
  assert('example builds', /- sword:/.test(built) && /- shield:/.test(built), built.split('\n')[0])
  // The scene persists across calls in one session, so count these two parts
  // rather than the scene total.
  const swordLine = built.split('\n').find((l) => l.startsWith('- sword:')) ?? ''
  const shieldLine = built.split('\n').find((l) => l.startsWith('- shield:')) ?? ''
  assert('sword is watertight', /WT=ok/.test(swordLine) && /NM=0/.test(swordLine), swordLine.slice(0, 120))
  assert('shield is watertight', /WT=ok/.test(shieldLine) && /NM=0/.test(shieldLine), shieldLine.slice(0, 120))
  const lint = await inspect.execute({ lint: true }, exec)
  assert('example lint reports no findings', /0 findings/.test(lint), String(lint).split('\n')[0])
  assert('example has no floating shells', !/FLOATING_SHELL/.test(lint), String(lint).slice(0, 160))
} else {
  assert('example file exists', false, examplePath)
}

rmSync(work, { recursive: true, force: true })
if (failures > 0) {
  console.error(`\n${failures} CAD check(s) failed`)
  process.exit(1)
}
console.log('\nAll CAD checks passed')
