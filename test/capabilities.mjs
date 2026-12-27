// Capability → hub surface mapping, with no device attached.
//
//   node test/capabilities.mjs
//
// A model can be installed and running and still have no reachable endpoint. This
// pins the mapping so an adapter-less capability is never silently promoted to a
// callable one.
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const mod = await import(pathToFileURL(join(here, '..', 'index.js')).href)
const surfaceFor = mod.__capabilityTesting?.surfaceFor
let failures = 0
const check = (label, ok, detail = '') => {
  if (ok) console.log(`ok   ${label}`)
  else { failures += 1; console.error(`FAIL ${label}${detail ? ` — ${detail}` : ''}`) }
}
if (!surfaceFor) {
  console.error('FAIL surfaceFor is not exported')
  process.exit(1)
}

const chat = surfaceFor({ model_id: 'x', type: 'Image-Text-to-Text', capabilities: ['main'] }, { supports_chat: true })
check('a chat model maps to chat completions', chat.surface?.endpoint === '/v1/chat/completions', JSON.stringify(chat))

const svg = surfaceFor({ model_id: 'baidu/Unlimited-SVG', type: 'Image-Text-to-Text', capabilities: ['svg'] }, null)
check('an SVG model is not chat', svg.surface === null, JSON.stringify(svg))
check('the SVG reason says what it is', /vector/i.test(svg.reason ?? ''), svg.reason)

const music = surfaceFor({ model_id: 'm', type: 'Music Generation', capabilities: ['music'] }, null)
check('music has no adapter', music.surface === null && /music/i.test(music.reason ?? ''), JSON.stringify(music))

const image = surfaceFor({ model_id: 'i', type: 'Text-to-Image', capabilities: [] }, null)
check('text-to-image maps to generations', image.surface?.endpoint === '/v1/images/generations', JSON.stringify(image))

const asr = surfaceFor({ model_id: 'a', type: 'ASR', capabilities: [] }, null)
check('ASR maps to transcriptions', asr.surface?.endpoint === '/v1/audio/transcriptions', JSON.stringify(asr))

const classify = surfaceFor({ model_id: 'd', type: 'Text Classification', capabilities: ['systemone'] }, null)
check('a vendor-only capability has no adapter', classify.surface === null, JSON.stringify(classify))

if (failures > 0) {
  console.error(`\n${failures} capability check(s) failed`)
  process.exit(1)
}
console.log('\nAll capability checks passed')
