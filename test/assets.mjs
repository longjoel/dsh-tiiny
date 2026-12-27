// The workspace asset store: naming, dedupe, decisions, materialisation.
//
//   node test/assets.mjs
//
// No device: everything here is files and metadata under a temporary workspace.
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const mod = await import(pathToFileURL(join(here, '..', 'index.js')).href)
const store = mod.__assetTesting
let failures = 0
const check = (label, ok, detail = '') => {
  if (ok) console.log(`ok   ${label}`)
  else { failures += 1; console.error(`FAIL ${label}${detail ? ` — ${detail}` : ''}`) }
}
if (!store) { console.error('FAIL __assetTesting is not exported'); process.exit(1) }

const cwd = mkdtempSync(join(tmpdir(), 'tiiny-assets-'))
mkdirSync(join(cwd, 'tiiny-images'), { recursive: true })
writeFileSync(join(cwd, 'tiiny-images/a.png'), Buffer.from('AAA'))
writeFileSync(join(cwd, 'tiiny-images/b.png'), Buffer.from('BBB'))

// --- naming ---------------------------------------------------------------
const stem = store.artifactStem({ prompt: 'A brass desk lamp with a green glass shade!', model: 'Z-Image', params: { size: '1024x1024' } })
check('the stem is a readable slug', /^a-brass-desk-lamp-with-a-green-glass-[0-9a-f]{6}$/.test(stem), stem)
check('the stem is stable for the same inputs', stem === store.artifactStem({ prompt: 'A brass desk lamp with a green glass shade!', model: 'Z-Image', params: { size: '1024x1024' } }))
check('the stem changes with the model', stem !== store.artifactStem({ prompt: 'A brass desk lamp with a green glass shade!', model: 'Qwen-Image', params: { size: '1024x1024' } }))

// --- recording and dedupe -------------------------------------------------
const first = store.recordAsset(cwd, { path: join(cwd, 'tiiny-images/a.png'), kind: 'image', model: 'Z-Image', prompt: 'lamp' })
const second = store.recordAsset(cwd, { path: join(cwd, 'tiiny-images/b.png'), kind: 'image', model: 'Z-Image', prompt: 'chair' })
const again = store.recordAsset(cwd, { path: join(cwd, 'tiiny-images/a.png'), kind: 'image', model: 'Z-Image', prompt: 'lamp' })
check('the id is the content hash', first.id === store.recordAsset(cwd, { path: join(cwd, 'tiiny-images/a.png'), kind: 'image' }).id)
check('different bytes get different ids', first.id !== second.id)
check('identical bytes are recognised', again.duplicate === true)
check('one blob per distinct content', readdirSync(join(cwd, '.tiiny-assets', 'blobs')).length === 2)
check('the record keeps provenance', store.listAssets(cwd).every((r) => r.model === 'Z-Image' && r.kind === 'image'))

// --- decisions ------------------------------------------------------------
const rejected = store.decideAsset(cwd, second.id.slice(0, 8), { status: 'rejected', reason: 'wrong wood tone' })
check('a rejection keeps the reason', rejected.status === 'rejected' && rejected.reason === 'wrong wood tone')
check('the reason survives a re-read', store.findAsset(cwd, second.id.slice(0, 8)).reason === 'wrong wood tone')
check('filters work', store.listAssets(cwd, { status: 'rejected' }).length === 1 && store.listAssets(cwd, { kind: 'image' }).length === 2)
check('a re-record does not resurrect a rejected asset', store.recordAsset(cwd, { path: join(cwd, 'tiiny-images/b.png'), kind: 'image' }).record.status === 'rejected')

// --- materialisation ------------------------------------------------------
const target = store.materialiseAsset(cwd, store.findAsset(cwd, first.id), 'assets/lamp.png')
check('the copy lands where asked', target.endsWith(join('assets', 'lamp.png')))
check('the copy is the same bytes', readFileSync(target).toString() === 'AAA')

rmSync(cwd, { recursive: true, force: true })
if (failures > 0) { console.error(`\n${failures} asset check(s) failed`); process.exit(1) }
console.log('\nAll asset checks passed')
