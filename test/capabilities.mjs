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

// Native capabilities are reachable on their own paths — this was wrong in 0.30
// and cost two releases of "unreachable" claims, so it is pinned here.
const svg = surfaceFor({ model_id: 'baidu/Unlimited-SVG', type: 'Image-Text-to-Text', capabilities: ['svg'] }, null)
check('an SVG model maps to vectorize, not chat', svg.surface?.endpoint === '/v1/svg/vectorize', JSON.stringify(svg))

const music = surfaceFor({ model_id: 'm', type: 'Music Generation', capabilities: ['music'] }, null)
check('music maps to the documented generate path', music.surface?.endpoint === '/v1/music/generate/wav', JSON.stringify(music))

const decision = surfaceFor({ model_id: 'd', type: 'Text Classification', capabilities: ['systemone'] }, null)
check('a decision model maps to systemone', decision.surface?.endpoint === '/v1/systemone', JSON.stringify(decision))

const image = surfaceFor({ model_id: 'i', type: 'Text-to-Image', capabilities: [] }, null)
check('text-to-image maps to generations', image.surface?.endpoint === '/v1/images/generations', JSON.stringify(image))

const asr = surfaceFor({ model_id: 'a', type: 'ASR', capabilities: [] }, null)
check('ASR maps to transcriptions', asr.surface?.endpoint === '/v1/audio/transcriptions', JSON.stringify(asr))


if (failures > 0) {
  console.error(`\n${failures} capability check(s) failed`)
  process.exit(1)
}
console.log('\nAll capability checks passed')
