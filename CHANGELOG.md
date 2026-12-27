# Changelog

All notable changes to this project are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.36.3] - 2026-12-27

### Fixed

- **Tool cards printed the model-facing envelope raw.** A background image job
  rendered `<job>tiiny-…</job>`, `<status>running</status>` and `<content>…</content>`
  as text in the card. The envelope parser now understands those tags, strips every
  known tag from anything it does not consume, and a running job renders as a
  progress card: spinner, prompt, the job id, and the sentence explaining what
  happens next.
- **`tiiny_text_to_video`, `tiiny_text_to_3d` and `tiiny_music` had no card of their
  own**, so their envelopes leaked the same way. They share a new artifact view:
  spinner while rendering, clean path and notes when finished.

### Added

- `npm run toolviews` renders the real components against the exact envelope a
  backgrounded image tool returns, and asserts no tag reaches the page, a progress
  state appears, and prose and notes survive. In CI.

## [0.36.2] - 2026-12-27

### Fixed

- **"Waiting on Tiiny" could not be collapsed.** The list rendered whenever more
  than one job existed (`open || visible.length > 1`), so `Hide` did nothing and
  three finished jobs filled the composer area permanently. The list now renders
  only when asked; the header always carries `Details (n)` and `Clear`.
- **Finished jobs never left the host's job map.** The sweep only removed a job
  whose file had been delivered or was gone, and `markTiinyDelivered` was never
  called — so every job with a saved file (video, music, 3D) stayed for the life of
  the session. A finished job is now also dropped unconditionally after five
  minutes.

### Added

- `npm run strip` renders the strip with the real component and asserts the
  behaviour that broke: three finished jobs do not force the list open, `Details`
  opens it, a running job shows without expanding, stale jobs render nothing.
  Wired into CI, so the collapse cannot regress silently.

## [0.36.1] - 2026-12-27

### Fixed

- **The "Waiting on Tiiny" strip never shrank.** Finished jobs stayed in it for the
  life of the session with no way to remove them. A finished job is now shown for
  two minutes and then drops out, the strip disappears entirely when nothing is
  running or recently finished, and a **Clear** button removes finished jobs
  immediately. `POST /tiiny/api/job/clear` does the same on the host and never
  touches a running job.
- **Six images made the conversation unreadable.** Turn-tail images rendered at up
  to 420 px tall, stacked one per tool result: six renders is ~2,500 px of image
  above the text. They are now 200×140 thumbnails in a wrapping row, with click to
  enlarge, so a turn with ten images still has its text on screen.

## [0.36.0] - 2026-12-26

### Added

- **A `creative` agent preset — Tiiny Creative.** A conversation mode for making
  things: it asks about taste (mood, palette, framing, voice, pacing) with concrete
  options before spending on them, prefers the device's own tools over any other
  media plugin or online service, and produces the smallest artifact that answers
  the question before scaling up. Declared in the plugin's bundle patch, so
  installing the plugin puts it in the roster.

### Fixed

- **`tiiny_transcribe` declared union types in its output schema**
  (`['string','null']`, `['number','null']`), which the harness rejects: one type
  per property only. The whole `tiiny` entry then failed to activate — applying the
  bundle reported *"1 entry did not activate"*. Nullable fields are now simply
  absent, and the check that walks every output schema for unions runs in CI.

## [0.35.0] - 2026-12-26

### Added

- **A per-workspace asset store.** Every produced file is recorded under
  `.tiiny-assets/`: the bytes content-addressed in `blobs/<sha256>.<ext>`, and the
  provenance in `<sha256>.json` — kind, model, prompt, parameters, every path that
  used it, and the review decision. Identical bytes are stored once.
- **Semantic, stable file names.** `tiiny-image-2026-12-26T21-04-11-330Z.png`
  becomes `brass-desk-lamp-green-shade-3f9a2c.png`: a prompt slug plus a short hash
  of the model and parameters, so re-running the same prompt overwrites its own
  file rather than adding another timestamp.
- **`tiiny_assets`** — list, show, approve, reject, import, prune. A rejection
  **requires a reason** and keeps it beside the asset, which is the part that tells
  the next generation what to change; `prune` only ever removes rejected assets,
  and an asset must be approved before it can be imported.
- `npm run assets` — 14 device-free checks over naming, dedupe, decisions and
  materialisation, in CI.

### Measured, before building it

The five workspaces on this machine hold **1,775 media files**, 1,066 of them in
one project, nearly all named with a timestamp. That is the problem this addresses.

## [0.34.0] - 2026-12-26

### Added

- **Three new document previews**, so every kind of output a tool produces can be
  opened in the right-hand pane:
  - **audio** (`wav`, `mp3`, `flac`, `ogg`, `oga`, `m4a`) — a song from `tiiny_music`
    or speech from `tiiny_speech` plays with duration and size instead of being a
    path in a tool result. The README had claimed this since 0.13; it is true now.
  - **image** (`svg`, `png`, `jpg`, `jpeg`, `webp`, `gif`, `avif`) — renders,
    vectorizations and CAD views.
  - **text** (`json`, `txt`, `log`) — embedding vectors and transcripts.
- `tiiny_cad` now returns the files it exported (`files[]`) and points its preview
  at the most viewable one, so a CAD `.glb` opens in the same 3D viewer as a
  generated mesh. `tiiny_vectorize`, `tiiny_embed` and `tiiny_transcribe` gained
  preview hooks.

### Fixed

- **`npm run previews`** fails if a preview is registered without a pane body —
  the failure mode where the sidebar tab opens empty. Wired into CI.

## [0.33.0] - 2026-12-26

### Added

- **[docs/TOOLS.md](docs/TOOLS.md) — a per-tool reference generated from the
  registered tools**: every description, parameter, type, deadline and return
  field an agent actually sees. `npm run docs` regenerates it and
  `npm run docs:check` fails CI if the page is stale, so the documentation cannot
  drift from the code.
- A **"Defaults when you leave an argument out"** table in the README: what each
  tool does when a parameter is omitted, read from the code rather than intended.
- `tiiny_embed` gained `dimensions` (the official API exposes it; Qwen3-Embedding
  defaults to 1024).

### Fixed

- **Nine tools had no declared deadline**, including the media tools that encode
  video and the Wi-Fi tool that can hang on a dropped network. Each now declares
  one: media render 5 min, keyframes/animate/trace 15 min, assemble 30 min, CAD
  10 min, Wi-Fi and unload 5 min.
- **Five descriptions undersold their cost or risk.** `tiiny_load` now says how
  long loading takes and that it may evict; `tiiny_unload` says it frees NPU and
  releases the lease; `tiiny_wifi` warns that turning Wi-Fi off drops every
  connection including this one; `tiiny_models` and `media_svg_render` say what
  they are for.
- **Dead code removed.** The instance-port 3D transport (`hunyuanInstance`,
  `hunyuanStage`, `hunyuanCall`, `pollDeviceTask`, ~93 lines) became unreachable
  when 3D moved to the hub and was only referencing itself. The drift check that
  asserted it was updated to assert the staged protocol through the hub instead.

## [0.32.0] - 2026-12-26

### Added

- **`tiiny_vectorize`** — image → editable SVG (`POST /v1/svg/vectorize`). The
  layers come back named (`background`, `circle`, `path`), so the result is
  editable rather than a traced smear. Waits out the 409 while one conversion runs.
- **`tiiny_classify`** — Jev decision models (`POST /v1/systemone`): one state plus
  named questions, answered with probabilities. A routing question came back
  `billing 98%` and "is the customer angry" `82%` in about a second.

### Fixed

- **`tiiny_music` works.** It was never "unreachable": the endpoint is
  `/v1/music/generate/{wav,mp3}`, not `/v1/music`. Verified: 8.4 MB of audio in
  **75 s** with a session id for later MP3 retrieval.
- **The HTTP client reused keep-alive sockets for long jobs**, which the device
  closes, surfacing as `ETIMEDOUT` minutes into a generation. Requests longer than
  two minutes now send `Connection: close`, and a dropped music request is retried
  once.
- **The capability map was wrong** in 0.30: it claimed `svg`, `music` and
  classification had no endpoint. They do — on native paths, documented at
  dev.tiiny.ai. The map and `tiiny_capabilities` now name them.

### Why this took three attempts

The official reference ships its whole content as markdown in
`https://dev.tiiny.ai/docs-data.js`. Two releases of guessing were spent on
`/v1/music`, `/v1/music/generations` and `/v1/svg` — all plausible, all wrong.
A 404 from a guessed path is not evidence a capability is missing.

## [0.31.0] - 2026-12-26

### Added

- **`tiiny_transcribe`** — speech to text on the device (Qwen3-ASR and similar).
  Verified with a TTS→ASR round trip: a sentence spoken by `supertonic-3` came back
  word for word. About 16× realtime.
- **`tiiny_embed`** — text to vectors, with a file of the raw vectors and an
  optional cosine similarity matrix. Verified semantically: "a red apple" vs "a
  green apple" scores 0.87, against "a diesel engine" 0.46.

### Fixed

- **`tiiny_image_to_3d` used the instance-port transport**, which refuses
  connections on this network, so image→3D failed outright while text→3D worked.
  It now uses the hub, like text→3D.
- **The 3D pipeline assumed one model's dialect.** Stage params *and* input
  reference names differ per model — `hunyuan3d` texture wants the image and a
  `mesh` ref, `trellis2` texture rejects the image and needs `shape_artifact` —
  and each rejection states only one thing at a time. The pipeline now adapts:
  it parses the device's `allowed=[…]` lists, tries reference names in order,
  treats `Missing stage input` as a hint to try the next, and drops the image
  upload for stages that refuse it. `TIINY_DEBUG_3D=1` logs every submission.

### Measured

- **Wan2.2 video works, and beats LTX where it matters.** Its only canvas is
  1280×704 (the device rejects anything else with "unsupported frame bucket"), and
  a 5 s clip takes **291 s** at **32% NPU** — against LTX's 480 s at 1344×768 and
  46%. For offline use that difference decides whether the chat model can stay
  loaded: 48% + 32% fits, 48% + 46% does not. Video model choice is now fit-aware,
  like image model choice.
- **Both image-to-3D models now work.** Same 512² input: `TRELLIS.2-4B` → textured
  GLB in **105 s** (8 MB, 68,778 vertices); `Hunyuan3d-2.1` → **543 s** (11.2 MB).
  TRELLIS is five times faster and was unreachable before this release.

## [0.30.0] - 2026-12-26

### Added

- **`tiiny_capabilities`** — for every installed model: its capability, the hub
  endpoint that serves it, the fields that endpoint needs, or why it has none. Ask
  before building a call around a model whose type is ambiguous.
- **[docs/API.md](docs/API.md) gains a capability map**: the verified endpoint for
  each capability, its call shape, and which capabilities this firmware's hub
  cannot route at all.
- `npm run capabilities` — device-free checks over the mapping, in CI.

### What the mapping found

- **A model can be installed and running and still have no reachable endpoint.**
  The hub only adapts a subset of the capabilities a model can claim. Verified:
  `baidu/Unlimited-SVG` runs, `/v1/svg` exists, and every request answers "No
  model serving svg is loaded". Music and `d3-lite` (vendor capability `systemone`)
  behave the same way. No request shape can fix that — it is a property of the hub.
- **Unlimited-SVG is not a text model.** It converts an image into vector shapes
  and supports neither chat nor vision; the benchmark previously recorded it as a
  chat model without a surface, which was the wrong diagnosis.
- `rerank` and `ocr` are real adapters (they validate fields before model
  resolution), so a reranking or OCR model would be usable without new plugin work.

## [0.29.0] - 2026-12-26

### Added

- **A benchmark harness and a measured baseline** (`npm run bench`, tiered
  `chat` / `small` / `image` / `heavy`). It reads what is installed, unloads models
  between runs so load times are honest, retries a dropped connection rather than
  recording it as a model failure, and writes `bench/bench-<utc>.json` so numbers
  can be compared across firmware updates.
- [`docs/BENCHMARKS.md`](docs/BENCHMARKS.md) — the results on firmware 0.1.64 with
  all 19 installed models, and the method behind them.

### What the first run showed

- **Size barely predicts speed here.** `Qwen4-35B-A3B` (36.6 GiB) decodes at
  31.6 tok/s with a 61 ms first token; `gemma-4-26B-A4B-it` (12.9 GiB) manages
  28.1 tok/s. Both are MoE, and larger models load as fast.
- **`Z-Image-Turbo` is 4× the next image model**: 30.5 s per 1024² image versus
  124 s for `Qwen-Image-2.1` and 196–251 s for the uncensored quantized build.
- **`supertonic-3` is 4.5× faster than the design model** for the same line
  (57.7 vs 12.9 chars/s), at 0.2 GiB against 3.2 GiB.
- Two models expose no OpenAI surface at all on this firmware: `d3-lite`
  (capability `systemone`) and, as already documented, music.

## [0.28.0] - 2026-12-26

### Added

- **Awareness of the text model.** Every tool call now begins by checking that the
  conversation's model is still loaded. If it is gone and the device is otherwise
  idle — evicted by another session, a reset, or a job that swapped it out — it is
  loaded again before the call proceeds, and the result says so. It acts only when
  nothing else is loaded, so it can never displace anyone.
- **Video, 3D and music now suspend and resume the conversation's model** instead
  of refusing when a render needs the whole NPU. The suspension is reported, and
  the existing restore brings the model back when the work ends.

### Verified on hardware

- Text model unloaded to idle the device, then any tool call: `Qwen4` was reloaded
  and the result carried *"…was not loaded, so it was loaded again for this
  conversation before continuing."*
- Image generation with the chat model running: suspend → 63% model generated in
  144 s → chat restored, device returned to its prior state.

## [0.27.0] - 2026-12-26

### Added

- **Suspend, run, resume: the chat model comes back on its own.** Offline there is
  one NPU, so a 48% chat model and a 63% image model cannot both stay. When an
  image model will not fit beside the conversation's model, the plugin now
  **suspends the chat model deliberately**, generates, and **reloads it before the
  tool returns** — unloading the image model to make room when it must. Verified
  on the device: chat suspended, 63% image model generated in 144 s, chat restored,
  final state exactly as before.
- **Fit-aware image model selection.** With a conversation running, candidates that
  fit beside its model are preferred over larger ones that would force a swap; the
  same request that used to pick a 63% model now picks a 23% one and never
  interrupts the chat at all.
- **Image generation runs inline while the conversation's model is on the device.**
  A background job would suspend the chat model while the next reply is being
  generated — which is precisely how a session used to die.

### Fixed

- **A lease write could fail the tool call.** Attribution is advisory; an
  unwritable lease directory (a sandbox, a read-only profile) now degrades to no
  leases instead of throwing `ENOENT` in the middle of an image generation.

## [0.26.0] - 2026-12-26

### Fixed

- **Loading an image model could evict the model running the conversation, and
  the session never resumed.** Offline the device is the only inference, so the
  agent's next completion has nowhere to go. With `background: true` as the
  default the job loaded its model long after the tool returned — right as the
  agent sent its next request — and the existing restore ran only after
  generation finished, minutes too late, and silently returned `null` when it
  failed.

  Now:
  - the conversation's model is identified from the session route and protected
    **whatever the provider is called** (it previously required the name `tiiny`);
  - the guard refuses a load that would displace it, naming it;
  - after every successful load the plugin checks the conversation model survived,
    and if the device took it anyway — which it does, evicting conservatively even
    when the arithmetic says a load fits — the newcomer is unloaded, the
    conversation model restored, and the tool fails with an explanation;
  - a 12% NPU margin is required while a conversation is running;
  - a failed restore is now reported in the tool result instead of `null`.

### Added

- `npm run lease` grows to 21 checks, covering conversation protection, the
  headroom margin, and `force`.

### Fixed

- `/summary` and `/speech/models` answered **500** when the device itself failed
  upstream (a 502 while it was busy). An unavailable device is a service
  condition: they now answer 503 with the reason, which is also what the panel
  renders and what the route test accepts.

## [0.25.0] - 2026-12-26

### Added

- **Device leases: agents now know what the Tiiny is working on, and who.**
  Several workspaces drive one NPU. The device reports `active_request_count`,
  which proves *someone* is computing but never says who; an agent that checked
  only `npu_available` would evict a model another project was mid-render on —
  which is exactly what happened while investigating the 0.1.64 firmware.

  Every load now writes a lease (`~/.dsh/storages/tiiny-device/leases/<session>.json`)
  with the model, the intent, the workspace, a heartbeat, and a ten-minute expiry.
  One atomic file per session, so concurrent writers never clobber each other.
- **A guard before any load that would displace someone.** When free NPU is short
  and either another model has requests in flight or another session holds a live
  lease, the load is refused with the holder named and `force: true` as the
  documented override. A load that fits is never blocked.
- **`tiiny_activity`** — what the device is doing right now: running models with
  in-flight request counts, models loading, video jobs in flight, and who holds
  what, from which workspace, how long ago.
- `force` on `tiiny_image_generate`, `tiiny_image_edit`, `tiiny_image_to_3d`,
  `tiiny_text_to_video` and `tiiny_music` to override the guard deliberately.
- [`docs/SHARED-DEVICE.md`](docs/SHARED-DEVICE.md) — the lease and guard contract,
  including what stays advisory (a tool calling the API directly is invisible to
  leases; `active_request_count` is the only signal that covers everyone).
- `npm run lease` — 17 device-free checks over the store, expiry, and the
  conflict verdict, wired into CI.

## [0.24.0] - 2026-12-12

### Fixed

Two faults in `tiiny_text_to_video`, found by a project agent driving the API by
hand and confirmed here against the device:

- **The start frame was sent as `image`, which the device rejects** —
  `unexpected file field 'image'`. The field is **`input_reference`**. This is what
  makes per-shot consistency possible, and the tool could not do it at all. A
  conditioned render now returns a clip that opens on the supplied frame.
- **Conditioning kernel-faults on the 768x512 canvas.** The identical request
  dies after ~25 minutes with `ERR_KERNEL(11)` on the `hmm` submodel, while
  1344x768 finishes in ~480 s. The tool now forces 1344x768 when a start frame is
  given, and refuses an explicit 768x512 rather than queuing a doomed job.

### Added

- **Durations other than 5 s are refused before queueing.** The device declares
  one canvas per size (5 s, 121 frames, 24 fps); other lengths fail late with
  `LTX frame count is not declared for this canvas`. The error explains that
  pacing belongs to the edit.
- [`docs/VIDEO-NOTES.md`](docs/VIDEO-NOTES.md) — the verified video contract,
  including the conditioned-render matrix, the wrong-field-name trap, the retrieval
  window, and why music generation has no route on this device.
- `npm run video` covers both refusals and the model preference, with no device
  attached, and runs in CI.

## [0.23.2] - 2026-12-12

### Fixed

- **The shield's bottom spike read as a ball, not a spike.** It was a circular
  `cone` whose base (r=2.6) is wider than the tapered tip it sat on, so the round
  base poked out of the point and the actual spike was barely visible. It is now
  a **pyramid lofted along Z and rotated to continue the shield's point** — 14 cm
  long, tapering in both axes, embedded 5 cm into the body. Assembly lint still
  reports 0 findings and both parts remain watertight.

## [0.23.1] - 2026-12-12

### Fixed

- **Two parts of the shield were floating.** The CAD lint
  (`WARN|FLOATING_SHELL`) reported three disconnected shells in the part:
  - the rivet pattern created a sphere at the **origin** before positioning the
    others, leaving a stray gold ball at the shield's back centre;
  - the bottom spike was placed to *graze* the tip, so it never merged and read as
    a detached blob.

  The rivets now start at a real position and sit on the flat face plate where
  they actually protrude (5.6 cm face, 6.4 cm overall), and the spike is embedded
  3.5 cm into the tip. The assembly lint now reports **0 findings**.

### Added

- The README documents the lint as the check for this class of defect: a
  watertight part can still be several shells, so `WT=ok` alone does not mean the
  prop holds together.

## [0.23.0] - 2026-12-12

### Added

- **A game-prop showcase modelled entirely in Sculta-Pipe**: a fantasy sword —
  leaf blade with a fuller, flared gold quillons with ball tips, wrapped grip with
  rings, and a garnet pommel — and a kite shield with a domed boss, riveted rim,
  and a bottom spike. Source in
  [`examples/fantasy-sword-and-shield.sculta`](examples/fantasy-sword-and-shield.sculta),
  exported as one scene (`fantasy-props.glb`: two nodes, ten PBR materials) plus
  four-view and isometric renders under `docs/media/`.
- Both props are watertight with no non-manifold edges — sword 5,097 verts /
  10,202 faces, shield 2,145 / 4,294 — modelled and exported in **under a second**
  with no device involved.

## [0.22.0] - 2026-12-12

### Added

- **The CAD tools are now part of the plugin rather than passengers in it.**
  `tiiny_cad` and `tiiny_cad_inspect` model solid parts on the host with
  Sculta-Pipe — no device, no NPU, no model to load — with GLB/STEP/STL/3MF/OBJ/
  SVG/PNG export, transactional snapshots, geometric inspection, a craftsmanship
  lint, and a watertight report on every call. A bracket with four bolt holes and
  a centre bore models and exports in about 100 ms.
- `test/cad.mjs` is now in the repository and in `npm run check` and CI. It covers
  tool registration, evaluation, export paths, per-session persistence, snapshots
  and the inspect reports, and **skips with a clear message** where Sculta is not
  installed, which keeps the suite honest on a machine without it.
- A `## CAD` section in the README with a reproducible example and a rendered
  bracket ([`docs/media/cad-demo.png`](docs/media/cad-demo.png), plus `.glb` and
  `.step`).

### Notes

- Sculta stays an **optional peer dependency**: without `npm install sculta-3d`
  the CAD tools explain how to get it and everything else is unaffected.

## [0.21.3] - 2026-12-12

### Fixed

- **Finished background images no longer pile up as queued turns.** The plugin
  announced each completed background render with `agent.followup()`, whose
  contract is "queue an ordinary follow-up turn and wake the driver — the item
  becomes the sole ordinary message of its own turn". Twelve renders therefore
  left twelve turns waiting in the composer, none of which had anything to do.
  They are now delivered with `agent.inject()`, which logs the image at call time
  and lets it enter the next step **without waking the driver or opening a turn**.
- `package.json` referenced `test/cad.mjs`, which is not part of this repository,
  so `npm run check` failed on a fresh clone. The script is gone and `check` runs
  only tracked tests.

### Added

- `npm run inbox` asserts the delivery path with a stub agent: a finished
  background image must inject context and must not call `followup`. Wired into
  `npm run check`, so the regression cannot return silently.

## [0.21.2] - 2026-12-12

### Fixed

- **CI was red on every push since 0.20.0, and the reason was in the test.**
  `GET /summary` and `GET /speech/models` answered 500 on a GitHub runner and 200
  locally, because both were exercised with no device attached. Neither is now
  treated as a server fault: with no configured or reachable device they answer
  **503 with the reason**, which the panel already renders as its error state.
- The route smoke test adapts to that: it asserts a 200 with a `device` block when
  a device answers, and a 503 with a reason when none does, so it is meaningful on
  a laptop and on a runner.
- `npm run drift:offline` no longer requires `~/.local/tiiny/config.json`; only the
  live check does, and it now says so instead of crashing.

### Changed

- The workflow moved to `actions/checkout@v5` and `actions/setup-node@v5` on Node
  22, since `@v4` targets the deprecated Node 20 runtime.

## [0.21.1] - 2026-12-11

### Changed

- **`tiiny_text_to_video` recommends and prefers `Lightricks/LTX-2.5-distilled`.**
  With no `model` it now ranks installed video models (`LTX-2.5-distilled`,
  `Pika-H3-Flex-Turbo`, `MiniMax-H3-Turbo`), uses the fastest one that is running,
  else loads it — instead of leaving the choice to whatever the device listed
  first.
- **`width`/`height` default to 768x512 for LTX**, because it rejects a request
  without dimensions. The result notes say when a default was applied and when a
  model had to be unloaded to make room.
- Asking for MiniMax explicitly still works and adds a note that LTX is about
  7.5x faster for the same output.

### Verified

- A call with no model and no dimensions took **145 s**, selected LTX, defaulted
  to 768x512, reported the eviction it needed, and produced a valid 5 s AV1+AAC
  clip.

## [0.21.0] - 2026-12-11

### Added

- **`tiiny_cad` and `tiiny_cad_inspect` model 3D parts on the host**, with no
  device and no GPU. Sculta-Pipe scripts build watertight geometry, `out[]`
  exports `.glb/.step/.3mf/.stl/.obj/.svg/.png`, and `action=checkpoint|undo|
  rollback|reset` snapshots the conversation's scene. Sculta-Pipe state persists
  between calls, and `tiiny_cad_inspect` reports per-part features, the
  craftsmanship lint with its contact graph, or the language reference.
- **Sculta is an optional peer dependency**, not a dependency: `npm install
  sculta-3d` enables the CAD tools, and a fresh install without it reports how
  to add it. This package therefore conveys no GPL-3.0 code and stays MIT.

### Fixed

- **The plugin failed to activate on current Harness releases.** Its output
  schemas used JSON-Schema `type: [...]` unions, which the tool-schema subset
  rejects ("type arrays are not supported"). Every such field now uses a
  `oneOf` with an explicit `null` branch, which validates the same shapes.

## [0.21.0] - 2026-12-11

### Added

- **`tiiny_text_to_video` supports `width`, `height` and `fps`**, which
  `Lightricks/LTX-2.5-distilled` requires — it rejects a request without
  dimensions ("width must be a positive integer"), where MiniMax ignores them and
  picks its own size. The tool would have failed outright on LTX without this.

### Measured

Both models rendering 5 s with audio on firmware 0.1.62:

| Model | Resolution | Render | NPU |
| --- | --- | --- | --- |
| LTX-2.5-distilled (22B) | 768x512 | **139 s** | 46% |
| LTX-2.5-distilled (22B) | 1344x768 | **480 s** | 46% |
| MiniMax-H3-Turbo (33B) | 1344x768 | **3603 s** | 49% |

LTX is 7.5x faster at the same resolution and loads in 11 s, so it is now the
recommended default for iteration; the tool description says so.

### Documented

- **Prompt style decides video quality.** A terse prompt produced an unrelated
  scene; an explicit one ("close-up product photograph, plain white background,
  soft studio lighting, static camera, no people") produced the intended shot.

## [0.20.2] - 2026-12-11

### Corrected

- **Text-to-video is verified end to end, including retrieval.** The previous
  release claimed a completed video is not downloadable; that was wrong. A
  finished job serves its file at `GET /v1/videos/<id>/content` — the run that
  proved it returned a **5.9 MB MP4** (h264 1344×768 24fps + AAC, 5.2 s), fetched
  at completion and again four minutes later. The one failure that led to the
  wrong conclusion was a short, best-effort window, not a missing artifact; the
  tool now reports the render and suggests a retry instead of blaming the firmware.
- Documented what actually goes wrong: `MiniMax` reports 49% NPU but loads an
  extra submodel mid-render and fails at 15% with
  `load hmm model failed: UNINITIALIZED(1)` when little else is free. Failed jobs
  stay listed with their error, and `DELETE /v1/videos/<id>` clears them.

### Fixed

- The video failure message names that headroom problem and tells the caller to
  unload other models first.

## [0.20.1] - 2026-12-11

### Verified

- **Text-to-video was run end to end on MiniMax-H3-Turbo.** The job API behaves
  as documented: `POST /v1/videos` returns `{id, status: "queued"}`, polling
  reports `in_progress` with `progress` 0-100, and completion carries
  `size: "1344x768", seconds: "5.125", frames: 124, fps: 24`. One 5-second clip
  took **about an hour** at 49% NPU.

### Fixed

- The video poll ceiling was 45 minutes and would have killed a render that
  measured ~60. Raised to 3 hours, with the tool's own deadline at 4.

### Known limitation

- **A completed video is not retrievable on this firmware.** Ninety seconds after
  completion, `/v1/videos/<id>` and `/v1/videos/<id>/content` both answered
  `video_not_found`, `/v1/videos` listed nothing, and no route returns a URL —
  despite an `expires_at` an hour out. The tool now reports the rendered
  metadata and says the file could not be served, instead of a generic failure.

## [0.20.0] - 2026-12-11

### Added

- **`tiiny_text_to_3d`** — prompt → textured GLB. This device has no
  text-to-3D model, so the prompt is rendered by an image model and that image
  runs the mesh stages; the intermediate image is kept beside the `.glb`.
  Verified end to end: 21 MB painted GLB with PBR maps.
- **`tiiny_text_to_video`** — prompt (plus an optional start frame) → `.mp4`
  through the hub's `/v1/videos` job API. **UNVERIFIED**: the model needs about
  half the NPU, so no completed generation has been observed; failures report
  what the service actually returned.
- **`tiiny_music`** — music or a song on a running music model. **UNVERIFIED**:
  the device exposes no music route on the hub and the instance port refused
  connections where this was written, so the tool tries the plausible endpoints,
  uses the first that answers, and reports which one it was.

### Changed

- 3D talks to the hub (`POST /v1/3d/tasks`, `GET /v1/3d/tasks/<id>`,
  artifacts under `result.output.artifacts[]`) instead of an instance port, which
  can refuse connections entirely. Stage progress now comes from the device's own
  messages (`Shape diffusion step 43/50`, `Volume decoding step 244/887`).

### Discovered (in `docs/API.md`)

- The per-stage contract: `background`/`shape`/`texture` take an image,
  `simplify`/`render` a mesh, `export` artifact references; **params are per
  stage** and one task runs at a time (`SERVER_BUSY` otherwise).
- The hub has `/v1/videos` and `/v1/3d/tasks`; it has no music route, and no
  route for text-to-3D because no such model exists.

## [0.19.0] - 2026-12-11

### Breaking

- **Speech is one tool.** `tiiny_speech_design` and `tiiny_speech_run` are gone;
  `tiiny_speech` now covers every voice, chosen by which argument you pass:
  `describe=` (a new voice, saved with `name=`), `voice=` (replay a saved one),
  `preset=` (one the model ships, with optional `instructions=`). The catalog
  drops from 18 tools to 16 and from 5,548 to 4,714 description characters.

### Fixed

- **An unknown `voice=` was silently retried as a preset**, so a typo produced
  "no preset model is running" instead of naming the missing voice. It now says
  which saved voices exist and suggests `preset=` if that was meant.
- **A preset-capable model whose speaker list could not be read was treated as
  incapable**, refusing valid preset calls. The capability now decides, and the
  device validates the name.
- A speaker name the device rejects now returns guidance to the caller
  (`tiiny_speech_voices`, or `describe=` for a new voice) rather than the raw 400.

## [0.18.0] - 2026-12-11

### Changed

- **`media_svg_animate.tracks`, `.draw` and `media_assemble.clips` are properly
  typed** instead of `{type:'object'}` with the shape sketched in prose. Each
  item now declares its fields, which are optional, which is required, the unit
  (user units, degrees, seconds, 0-1) and `additionalProperties: false`. The
  `easing` enum is exactly the four easings the engine implements.
- **`tiiny_status` and `tiiny_jobs` return structured fields as well as text.**
  `tiiny_status` reports `npuUsed`/`npuFree`/`npuTotal`, the loaded models with
  their NPU share, the serving instances with ports, pending loads, and CPU/RAM
  percentages, so a caller can branch on free NPU instead of parsing prose.
  `tiiny_jobs` reports each job's `id`, `status`, `progress`, `percent`,
  `result` and `elapsedSec`. Both keep their readable text in a `text` field and
  render it exactly as before.

## [0.17.5] - 2026-12-11

### Fixed

- **Tools that wait on the device declared no deadline, so a foreground call
  that had to load a model was killed by the harness timeout** — the model kept
  generating while the call had already failed. `tiiny_image_generate`,
  `tiiny_image_edit`, `tiiny_image_to_3d`, `tiiny_speech`, `tiiny_speech_design`,
  `tiiny_speech_run` and `tiiny_load` now declare their own `timeoutMs`
  (5–45 minutes depending on the work).
- `textTool()` dropped `timeoutMs`, so a tool that declared one never reached the
  harness. It is now passed through.

### Changed

- The `background` parameter now says *why* the default matters: a first call
  that must load a model can take minutes, so keep the default and collect the
  result with `tiiny_jobs <id>`; `background: false` is for an already-loaded
  model. The image and 3D descriptions state that they return a job id.

## [0.17.4] - 2026-12-11

### Fixed

- **The refusal for an unknown preset was unhelpful when no preset-capable model
  was loaded.** It said only "no speech model can do a preset voice", which tells
  the caller nothing they can act on. It now names the model that provides
  presets (and whether one is installed), gives an example preset range, and
  lists the saved voices and `tiiny_speech_design` as alternatives. Found by
  running the short end-to-end test.

### Changed

- `scripts/e2e/short.md` includes an image-edit step, so the script and the
  assertions agree about what a short run produces.
- `scripts/e2e/assert.sh`: image checks look in the lab directory and
  `tiiny-images/` (searching the whole workspace matched the plugin's own docs
  screenshots and compared two of them against each other, passing for the wrong
  reason); the "bad preset was accepted" check no longer fires on a report that
  says "refused, not accepted"; `--quick` skips the media checks the short test
  does not exercise instead of failing them.

## [0.17.3] - 2026-12-11

### Added

- `scripts/e2e/`: a short (~3 min) and a long (30–90 min, overnight-safe)
  scripted end-to-end test for an empty workspace, plus `assert.sh`, which
  verifies the run objectively — artifact existence, media durations and
  dimensions, GLB magic bytes, that refusals actually refused, that a tool's job
  id resolves, and that the NPU returns to its baseline. It never prompts, so it
  is safe unattended, and it exits non-zero on any failure.

## [0.17.2] - 2026-12-11

### Fixed

Voice design did not work on a device where the speech instance's port is
unreachable from the caller, which is the normal case here. Three separate
faults, each found by running the path end to end rather than reasoning about it:

- **Instance discovery dropped reachable models.** Discovery queried each
  instance's own port with no auth and treated a failure as "not running". It
  now also tries the model's virtual host on the management port, accepts only a
  body that actually carries instance config (the hub answers with its catalogue
  instead), and keeps a running model in the list even when its endpoint cannot
  be reached.
- **Voice modes came from the wrong record.** A running instance reports
  `supported: null` while the catalogue entry names the mode (`Voice Design`).
  Modes now come from the catalogue, falling back to the instance record.
- **Speech preferred the instance port over the hub.** The hub serves voice
  design correctly (`instructions` + a loaded design model); the instance port
  refuses connections from this network path. The hub is tried first, the
  instance second, and a transport failure now falls through instead of aborting.

Verified end to end against the device: design producing a saved voice
(24 kHz mono), the saved voice reusable by name, and a one-off audition. Presets
still need a preset-capable model loaded, which is reported clearly.

## [0.17.1] - 2026-12-11

### Fixed

- **`GET /defaults` answered 405** because the POST-only guard sat above the
  route, so a GET fell through to it. Every POST route (`/defaults`,
  `/download`, `/import`, `/remove`, `/prune`, `/upgrade`, `/speak`) now lives
  after the body read, in one block.
- A 405 now reports the method and the resolved route instead of a bare code.
- `/download` requires its confirmation before it calls the device's catalogue,
  so an unconfirmed request is a cheap 428 rather than a confusing "not in the
  store".
- `/defaults` merges into the config the editor hands back, so the row's other
  fields survive a save.

### Added

- **`npm run routes`** — a route smoke test over every `/tiiny/api` endpoint:
  the method it needs, one it should reject, whether it reads its body, and
  whether destructive routes are confirmation-gated. `npm run check` runs lint,
  routes, and the offline drift check, and CI runs the same.
- `/summary` reports the plugin version under `plugin.version`.

## [0.17.0] - 2026-12-11

### Added

- **Firmware drift check.** `test/drift-baseline.json` records the behaviour this
  plugin was verified against (0.1.62), and `npm run drift` re-checks every claim
  against a connected device, printing `ok` / `DRIFT` per claim plus the device's
  current version. Checks that would need to evict a loaded model are reported as
  skipped rather than run, so the check never disturbs a working device.
- `npm run drift:offline` asserts the plugin's own request shapes (hub catalogue
  id vs instance runtime id, image endpoint, 3D staged tasks) with no device
  attached, and runs in CI (`.github/workflows/ci.yml`).

## [0.16.1] - 2026-12-11

### Documentation

- `docs/API.md`: the Tiiny's three APIs from a client's point of view —
  management (uniform), hub (`Host: openai.api.tiiny`, partial), and per-model
  instance ports (one protocol each) — with a verified per-modality status table
  for firmware 0.1.62, which layer to use for what, and the mistakes that cost
  time while building this plugin.

## [0.16.0] - 2026-12-11

### Added

- **Tiiny defaults** settings section. The tools now read plugin configuration
  for values the agent leaves out:
  - **Image size, per model.** The device documents a recommended resolution per
    image model (Qwen-Image 2048x2048, Z-Image 512x512 native); the section lists
    each installed model's recommendation and the sizes it verifies, and stores a
    default per model. Auto and explicit `size` still win.
  - **Image to 3D**: default quality tier and whether to pre-process the input.
  - **Speech**: default audio format and speed.
- `GET /tiiny/api/defaults` and `POST /tiiny/api/defaults`. Saves go through the
  DSH config editor on this plugin's own loader entry, so the profile keeps its
  other rows and the change applies without a restart.

## [0.15.1] - 2026-12-11

### Fixed

- **The grid rendered as a broken two-column layout.** The table's class reused
  `.tiiny-grid`, the existing metric-grid rule
  (`display:grid; grid-template-columns`), so the browser laid the `<table>` out
  as a CSS grid and the header no longer lined up with the rows. The table now
  uses `.tiiny-table`.
- A model flagged state used a truthiness check, so an empty reason string read
  as flagged. One `isFlagged()` helper now gates the count, the filter and the
  row marker, and the audit emits `null` instead of an empty string.

### Added

- `test/render-client.mjs`: renders any client component with real React
  (`react` + `react-dom/server`) from live device data or a JSON fixture, and
  screenshots it when a headless Chromium is available. Not published.

## [0.15.0] - 2026-12-11

### Changed

- **The models and storage cards are one grid.** A single table on
  **Tiiny models** lists every installed model with its state (running, in
  memory, installed), type, size, NPU share, last use and port. Click any
  column header to sort — by size to find what fills the disk, by last use to
  find dead weight. A filter selects All / On disk only / In use / Flagged.
- Per-row **Load**, **Unload** and two-step **Delete**; **Prune flagged** and
  **Unload all** sit in the toolbar with transfer and firmware status.
- The cleanup audit now reports `servingState`, `npuPercent`, `port`,
  `lastUsed`, `params` and `input` per model for the grid.

## [0.14.0] - 2026-12-11

### Changed

- **Settings → Tiiny is split into four sections** instead of one long page:
  **Tiiny** (status and endpoints), **Tiiny models** (running/loaded/installed
  and storage maintenance), **Tiiny voice** (the voice studio), and
  **Tiiny connection** (access, credentials, and the provider route). Each gets
  its own nav row after Agent presets, and all share one page shell, so the
  device header, lock state, Refresh and action feedback stay consistent.

### Fixed

- The Settings page no longer runs one oversized scroll column; each section
  loads only its own cards.

## [0.13.3] - 2026-12-11

### Added

- **Storage and maintenance** card in Settings → Tiiny: disk use, the installed
  list with sizes and load state, active downloads/imports, firmware status,
  model deletion, pruning of flagged models, and Hugging Face import — all
  two-step and all run as harness jobs.
- `GET /tiiny/api/cleanup` storage audit, `POST /prune` (dry run unless a model
  list is confirmed), `POST /download`, `POST /import`, `POST /remove`, and
  route-level confirmation guards on every destructive action.

### Design

- Only verifiable findings are flagged for cleanup; there is no "looks
  superseded" guess.
- Loaded models cannot be deleted, and a model that becomes loaded after a
  confirmation is refused at run time.

## [0.13.2] - 2026-12-11

### Added

- Image tools append the device state to a failure — what holds the NPU, what is
  serving, and the next step — so an agent does not have to guess why a model
  would not load.

### Changed

- `tiiny_speech_run` tells callers to check `tiiny_status` first on a shared
  device.

### Documentation

- Troubleshooting section covering the `run_code` "node is not an executable
  file" failure after a Homebrew Node upgrade, and how to restart the harness.

## [0.13.1] - 2026-12-10

### Changed

- Models card groups by state — **Running** (serving requests), **Loaded in memory**
  (held on the NPU, not serving), and **Installed** (on disk) — each most recently
  used first. The installed list shows the top 5 with **Show all N installed**, and
  each row shows when the model last ran.

## [0.13.0] - 2026-12-10

### Added

- **Voice tools.** `tiiny_speech_design` speaks in a voice described in plain
  words and saves it by name; `tiiny_speech` replays that saved voice, or a
  preset, on the device; `tiiny_speech_voices` reports running speech models,
  their voice modes, presets, languages, and the saved voice library.
- **Headless speech.** `tiiny_speech_run` runs the same engine without a
  conversation (announcements, narration, a spoken version of a file).
- **Voice studio** in Settings → Tiiny: pick or describe a voice, speak a line,
  and keep it under a name.
- **Audio results** play inline (native player with speed control), saved under
  `tiiny-voices/`; the library is per workspace and configurable with
  `config.voicesDir` / `TIINY_VOICES_DIR`.

### Changed

- Background jobs now register with the **harness job registry** and return its
  id, so `job_output`, `job_kill`, the Jobs list and `tiiny_jobs` name the same
  job. Image, 3D and speech jobs all share this path.
- Speech requests that can be rejected without touching the device (unknown
  preset, unsupported clone) fail the tool call and create no job.
- The plugin no longer writes into its own source tree: the voice library
  defaults to the session workspace.

### Fixed

- `tiiny_speech_run` was registered on a context without a tool registry, which
  would have failed plugin activation.
- Saved voices named in `tiiny_speech voice=<name>` were refused.
- A design request could be answered by a preset model, and a dead design
  runtime was masked as a hub error.

### Known limitations

- **Voice cloning from a reference clip** is not available: the device speech
  API accepts only a speaker name, and every Voice Clone model answers
  `custom_voice is not supported by this model`. The limitation is documented
  in the README and enforced with a clear error.
- The Qwen3 TTS runtimes accept `speed` but ignore it; only Supertonic applies it.
- The voice studio and inline players require the client bundle to be loaded by
  the harness (install the bundle, then reload the page).

## [0.12.1]

- Initial public snapshot: device status, model management, image generation and
  editing, image-to-3D, vector/motion media tools, Settings UI, and the
  OpenAI-compatible model provider route.
