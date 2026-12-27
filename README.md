# dsh-tiiny

**Your Tiiny Pocket, as tools an agent can use.** Images, 3D models, video, voice,
music and vector art — from a normal conversation in [DeepSeek Harness](https://github.com/deepseek-ai),
running entirely on your own device. No API keys, no per-token bill, nothing leaves
the machine.

![A snow globe: walnut base, snow mound, fir tree with a gold star, drifting snow — modelled and rendered on the host](docs/media/snow-globe.png)

Work with an agent that can tell you are making something rather than fixing
something. It generates a still, shows it to you, and asks whether that is the
direction — then carries the result into a 3D model, a clip, or a song.

## Start here

You need two things: a Tiiny Pocket on your network, and DeepSeek Harness.

```sh
# 1. add the plugin
dsh plugin --profile web add github:longjoel/dsh-tiiny
```

```sh
# 2. point it at your device, once
tiiny login            # or: dsh settings → Tiiny → Connection
```

Reload the web page. The **Tiiny** Settings section, the conversation tool views and
the `creative` agent preset appear. Then try any of these in a session:

| Say something like | What comes back |
| --- | --- |
| "Draw a brass desk lamp with a green glass shade on a white table" | a 1024² image in about 30 s, shown inline |
| "Make that lamp into a 3D model I can spin" | a textured GLB in the 3D viewer, ~105 s |
| "Describe a voice — warm, sixties, slow — and read this paragraph" | audio you can play and reuse by name |
| "Write a two-line carol about the lamp and sing it" | a song file, about a minute |
| "Turn my logo into editable SVG" | layered vector art in ~9 seconds |

Nothing you make is anonymous: files are named from your prompt
(`brass-desk-lamp-green-shade-3f9a2c.png`), recorded with what made them, and
openable in the preview pane rather than handed to you as a path.

## Before you start: what to expect

Being straight about the device's shape, because it decides how you work:

- **It is one machine.** Video wants most of the NPU, so a 5-second clip takes
  minutes and the device is busy meanwhile. Images are seconds. Iterate on stills.
- **Video is fixed-length.** The device declares 5-second canvases only; pacing
  belongs to the edit.
- **Music needs words.** The installed `text2music` models take lyrics, not just a
  caption. Public-domain words work fine.
- **Some models are installed but unreachable.** The firmware's hub only exposes
  some capabilities; the plugin tells you which, per model, with
  `tiiny_capabilities` — rather than letting a call fail mysteriously.
- **Others may be using it.** If a second agent session shares the device, the
  plugin says who holds what and refuses to evict their work.

## What's in the box

| | |
| --- | --- |
| **Speech** | `tiiny_speech` — one tool for a described voice (`describe=`, saved with `name=`), a saved voice (`voice=`), or a preset (`preset=`) — plus `tiiny_speech_voices` to list what exists |
| **Images** | `tiiny_image_generate`, `tiiny_image_edit` on the device's image models |
| **3D** | `tiiny_image_to_3d` (Hunyuan3D *or* TRELLIS.2 — 543 s vs **105 s**), `tiiny_text_to_3d` |
| **Modeling** | `tiiny_cad`, `tiiny_cad_inspect`: parametric parts with Sculta-Pipe, STEP/GLB/3MF export and studio renders — on the host, no device needed |
| **Speech in** | `tiiny_transcribe` — speech to text on the device (16× realtime) |
| **Music** | `tiiny_music` — a song from a caption and lyrics, 75 s for 8 MB of audio |
| **Vectorize** | `tiiny_vectorize` — image → editable SVG with named layers |
| **Decide** | `tiiny_classify` — Jev decision models: probability per question |
| **Vectors** | `tiiny_embed` — embeddings plus cosine similarity, for search and dedupe |
| **Device** | `tiiny_status`, `tiiny_models`, `tiiny_load`, `tiiny_unload`, `tiiny_wifi`, `tiiny_jobs`, `tiiny_activity`, `tiiny_capabilities` — and **device leases** so concurrent workspaces do not evict each other ([docs/SHARED-DEVICE.md](docs/SHARED-DEVICE.md)) |
| **Media** | `media_trace`, `media_svg_render`, `media_svg_animate`, `media_keyframes`, `media_assemble` on the host |
| **Modes** | **Tiiny Creative** agent preset — asks about taste before spending, prefers the device over other media plugins |
| **Assets** | `tiiny_assets` — every file recorded with provenance, content-addressed, reviewable: approve, reject with a reason, import, prune ([details](#files-naming-and-the-asset-store)) |
| **Previews** | every output opens in the document pane: **3D** `glb`, **video** `mp4`/`webm`/`mov`, **audio** `wav`/`mp3`/`flac`/`ogg`, **image** `svg`/`png`/`jpg`/`webp`, **text** `json`/`txt` |

Long jobs register with the harness job registry, so they show up in the Jobs
list with stop and completion notices. Because the Tiiny is a shared device,
speech never evicts a model another agent loaded.

![Models and storage grid](docs/images/models-grid.png)

### What still does not work

The firmware sets these ceilings, not the plugin:

- ❌ **Voice cloning from a reference clip.** This firmware takes a speaker name,
  not a clip, so the plugin refuses the request with an explanation instead of
  speaking in the wrong voice.
- ⚠️ **Speech speed** is honoured only by Supertonic; the Qwen3 TTS runtimes accept
  and ignore it.
- ⚠️ **Music** needs lyrics on `text2music` models, and the plugin says so instead
  of failing quietly.
- ⚠️ Still `0.x` while the device API settles — [CHANGELOG.md](CHANGELOG.md) has
  every change, including the ones that were wrong.

### Troubleshooting

**`run_code` fails: "command .../bin/node is not an executable file".** The
harness resolved its Node binary at startup; a Homebrew upgrade (`brew upgrade
node`) moves the Cellar path and leaves the old one gone, so every `run_code`
call fails with the retired path. It is not a file-sandbox or permissions
problem — `danger-full-access` does not change it, and the Tiiny tools keep
working because they do not use that worker. Restart the harness from a shell
where `which node` resolves:

```sh
hash -r && which node           # should be .../Cellar/node/<current version>/bin/node
dsh web                         # or however you launch the harness
```

Check whether the launch shell itself is stale: `type dsh node`.

**A model won't load.** The NPU is shared. Check what is running on the Models
card in Settings → Tiiny, or with `tiiny_status`; the plugin will not evict
another agent's model without `force: true` on speech. Image tools report which
models were unloaded to make room.

## Web UI


The package ships a client bundle (`dsh.client` + `./client`) that adds four
**Tiiny** sections to the Settings modal (`Tiiny`, `Tiiny models`,
`Tiiny voice`, `Tiiny connection`) — each its own nav row, sharing one device
header with lock state and Refresh:


- live NPU allocation, NPU compute, NPU RAM, SOC, and RAM metrics;
- loaded-model status with unload controls;
- installed-model list with load/unload and unload-all;
- device identity, firmware, Wi-Fi state, IP addresses, and the device's
  virtual service hostnames;
- lock state, account sign-in, main-password unlock, and reveal/copy controls
  for the device auth key and `TIINY_API_KEY`;
- the DSH model-provider route, its live model, base URL, and credential state,
  with a one-click **Save device key** action;
- an extension strip inside the **Models → Tiiny Pocket** card showing the
  device state and offering the same key sync;
- a **Voice studio** card: pick a saved voice or describe a new one, speak a
  line, play it, and keep it under a name for later use.

The client talks to a small host route mounted at `/tiiny/api` by the same
plugin, so the browser never receives the device credential until it explicitly
reveals it. The route is served only on the DSH web server's loopback listener.

### What each section shows

| Section | Cards | Screenshot |
| --- | --- | --- |
| **Tiiny** | Device status and hardware health, connection details and service hostnames. | [service-endpoints](docs/images/service-endpoints.png) |
| **Tiiny models** | One sortable grid of every installed model — state (running / in memory / installed), type, size, NPU, last used, port — with Load, Unload, two-step Delete, Prune flagged, Unload all, import, transfer and firmware status. | [models-grid](docs/images/models-grid.png) |
| **Tiiny voice** | Voice studio: describe, save, and reuse voices. | [voice-studio-provider](docs/images/voice-studio-provider.png) |
| **Tiiny connection** | Access and keys, and the model provider route. | [access-and-keys](docs/images/access-and-keys.png) |
| **Tiiny defaults** | Defaults the tools use when a value is omitted: image size per model, 3D quality and pre-processing, speech format and speed. | — |

| Card | What it covers | Screenshot |
| --- | --- | --- |
| **Access and keys** | Device unlock state, account, the device auth key (masked here), and whether the harness provider key is stored. | [access-and-keys](docs/images/access-and-keys.png) |
| **Models** | The merged models-and-storage grid: one sortable row per installed model with its state. | [models-grid](docs/images/models-grid.png) |
| **Voice studio** | Describe a voice, name it, speak a line, and keep it. Saved voices appear as chips above the form. | [voice-studio-provider](docs/images/voice-studio-provider.png) |
| **Model provider** | The DSH route (`tiiny`) that points at the device's OpenAI-compatible API, its current model, and the stored credential. | [voice-studio-provider](docs/images/voice-studio-provider.png) |
| **Connection and endpoints** | Device name, ID, firmware, Wi-Fi signal, IP addresses, and the virtual service hostnames (`openai.api.tiiny`, `auth.api.tiiny`, …). | [service-endpoints](docs/images/service-endpoints.png) |

### Models at a glance

![Models and storage grid: sortable columns for model, type, state, size, NPU and last use](docs/images/models-grid.png)

**Tiiny models** is a single data grid: one row per installed model, sortable
by any column, with a state filter (All / On disk only / In use / Flagged).
Click **Size** to see what fills the disk, **Last used** to find dead weight.

A model can be *installed* without being *loaded*, and *loaded* without *serving* — this card makes that distinction visible:

- **Running** — the device holds a serving instance on a port. Its green dot means it is answering requests.
- **Loaded in memory** — NPU memory is held but nothing is serving; usually a model still loading, or one whose instance stopped.
- **Installed** — downloaded to disk. **Load** starts it; if the NPU is too full, the settings page offers to unload running models first.

Rows are ordered by last use (the device's inference timestamp, falling back to load time, then download time), so what you were just working with stays at the top.

### Voice studio

![Voice studio and model provider cards](docs/images/voice-studio-provider.png)

Describe a voice once, give it a name, and **Speak** renders it on the device; the saved voice is then reusable from conversations with `tiiny_speech voice="<name>"`. Leave the name empty for a one-off audition. This operates on the device's voice-design model, so it needs that model running (the Models card above shows whether one is).

### Storage and maintenance

A Settings-only card, because these operations change the device for every
session:

- **Disk use and the installed list** — largest first, with each model's size,
  type, and whether it is loaded. Loaded models show **in use** and cannot be
  deleted.
- **Flagged models** — only findings that are verifiable. Today that means a
  voice-clone runtime, whose only use here is a reference clip this firmware
  rejects. Nothing is flagged on a guess: models that share a name family are
  *not* treated as duplicates, because `Qwen3-ASR` and `Qwen3-Embedding` share a
  stem and are not interchangeable.
- **Delete** — two steps: the first click arms the button, the second confirms
  with the exact model id the server requires. A model that is loaded is
  refused (unload it first).
- **Prune** — deletes only the flagged list, with the same arming step.
- **Import** — a Hugging Face model URL, also two-step. Downloads and imports
  run as harness jobs with progress from the device's own transfer table.
- **Firmware** — status only: current version, whether an update is available,
  the phase, and whether the Tiiny CLI is present. Applying an update is
  deliberately not offered; see below.

#### Why firmware updates are not one-click

The Tiiny CLI owns the update flow (`/api/upgrade/check`,
`download_and_ota_prepare`, `upgrade_to`, then a reboot, then polling until the
new version reports). The plugin's upgrade route will only ever **run the CLI's
own commands** — never a hand-built request — and it only appears once those
recovery properties are verified on a device that actually has an update
pending. Until then the card shows status and leaves the update to the CLI,
which is the software the vendor ships and tests.

### Connection and endpoints

![Connection and endpoints card](docs/images/service-endpoints.png)

The `*.api.tiiny` hostnames are virtual hosts the device resolves to its own services; the plugin uses them so requests land on the right service without guessing ports. `openai.api.tiiny` is the OpenAI-compatible API that backs the `tiiny` provider route.

## Voice: describe a voice, keep it, reuse it

The Tiiny synthesizes speech on its running text-to-speech models. Each running
model is addressed on its own port (`/v1/audio/speech`), falling back to the
device hub when that port rejects the request. The Tiiny is shared with other
agents and with your own model picks, so a model is only loaded when the NPU is
otherwise idle (see **The Tiiny is a shared device** below).

| Tool | What it does |
| --- | --- |
| `tiiny_speech` | Speak text in a described voice (`describe=`, optionally saved with `name=`), a saved voice (`voice=`), or a preset (`preset=`) |
| `tiiny_speech_voices` | Running speech models, their modes, preset names and languages, and the saved voice library |

**Voice design** (`Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign`) turns a description
into a voice: gender, age, timbre, pitch, pace, accent, emotion and delivery.
The design model renders a given description consistently, so a described voice
is saved as its description (plus a sample of the rendering) under the voice
library:

```
tiiny-voices/<name>/
  voice.json      # description, model, audio format, sample length
  reference.wav   # the rendered sample of the voice
```

Later calls name it (`voice: "narrator-alto"`) and it is re-rendered from the
stored description, so the same voice keeps working in later sessions and for
long scripts. The library lives in the plugin's `tiiny-voices/` folder
(`TIINY_VOICES_DIR` overrides it). Saving a voice requires a voice-design model
on the device; without one the tool says which model to install.

**Preset voices** (`Supertone/supertonic-3`, Kokoro, VibeVoice) use the names the
model reports (`F1`…`F5`, `M1`…`M5` on Supertonic). An unknown name fails with the
list of valid ones. Supertonic changes pace with `speed`; the Qwen3 TTS runtimes
accept the field but ignore it, and the result notes say so.

**Voice cloning** — the store lists `Qwen/Qwen3-TTS-12Hz-1.7B-Base` and other
Voice Clone models with `Input Text,Audio`, but this device firmware does not
expose reference-audio cloning: its speech API takes only a speaker name as
`voice` (a clip or base64 string is rejected as an unsupported speaker, and
every clone runtime only reports `voice_clone` while answering
`custom_voice is not supported by this model`). `tiiny_speech` therefore refuses
a `reference_path` request with an explanation instead of speaking it in some
other voice. Described voices cover the "make me a voice like this" case today;
if a firmware update adds the clone route, the plugin's reference preparation
(`prepareReference`, 24 kHz mono WAV) is already in place.

**The Tiiny is a shared device.** Speech never evicts a model someone else
loaded just to warm up its own:

- a speech model that is already running is used as-is;
- if the right model is not loaded and the device is busy with other models,
  the request is refused with an explanation instead of replacing them (pass
  `force: true` to load anyway; the evicted models are listed in the result);
- on an otherwise idle device the downloaded model is loaded automatically;
- described voices need a running voice-design model — the device hub does not
  render a design without one, and a preset model never stands in for it.

Results save under `tiiny-voices/` in the session working directory (or
`save_path`) with the requested format, and report duration and the audio format
the model actually produced. Speech runs as a Tiiny background job by default, so
the conversation stays free while a model loads; the conversation's chat model is
reloaded afterwards if the device had evicted it. Conversation tool rows show an
audio player, the spoken text and the voice description.

## Image tools

Two agent tools expose the device's image models to the current conversation:

| Tool | What it does |
| --- | --- |
| `tiiny_image_generate` | Draw an image from a prompt (`size` like `1024x1024` optional) |
| `tiiny_image_edit` | Modify an existing image file with an instruction prompt |

Both auto-select a suitable device model (loaded models first), load it through
the same ensure flow the UI uses, and call the device's OpenAI-compatible
`/v1/images/generations` / `/v1/images/edits` API. In auto mode, a model whose
runtime fails falls through to the next candidate. Editing requires an
edit-capable model (for example `Qwen/Qwen-Image-2.1` or its viggle-turbo
variant); `Z-Image-Turbo` generates only.

Results are saved under `tiiny-images/` in the session working directory (or
`save_path`), committed to the attachment store, and returned to the agent as
an image block when the conversation's model route declares image input —
otherwise as the saved path plus metadata. Device evictions made to load the
image model are reported in the result notes.

The image is also appended to the conversation itself as a logged user-role
image message after the tool result (`deferContext`). Tool rows fold into the
collapsible work-details group when a turn completes, but logged image
messages render inline in every client, so the picture is visible without
expanding anything and without depending on the plugin's client bundle.

The plugin's client bundle additionally registers conversation tool views and
a turn-tail gallery for the image tools (image, prompt, model, path, notes;
click for full size) for tabs running the current bundle.

## File previews

Everything the tools produce opens in the right-side document pane. Five preview
types are registered by the plugin:

| Type | Extensions | What you get |
| --- | --- | --- |
| 3D model | `glb` | interactive viewer: drag to orbit, wheel to zoom, auto-rotate, triangle count |
| Video | `mp4`, `m4v`, `webm`, `mov`, `ogv` | native player with transport controls, duration and size |
| Audio | `wav`, `mp3`, `flac`, `ogg`, `oga`, `m4a` | native player, duration and size — songs, speech, saved voice references |
| Image | `svg`, `png`, `jpg`, `jpeg`, `webp`, `gif`, `avif` | the render, the vectorization or the CAD view, scaled to the pane |
| Text | `json`, `txt`, `log` | monospace, wrapped, truncated at 200 KB — embedding vectors, transcripts |

Each registers through `ctx.documentPreviews` (`bytes-complete`, `extension`
band) and reads from a Blob URL revoked on unmount. `npm run previews` fails if a
preview is declared without a pane body — the failure mode where the tab opens
empty.

Sixteen of the twenty-seven tools return a file and carry a `presentationMeta`
path, so their result card offers **Open preview**; the rest return text, which
the conversation already renders. A CAD `.glb` opens in the same viewer as a
generated mesh, and a finished song plays without leaving the pane.

## 3D preview

`.glb` files registered by the plugin open in the right-Sidebar document preview
with an interactive viewer: orbit by dragging, wheel to zoom, auto-rotate, and
a triangle count. The viewer is implemented in the plugin — a small glTF-binary
reader plus a WebGL2 renderer (derivative-based flat shading, base-color texture
support) with no external libraries. It registers through
`ctx.documentPreviews` with `loading: 'bytes-complete'` and an `extension`-band
match on `.glb`, so it outranks the plain-text fallback and binary files are not
offered as text.

3D results in the conversation also render the same viewer inside the tool row
(and in the turn-tail card), with an **Open preview** button that opens the file
in the Sidebar pane. If WebGL2 is unavailable, both surfaces show the saved path
and a readable reason instead of failing silently.

## Background jobs and progress

Long device work does not block the conversation. `tiiny_image_to_3d`,
`tiiny_image_generate`, `tiiny_image_edit`, and `tiiny_speech` all run in the
background by default;
pass `background: false` to wait for the result in the tool call instead. Image jobs report stages (`preparing <model>` → `generating with
<model>` → `saving image`) while 3D reports device step counts with an ETA. The tool returns a job id at once; the work is
registered through the harness job registry (`ctx.jobs`), so it appears in the
session Jobs list with elapsed time, a stop control, and the completion notice
the harness already delivers to the agent.

The id a tool returns **is** the registry id (for example
`tiiny-41c15818bd7d404b`), so `job_output`, `job_kill`, the Jobs list, the
Wait-for-jobs view, and `tiiny_jobs` all name the same job; there is no second
job to poll. Its final read carries a one-line result
(`Audio saved [design, voice narrator-alto]: /path/file.wav`). Requests that can
be rejected without touching the device — an unknown preset name, a clone request
the firmware cannot serve — fail the tool call itself and never create a job.
A job that fails inside the work keeps the reason as its failure detail. A job
owned by a conversation stays registered while that conversation is live, even
after the tool call returns. Without a job registry the work still runs,
detached, and the mirror reports it.

Progress is device-driven, with a live ETA. The 3D pipeline reports its stage
and step counts (`shape 62% · (step 2879/2983) · ETA 1m 40s · stage 1/3`); the
ETA is extrapolated from the observed step rate.

`tiiny_jobs` lists this conversation's jobs (or one by id) with progress, ETA,
status, elapsed time and result path. Use it instead of `job_output` when an id
is uncertain: jobs live in the harness process, so a harness restart drops them
and an old id no longer resolves.

The 3D service is single-concurrency; a stage submitted while another runs
waits and reports that it is queued rather than failing.

The plugin also mirrors its jobs at `GET /tiiny/api/jobs?session=<id>` and the
client bundle renders a **Waiting on Tiiny** strip above the composer: the
active job's label, progress bar, and ETA, a details list with every running
and recently finished job, and a Stop button (`POST /tiiny/api/job/kill`, which
stops both the engine work and the registry job). Finished entries linger only
while their saved file exists (otherwise 30 s), so a burst of speech does not
fill the card. A background image job posts its finished image into the
conversation when it completes; a background speech job announces its saved
path in the completion notice instead.

### Speaking without a conversation

`tiiny_speech` is the same speech engine for callers that are not in a
conversation — a headless harness, a script, or a future automatic step that
speaks a notice or a before-answer line. It takes `voice=<saved name>`,
`preset=<name>`, or `describe=<words>`, runs through the identical job path
(the registry when one is mounted, detached otherwise), and writes into the
process working directory when no session working directory exists. TTS
runtimes are fast (a sentence is well under a few seconds), so a step that
always calls it as a background job is mostly overhead; call it with
`background: false` in that case.

## Vector & motion studio

Five host-side tools (no NPU) cover tracing, SVG authoring, and animation.
They need `potrace`, `librsvg` (`rsvg-convert`), `ffmpeg`, and ImageMagick on the
host; color tracing additionally needs `vtracer`. Without `vtracer`,
`media_trace` says so and suggests `mode: "mono"` instead of failing with a raw
spawn error.

- `media_trace` — color vectorization (`vtracer --preset poster`) or mono line
  art (`magick` threshold → `potrace`). Saves `.svg`, previews inline, and
  reports the SVG's own geometry alongside the preview raster.
- `media_svg_render` — accepts inline SVG **text** or a file, so the agent can
  author SVG and see it rasterized without a file round-trip.
- `media_svg_animate` — `tracks: [{id, easing, keys: [{t, x, y, rotate, scale,
  opacity}]}]` and `draw: [{id, from, to}]` for stroke draw-on. Emits a
  standards SMIL `.svg` plus a raster preview, because rsvg cannot render SMIL:
  the plugin samples its own keyframe interpolator per frame, rasterizes, and
  assembles with ffmpeg (palette GIF or H.264 MP4). Every referenced `id` is
  resolved before rendering: an unknown id is an error that names the ids the
  document does have, rather than a static animation that looks like success.
- `media_keyframes` — ordered raster/SVG keys with per-key holds and crossfades
  (`xfade`), optional sprite sheet. This is the path for drawn keyframe
  sequences and image-model generation frames.
- `media_assemble` — timeline of clips and stills with Ken Burns drift,
  crossfades, optional audio mux and burned-in subtitles. `ken_burns: true`
  synthesizes the drift inside `zoompan`, so a still holds for exactly its
  `duration` while the camera slowly pushes in.

Every tool rasterizes a preview and appends it to the conversation as a logged
image message, so you see the result inline; SVG/GIF/MP4 files remain in
`tiiny-media/` (or `save_path`).

## CAD: parametric parts on the host

`tiiny_cad` models real solid parts without touching the device: no NPU, no
queue, no model to load. It runs [Sculta](https://github.com/wrong-nebula/sculta),
a small Rust/WASM polyhedral kernel, on the same machine as the plugin.

Sculta is an **optional peer dependency**; without it the CAD tools say so and
everything else still works:

```sh
npm install sculta-3d
```

A part is a short pipe script — primitives, semantic selectors and strict CSG
booleans, with no vertex indices to get wrong:

```js
bracket = box(6, 4, 0.6)
  | mat("brushed_steel", color=(0.62, 0.67, 0.72), metallic=0.9, roughness=0.3)
  | cut(cyl(0.7, 1))
  | cut(cyl(0.32, 1), at=[(-2.2,-1.3,0), (-2.2,1.3,0), (2.2,-1.3,0), (2.2,1.3,0)])
```

That is [`docs/media/cad-demo.png`](docs/media/cad-demo.png) — a mounting bracket
with four bolt holes and a centre bore, modelled and exported to **GLB, STEP and
PNG in about 100 ms**:

```
OK [102.24ms] parts=1
- bracket: V=332 F=680 WT=ok NM=0 B=0 g=5 vol=12.715 size=[6.00,4.00,0.60]
  tags: back(2) bottom(176) front(2) left(2) right(2) side(320) top(176)
```

![CAD demo — a bracket in front, right, top and isometric views](docs/media/cad-demo.png)

| What | How |
| --- | --- |
| Export | `out: ['part.glb', 'part.step', 'part.stl', 'part.3mf', 'part.obj', 'part.svg', 'part.png']` — the extension picks the format |
| Report | Every call returns volume, bounding box, watertight status and face tags |
| Snapshots | `action: checkpoint \| undo \| rollback \| reset`, with labels |
| Inspect | `tiiny_cad_inspect part="bracket"` for planes, bores, symmetry and wall thickness; `lint: true` for the craftsmanship check with an assembly contact graph; `topic` for the pipe language reference |

The scene persists between calls in a conversation, so a model can refine one
part across turns.

### Showcase: game props

Two props modelled entirely in Sculta-Pipe — a leaf blade with a fuller, flared
gold quillons and a garnet pommel, and a kite shield with a domed boss, riveted
rim and a bottom spike. Source:
[`examples/fantasy-sword-and-shield.sculta`](examples/fantasy-sword-and-shield.sculta).

![Fantasy sword and shield, isometric render](docs/media/fantasy-props-hero.png)

```
- shield: V=2556 F=5124 WT=ok NM=0 B=0 g=4 vol=7244.312 size=[37.95,9.30,65.99]
- sword:  V=5097 F=10202 WT=ok NM=0 B=0 g=3 vol=1018.515 size=[27.15,10.84,100.50]
```

Both are watertight (`WT=ok`) with no non-manifold edges (`NM=0`), and the
assembly lint reports **0 findings** — every rivet, the boss ring and the bottom
spike are fused to the shield body rather than orbiting it. Exported as one
scene — [`fantasy-props.glb`](docs/media/fantasy-props.glb), two nodes, ten PBR
materials, ready to drop into an engine.

More renders: [sword · four views](docs/media/fantasy-sword.png) ·
[shield · four views](docs/media/fantasy-shield.png) ·
[both · four views](docs/media/fantasy-props.png). `test/cad.mjs` covers registration, evaluation, exports,
persistence, snapshots and the inspect reports — it skips cleanly where Sculta is
not installed, which is why the CI step is optional.

## Image to 3D

`tiiny_image_to_3d` drives the Hunyuan3D-2.1 staged task API on the model's
instance port. Before the geometry stages it runs mandatory pre-passes
(`preprocess: false` disables them):

1. **Contrast normalization** — grayscale mean/σ is measured; low-contrast
   inputs get `-auto-level` plus a sigmoidal contrast curve, and the long side
   is capped at 1024px.
2. **Subject isolation** — the device's own `background` stage (`return_mask`)
   produces an `image_no_bg.png` cutout with a mask; if that stage is
   unavailable the tool falls back to a local border flood-fill.
3. **Square matte** — the cutout is centered on a 1024×1024 white matte so the
   model sees a neutral, isolated subject.

The result notes report the measured contrast before/after and which isolation
path was used. Then: `shape` (image → mesh), `texture` (mesh + image →
material), `export` (mesh + material → painted GLB). Each stage is submitted as multipart
form-data with `input_refs` naming upstream `{task_id, artifact_id}` pairs,
polled to completion, and the exported `model/gltf-binary` artifact is
downloaded and saved under `tiiny-3d/` (or `save_path`). `quality` maps to the
device's `fast|balance|quality` tiers. The whole pipeline takes several
minutes; the tool reports the saved path and size.

Two safeguards keep conversations working:

- **Failure memory** — models whose image calls fail device-side (5xx) are
  remembered in `~/.local/tiiny/image-model-health.json` for 24 h and tried last
  in auto mode, so a broken model is not retried on every call. Expired entries
  are dropped (and the file rewritten or removed) on the next read, so a model
  that has since recovered returns to normal ranking. An explicit `model`
  argument always bypasses the memory.
- **Chat-model restore** — loading a big image model can evict the
  conversation's own chat model. After the image operation the plugin reloads
  it (unloading image models if the device stalls), so the next agent step
  still has its model.

## Conversation model switches

When you change the model of an open conversation to a Tiiny model (composer
model picker or `/model`), the plugin automatically tries to load that model on
the device through `POST /tiiny/api/ensure`:

- if the model is already loaded, nothing happens beyond a short confirmation;
- otherwise the device starts loading it and a floating notice shows progress
  until the model is running (the device may evict idle models itself, which
  the notice reports);
- if the load fails — for example not enough free NPU memory — the notice lists
  the currently loaded models with their NPU usage and lets you pick which ones
  to unload. **Unload & load** stops the selected models and retries the load in
  one step.

The first observation of a conversation only records a baseline, so opening a
session never triggers a load; only an actual model change does.

## Model provider

The Tiiny is registered in DSH as the custom OpenAI-compatible provider route
`tiiny` through `@deepseek-ai/dsh-llm-pi-ai`. The route uses
`apiKeyEnv: TIINY_API_KEY`, but the key is stored in the DSH credential store
(`~/.dsh/.credentials.yaml`) rather than in a service environment file.

The Tiiny Settings page can copy the current device auth key into that
credential reference. The key also works on the Tiiny's OpenAI-compatible
endpoint, so no second key or env file is needed. Edit the route's endpoint,
display name, models, and capability metadata from **Settings → Models →
Tiiny Pocket**.

## Defaults when you leave an argument out

Every tool works without optional arguments; this is what "omitted" means. Each
row is read from the code, not from memory.

| Tool | Omitted | Default |
| --- | --- | --- |
| `tiiny_image_generate` / `tiiny_image_edit` | `size` | Settings → Tiiny defaults for that model, else the model's own resolution |
| | `model` | a loaded image model, preferring one that fits beside your chat model |
| `tiiny_image_to_3d` / `tiiny_text_to_3d` | `quality` | Settings default, else the model's own profile |
| | `model` | a running image-to-3D model (TRELLIS.2 is 5× faster than Hunyuan3D) |
| `tiiny_text_to_video` | `width`/`height` | the model's canvas: LTX 768×512, Wan2.2 1280×704; a start frame forces 1344×768 |
| | `model` | LTX, or whichever video model fits beside your chat model |
| | `seconds` | 5 (the only duration the device declares) |
| `tiiny_speech` | `format` | `wav` (Settings default applies) |
| | `speed` | the model's own pace |
| `tiiny_transcribe` | `save_path`, `language` | no file written; the model detects language |
| `tiiny_embed` | `dimensions` | the model's native width (1024 for Qwen3-Embedding) |
| | `save_path` | `tiiny-embeddings/<timestamp>.json` |
| `tiiny_music` | `format` | `wav` |
| `tiiny_vectorize` | `save_path` | `tiiny-vector/<timestamp>.svg` |
| `tiiny_cad` | `unit` | metres; `view` = `quad`; `size` = 512 |
| `media_svg_render` | `width` | 1024 |
| `media_keyframes` | `width`, `fps`, `tween` | 512, 24, 0.5 s |
| `media_svg_animate` | `width`, `fps`, `tween` | 512, 24, 0.5 s |
| `media_assemble` | `width`, `height`, `fps`, `tween` | 1280×720, 30, 0.5 s |
| every long tool | `background` | `true` (a job id), except image tools while your chat model is loaded |

The full per-tool reference — every parameter, type, deadline and return field,
generated from the code — is [docs/TOOLS.md](docs/TOOLS.md).

## Creative mode

The plugin ships an agent preset, **Tiiny Creative** (`creative`), for sessions
where the point is making something rather than fixing something. Pick it from the
session's preset roster.

It changes three things:

**It asks about taste.** Mood, palette, lighting, framing, voice, pacing and
material are the user's decisions, not the agent's. The mode tells the agent to
offer two or three concrete options and ask which one — before spending on it, not
after producing something to be rejected.

**It prefers the device.** For anything visual or auditory it reaches for the
`tiiny_*` tools before any other approach: no hand-written SVG when
`tiiny_vectorize` or a render can make it, no describing an image it could
generate, no other plugin's media tools or online service when the Tiiny can do
the job. When the device genuinely cannot, it says so and explains the substitute.

**It spends wisely.** A still costs seconds, a 5-second video costs minutes and
most of the NPU, so it produces the smallest artifact that answers the question,
previews it, and asks before scaling up — one variable at a time, so you can see
what changed.

The preset carries the usual workspace tools (shell, file read/write/search, jobs,
questions, todos, `present`) plus this plugin, and compacts long sessions. It is
declared in this plugin's bundle patch, so installing the plugin is all it takes.

## Files, naming and the asset store

Every produced file is recorded in the workspace under `.tiiny-assets/`, and
default names say what they are.

**Names are semantic and stable.** `tiiny-image-2026-12-26T21-04-11-330Z.png`
became `brass-desk-lamp-green-shade-3f9a2c.png`: a prompt slug plus a short hash of
the model and parameters. Re-running the same prompt overwrites its own file
instead of adding another timestamp.

**Bytes are content-addressed.** `.tiiny-assets/blobs/<sha256>.<ext>` holds each
distinct file once, and `.tiiny-assets/<sha256>.json` holds the provenance: kind,
model, prompt, parameters, every path that used it, and the review decision. Two
identical renders cost one file.

**Files from before the store can be adopted.** Workspaces that already hold
hundreds of renders can be indexed without moving or duplicating anything:

```sh
tiiny_assets action=adopt                    # dry run: what is not indexed yet
tiiny_assets action=adopt dry_run=false      # link them
```

Adoption records where each file lives and what kind it is; the prompt is unknown,
which is the truth for files made before the store existed. Nothing is copied, so a
workspace of a thousand renders costs no extra disk.

**Nothing is invented twice.** The record is what makes curation possible:

```sh
tiiny_assets action=list                      # what is here, with status and age
tiiny_assets action=show id=3f9a2c            # provenance for one asset
tiiny_assets action=reject id=3f9a2c reason="shade is the wrong green"
tiiny_assets action=import id=3f9a2c path=assets/lamp.png
tiiny_assets action=prune older_than_days=7   # rejected assets only
```

A rejection **requires a reason**, and it is kept next to the asset — the next
generation can read *why* rather than guess, and `prune` only ever removes
rejected assets. An imported asset must be approved first.

Generating still writes into the workspace immediately (`auto`), because the
common loop — image → 3D → video — should not need a click per step. Curation is
post-hoc: reject what is wrong, keep the reason, prune what is stale. The store is
per workspace, so a project is self-contained and portable.

## Benchmarks

Measured on the device, with the models actually installed — see
[docs/BENCHMARKS.md](docs/BENCHMARKS.md) for the full tables and method.

| Model | Size | Measured |
| --- | --- | --- |
| `Qwen4-35B-A3B` | 36.6 GiB | **31.6 tok/s**, first token in 61 ms |
| `Z-Image-Turbo` | 9.5 GiB | **30.5 s** per 1024² image |
| `Qwen-Image-2.1` | 14.5 GiB | 124 s per 1024² image |
| `supertonic-3` | 0.2 GiB | **57.7 chars/s** of speech |
| `Qwen3-ASR-1.7B` | 5.8 GiB | **15.7× realtime** transcription |
| `Qwen3-Embedding-0.6B` | 0.9 GiB | **20.5 texts/s** |

```sh
npm run bench -- --tier chat      # text models
npm run bench -- --tier small     # embeddings, ASR, TTS
npm run bench -- --tier image     # image models
npm run bench -- --all            # everything, including slow video
```

Each run writes `bench/bench-<utc>.json` so numbers can be compared over time and
across firmware updates.

## Tools

| Tool | What it does |
| --- | --- |
| `tiiny_status` | NPU utilization, loaded models, CPU/RAM, hardware health |
| `tiiny_models` | List installed, store, or running models |
| `tiiny_load` | Load a downloaded model into NPU memory |
| `tiiny_unload` | Unload one model, or `model: "all"` |
| `tiiny_cad` | Model a 3D part locally with Sculta-Pipe, export `.glb/.step/.3mf/.stl/.obj/.svg/.png`, and snapshot with `action` |
| `tiiny_cad_inspect` | Scene invariants, one part's geometric features, the craftsmanship lint, or the language reference |
| `tiiny_speech` | Speak in a saved voice, a preset, or with a style instruction |
| `tiiny_speech_voices` | Speech models, modes, presets, languages, saved voices |
| `tiiny_wifi` | Wi-Fi status / on / off / disconnect |
| `tiiny_image_generate` | Draw an image on the device's image models |
| `tiiny_image_edit` | Modify an existing image with an edit-capable model |
| `tiiny_image_to_3d` | Image → textured GLB mesh via Hunyuan3D-2.1 (shape → texture → export) |
| `tiiny_text_to_3d` | Prompt → textured GLB, by rendering the prompt first (this device has no text-to-3D model) |
| `tiiny_text_to_video` | Prompt (+ optional start frame) → 5 s `.mp4`. **Recommends `Lightricks/LTX-2.5-distilled`** — 139 s text-only, 480 s conditioned at 1344x768. A start frame forces 1344x768 and durations other than 5 s are refused; see [docs/VIDEO-NOTES.md](docs/VIDEO-NOTES.md) |
| `tiiny_music` | A song from a caption and lyrics (`/v1/music/generate/wav`) — verified: 8.4 MB of audio in 75 s |
| `media_trace` | Raster → clean SVG (color via vtracer, mono via potrace) |
| `media_svg_render` | Inline SVG text or `.svg` file → PNG at any width |
| `media_svg_animate` | Per-element keyframe tracks + draw-on → animated SVG **and** GIF/MP4 |
| `media_keyframes` | Ordered keyframe images → crossfaded GIF/MP4 (+ sprite sheet) |
| `media_assemble` | Clips/stills → MP4 with Ken Burns, crossfades, audio, subtitles |

## Configuration

By default the plugin reads the device address and auth key from
`~/.local/tiiny/config.json`, which the Tiiny CLI maintains. Override them in a
profile patch when needed:

```yaml
- id: tiiny
  name: dsh-tiiny
  config:
    deviceAddress: 192.168.86.3
    authKey: <key>
    timeoutMs: 15000
```

Environment fallbacks: `TIINY_DEVICE_ADDRESS`, `TIINY_AUTH_KEY`.
Tool defaults are editable in **Settings → Tiiny defaults**, which writes this
same plugin config through the DSH config editor (no restart). For reference, the
config shape is:

```yaml
- id: tiiny
  name: dsh-tiiny
  config:
    imageDefaults:            # per image model; omitted = the model's own default
      Viggle/Qwen-Image-2.1-viggle-turbo: 2048x2048
      Tongyi-MAI/Z-Image-Turbo: 512x512
    threeD:
      quality: balance        # fast | balance | quality
      preprocess: true
    speech:
      format: wav             # wav | mp3 | flac | ogg
      speed: null             # null = the model's natural pace
```

Saved voices live in the session workspace's `tiiny-voices/` folder by default.
Set `voicesDir` in the plugin config (or `TIINY_VOICES_DIR`) to share one
library across conversations, for example a user-wide `~/.local/tiiny/voices`.
Under the harness file sandbox the rest of `~/.local` is read-only, so a
user-wide library must exist before the plugin writes to it:

```yaml
- id: tiiny
  name: dsh-tiiny
  config:
    voicesDir: /home/you/.local/tiiny/voices
```

## Install

From a local checkout (the plugin is linked, so edits apply on restart):

```sh
dsh plugin --profile web add ./dsh-tiiny-plugin
```

Or from the repository once published: `dsh plugin --profile web add github:<owner>/dsh-tiiny`.
After installing, reload the web page so the **Tiiny** Settings section and the
conversation tool views register.

Recent changes are in [CHANGELOG.md](CHANGELOG.md); the per-tool reference is
[docs/TOOLS.md](docs/TOOLS.md), generated from the tools themselves.

Coding against the device directly? [docs/API.md](docs/API.md) maps the three
Tiiny APIs (management, hub, per-model instance ports), which modality works on
which, and the traps — including that image generation returns 500 through the
hub on firmware 0.1.62.

Runtime requirements: DSH 0.2.x, the Tiiny CLI at `~/.local/tiiny` (for Wi-Fi
and download operations), and `ffmpeg`/`ffprobe` on the host for audio duration
and reference preparation. The vector/motion tools additionally need `potrace`,
`librsvg`, ImageMagick, and optionally `vtracer`.

## Contributing

- Node 20+; no build step. `npm run lint` syntax-checks both bundles.
- **End-to-end tests** live in [`scripts/e2e/`](scripts/e2e/README.md): a
  ~3 minute script (`short.md`) for every change and a 30–90 minute one
  (`long.md`) for overnight runs. Both end with
  `scripts/e2e/assert.sh <workspace>`, which checks files, durations, dimensions,
  GLB magic bytes, refusal behaviour and NPU restoration directly rather than
  trusting the agent's own verdict.
- CI (`.github/workflows/ci.yml`) runs on a machine with **no Tiiny attached**: lint, the route smoke test (which accepts a clean 503 from the two device routes when none answers), and the device-free drift check.
- `npm run check` runs everything CI runs: bundle syntax, the route smoke test
  (`test/routes.mjs` — every endpoint with the method it needs and one it should
  reject), the CAD tool test (`test/cad.mjs` — registration, export magic bytes,
  strict rollback, snapshots, and the inspect reports), and the offline shape
  check.
- **After a firmware update**, run `npm run drift`. It re-checks the behaviour
  recorded in `test/drift-baseline.json` against the device and prints which
  claims changed; update `docs/API.md` and the baseline to match. CI runs the
  device-free subset (`npm run drift:offline`).
- UI changes: `npm i --no-save react@18.3.1 react-dom@18.3.1` then
  `node test/render-client.mjs ModelGrid --data live --shot out.png` renders a
  component with real React and, when a headless Chromium is present, writes a
  screenshot. `test/` is not published (`files` excludes it).
- `index.js` is the Host plugin (tools plus the `/tiiny/api/*` routes the client
  calls); `lib/client.js` is the browser bundle registered through `dsh.client`.
- Keep behavior verified against a real device before documenting it. The
  speech API's quirks (explicit `model` on the hub, per-instance ports,
  reference clips rejected) are recorded in the code comments and the
  [changelog](CHANGELOG.md).
- `tiiny-voices/` is ignored: voices are personal data, not source.

## Notes

- Uses the device's local management API (`/api/v1/...`) directly.
- Wi-Fi joining is interactive in the Tiiny CLI, so `tiiny_wifi` only covers
  status, on/off, and disconnect. Run `tiiny wifi connect` in a terminal to
  join a new network.
- Firmware upgrades go through Tiiny's cloud service; use `tiiny upgrade`.

## License

MIT — see [LICENSE](LICENSE). Voice samples you generate belong to you; do not
commit `tiiny-voices/` (it is ignored by default). Tiiny hardware and model
weights are subject to their own terms.

The optional `sculta-3d` peer dependency is **GPL-3.0-or-later**, licensed by its
own authors. It is installed separately from this package, is not part of it, and
this plugin's MIT license does not extend to it.
