// Video request guards and model preference — no device, no NPU.
//
//   node test/video.mjs
//
// These encode constraints measured on hardware: one declared canvas (5 s), and
// conditioning that kernel-faults on the 768x512 canvas. A request that would
// waste 25 minutes of NPU is refused before it is queued.
import { join } from 'node:path'
import { dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const mod = await import(pathToFileURL(join(here, '..', 'index.js')).href)
const { runTextToVideo, rankVideoModels } = mod.__videoTesting ?? {}
let failures = 0
const check = (label, ok, detail = '') => {
  if (ok) console.log(`ok   ${label}`)
  else { failures += 1; console.error(`FAIL ${label}${detail ? ` — ${detail}` : ''}`) }
}

if (!runTextToVideo) {
  console.error('FAIL __videoTesting is not exported')
  process.exit(1)
}

const refusal = async (opts) => {
  try { await runTextToVideo({}, { prompt: 'x', ...opts }); return null }
  catch (error) { return String(error.message) }
}

const frame = { data: Buffer.from([137, 80, 78, 71]), mediaType: 'image/png', name: 'k.png' }

const tooLong = await refusal({ seconds: 7 })
check('a duration other than 5 s is refused', /Only 5-second clips/.test(tooLong ?? ''), String(tooLong).slice(0, 90))

// Pass the model explicitly so the guard is reached without a device: argument
// checks must not depend on resolving one.
const conditionedSmall = await refusal({ image: frame, width: 768, height: 512, model: 'Lightricks/LTX-2.5-distilled' })
check('768x512 with a start frame is refused', /kernel fault/.test(conditionedSmall ?? ''), String(conditionedSmall).slice(0, 90))

// Preference: LTX ahead of MiniMax, unknown models last.
const ordered = rankVideoModels([
  { model_id: 'lightx2v/MiniMax-H3-Turbo' },
  { model_id: 'some/Unknown-Video' },
  { model_id: 'Lightricks/LTX-2.5-distilled' },
]).map((m) => m.model_id)
check('LTX ranks ahead of MiniMax', ordered[0] === 'Lightricks/LTX-2.5-distilled', ordered.join(' > '))
check('an unknown video model ranks last', ordered[2] === 'some/Unknown-Video', ordered.join(' > '))

if (failures > 0) {
  console.error(`\n${failures} video check(s) failed`)
  process.exit(1)
}
console.log('\nAll video checks passed')
