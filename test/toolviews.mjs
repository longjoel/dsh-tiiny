// Tool result cards must never print the model-facing envelope.
//
//   node test/toolviews.mjs
//
// The bug: a background image job rendered "<job>…</job><status>running</status>"
// as raw text in the card. These render the real components and assert the tags
// are gone and a progress state is shown instead.
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
let React = null
let renderToStaticMarkup = null
try {
  React = require('react')
  ;({ renderToStaticMarkup } = require('react-dom/server'))
} catch {
  console.log('skip tool view checks: react and react-dom are not installed here')
  console.log('     npm install --no-save react@18.3.1 react-dom@18.3.1')
  process.exit(0)
}

globalThis.window = { __ModuleLoader__: { load: ({ factory }) => { globalThis.__factory = factory } } }
await import(new URL('../lib/client.js', import.meta.url).href)
const client = globalThis.__factory((id) => (id === 'react' ? React : {}))
const { TiinyImageToolView, TiinyArtifactToolView, envelopeParts } = client.__testing ?? {}

let failures = 0
const check = (label, ok, detail = '') => {
  if (ok) console.log(`ok   ${label}`)
  else { failures += 1; console.error(`FAIL ${label}${detail ? ` — ${detail}` : ''}`) }
}
if (!TiinyImageToolView || !TiinyArtifactToolView) {
  console.error('FAIL tool views are not exported')
  process.exit(1)
}

const ENVELOPE_TAGS = /<(job|status|content|path|type|model|note|jobid)\b/i
// The exact text a backgrounded image tool returns.
const jobEnvelope = '<job>tiiny-a649cfec94a494f</job>\n<status>running</status>\n<content>The image is being generated in the background. The conversation is live: watch the Jobs list, and the finished image is posted here automatically.</content>'

const renderJob = renderToStaticMarkup(React.createElement(TiinyImageToolView, {
  phase: 'result',
  toolName: 'tiiny_image_generate',
  block: { content: [{ type: 'text', text: jobEnvelope }], meta: {} },
  loadImage: () => Promise.resolve(''),
}))
check('the image card hides the envelope tags', !ENVELOPE_TAGS.test(renderJob), renderJob.slice(0, 140))
check('the image card shows a progress state', /Tiiny Pocket/.test(renderJob) && /tiiny-spin/.test(renderJob))
check('the image card keeps the job id readable', /job tiiny-a649/.test(renderJob))
check('the image card shows the content prose', /generated in the background/.test(renderJob))

const videoEnvelope = '<job>video_123</job>\n<status>running</status>\n<content>Video job started; the completion notice carries the saved path.</content>'
const renderVideo = renderToStaticMarkup(React.createElement(TiinyArtifactToolView, {
  phase: 'result',
  toolName: 'tiiny_text_to_video',
  block: { content: [{ type: 'text', text: videoEnvelope }], meta: {} },
}))
check('the video card hides the envelope tags', !ENVELOPE_TAGS.test(renderVideo), renderVideo.slice(0, 140))
check('the video card shows a progress state', /rendering/.test(renderVideo) && /tiiny-spin/.test(renderVideo))

const done = renderToStaticMarkup(React.createElement(TiinyArtifactToolView, {
  phase: 'result',
  toolName: 'tiiny_music',
  block: { content: [{ type: 'text', text: '<path>/work/song.wav</path>\n<type>audio</type>\n<note>A full song takes minutes.</note>' }], meta: {} },
}))
check('a finished card shows the path', /\/work\/song\.wav/.test(done))
check('a finished card hides the tags', !ENVELOPE_TAGS.test(done), done.slice(0, 140))
check('a finished card keeps notes', /takes minutes/.test(done))

// Running state during the call itself.
const pending = renderToStaticMarkup(React.createElement(TiinyImageToolView, {
  phase: 'call',
  toolName: 'tiiny_image_generate',
  block: { call: { args: { prompt: 'a brass lamp' } } },
}))
check('the in-flight call shows a spinner and the prompt', /tiiny-spin/.test(pending) && /brass lamp/.test(pending))

// A plain text result keeps its prose.
const plain = envelopeParts(['Something went sideways but it is not a tag.'])
check('plain prose survives parsing', plain.extra[0] === 'Something went sideways but it is not a tag.')

if (failures > 0) { console.error(`\n${failures} tool view check(s) failed`); process.exit(1) }
console.log('\nAll tool view checks passed')
