# The Tiiny API, from a client's point of view

If you have only coded against text models, a Tiiny Pocket looks confusing at
first: the same box speaks **three different APIs**, and only one of them is
uniform. This document maps all three, says which one to use for what, and
records what has actually been verified on a device rather than what the
marketing or the schema suggests.

Everything here was tested against a Tiiny Pocket running service version
**0.1.62** (firmware `v1.1.3.9-20261123.181725`). Dates are when it was checked.

**Firmware moves.** The claims in this document are executable:
`test/drift-baseline.json` holds each one, and `npm run drift` re-checks them
against a connected device, printing `ok` or `DRIFT` per claim together with the
device's current version. Run it after any firmware update; anything marked
`DRIFT`, or a `NOTE` on an otherwise-fine row, is what changed. `npm run
drift:offline` checks the plugin's own request shapes without a device and runs
in CI.

---

## The three layers

```
                       ┌──────────────────────────────────────────┐
   your client ───────►│ 1. Management API   :80  /api/v1/...     │  uniform
                       │    model lifecycle, storage, upgrade     │  for every
                       └──────────────────────────────────────────┘  model type
                       ┌──────────────────────────────────────────┐
                       │ 2. Hub API   :80  Host: openai.api.tiiny │  one OpenAI
                       │    /v1/chat, /v1/audio, /v1/images        │  facade
                       └──────────────────────────────────────────┘
                       ┌──────────────────────────────────────────┐
                       │ 3. Instance ports   :9085, :9092, ...    │  one server
                       │    each running model's own protocol     │  per model
                       └──────────────────────────────────────────┘
```

### 1. Management API — uniform

Every model, whatever its type, is lifecycled the same way. This is the one
surface you can write once.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/models/` | installed models (id, type, size, `status`, `supported`) |
| `GET` | `/api/v1/models/online_models` | the store catalogue |
| `GET` | `/api/v1/models/running` | running + pending + each instance's `port` |
| `GET` | `/api/v1/models/npu/status` | `npu_used`, `npu_available`, per-model `npu_usage` |
| `POST` | `/api/v1/models/<id>/start` | load a downloaded model (async) |
| `POST` | `/api/v1/models/<id>/stop` | unload it |
| `POST` | `/api/v1/models/unload_all` | unload everything |
| `GET` | `/api/v1/models/storage` | per-model disk breakdown |

Notes that cost us time:

- `start` is **asynchronous**. It returns `{"message": "start loading …"}` and the
  model appears as `pending`, then `running` with a port. Poll `/models/running`.
- A model record's `status` is `downloaded` or `running` — **not** "downloaded but
  not usable". Twelve installed models all report `downloaded`.
- Several **variants can share one catalogue id** (voice design, voice clone,
  preset). The variant is distinguishable only by the `supported` list or the
  instance's own `/v1/models`, not by the id.
- `storage` reports weights and runtime (container) overhead separately. On this
  device weights dominate: ~212 GiB of 216 GiB.

### 2. Hub API — a facade that only covers part of the surface

Route requests to the management port with `Host: openai.api.tiiny`. The hub
lists what is running and tries to present each one as an OpenAI endpoint.

`GET /v1/models` (hub) returns the running models with `capabilities`
(`main`, `image`, `voice`, …), `type`, `supports_tts`, and
`openai_compatible_models` aliases.

**Verified status by modality (2026-12-11, 0.1.62):**

| Modality | Hub endpoint | Status |
| --- | --- | --- |
| Chat / text + image | `/v1/chat/completions` | ✅ works (`200`) |
| Speech, presets | `/v1/audio/speech` | ✅ works for a loaded preset model |
| Speech, voice design | `/v1/audio/speech` + `instructions` | ✅ works when a design model is loaded; needs explicit `model` |
| Speech, voice clone | `/v1/audio/speech` + a reference clip | ❌ firmware rejects reference audio (`Unsupported speaker` / `custom_voice is not supported`) |
| Image generation | `/v1/images/generations` | ❌ `500 internal_error` even with a loaded, listed model and a valid prompt |
| Image edit | `/v1/images/edits` | ⚠️ exists and validates input (`at least one image is required`) but generation through the hub was not completed |
| 3D (Hunyuan3D) | `/v1/3d/tasks` + `/v1/3d/tasks/<id>` | ✅ staged tasks through the hub; artifacts at `/v1/3d/tasks/<id>/artifacts/<aid>` under `result.output.artifacts[]` |
| Video | `/v1/videos` + `/v1/videos/<id>` | ✅ verified end to end (LTX-2.5-distilled: **139 s** at 768x512; MP4 at `/content`) |
| Music | — | ❌ no hub route, nothing on the agents service, instance port refused where tested |
| ASR | `/v1/audio/transcriptions` | not exercised by this plugin |

**Rules the hub enforces, learned the hard way:**

- The hub serves **only loaded models**. Any other id answers
  `404 "«id» is not loaded."`.
- It requires an explicit `model` field (`400 "model field is required"`).
- It accepts the **catalogue id** (`Viggle/Qwen-Image-2.1-viggle-turbo`).
  An instance port, by contrast, wants that instance's **runtime id** from its
  own `/v1/models` (`model_config.id`).
- It does not route image generation correctly on this firmware. Practical
  consequence: **do not build image support on the hub** — go to the instance.

### 3. Instance ports — one server per model

Each running model listens on its own port. The protocols are genuinely
different:

| Runtime family | Example | Request shape |
| --- | --- | --- |
| llama.cpp-family chat | `orcarouter/Qwen4-35B-A3B-Uncensored` | OpenAI chat; qwen templates return `reasoning_content` separately — a small `max_tokens` yields **empty `content`** |
| Speech | `Supertone/supertonic-3` | `{ model, input, voice, instructions?, speed?, response_format? }` → raw audio bytes + `X-Audio-Format` |
| Image | `Tongyi-MAI/Z-Image-Turbo` | `/v1/images/generations`; sizes are model-documented (Z-Image 512×512 native, Qwen-Image 2048×2048 recommended) |
| 3D | `Tencent/Hunyuan3d-2.1` | **staged tasks**: `POST /v1/tasks` (multipart: `stage`, `params`, `input_refs`, file) → poll `/v1/tasks/<id>` → `GET /v1/tasks/<id>/artifacts/<aid>` |
| ASR | `Qwen/Qwen3-ASR-1.7B` | `/v1/audio/transcriptions` (OpenAI Whisper shape) |

**3D also runs through the hub, and validates its stages.** `POST /v1/3d/tasks`
takes multipart form data (`stage`, `params` as JSON, `input_refs` as JSON, and
the input file), answers with `{data: {task_id}}`, and `GET /v1/3d/tasks/<id>`
reports `status`, `progress`, and a `message` with the live step
(`Shape diffusion step 43/50`, `Volume decoding step 244/887`). Stages and their
allowed inputs/params, learned from the device's own validation errors:

| Stage | Input | Params |
| --- | --- | --- |
| `background` | image | `return_mask` |
| `shape` | image | `auto_smooth_angle`, `guidance_scale`, `mc_level`, `merge_vertices`, `runtime_profile`, `shade_type`, `step` |
| `texture` | image (+ mesh ref) | `export`, `export_options`, `guidance_scale`, `paint_step` |
| `simplify` / `render` | mesh | — |
| `export` | `material_artifact`, `mesh_glb`, `projection_bundle`, `projection_image` | — |

Two traps: **params are per stage** (`runtime_profile` on `texture` is a 400), and
the service runs **one task at a time** (`SERVER_BUSY` otherwise). A shape task
takes about 15 minutes on this device, most of it volume decoding.

### The pipeline is model-specific too

Every model names its stage parameters and its input references differently, and
the device only tells you what is wrong one field at a time. Measured between the
two installed image-to-3D models:

| | `hunyuan3d` | `trellis2` |
| --- | --- | --- |
| shape params | `runtime_profile` | `shape_steps`, `sparse_steps`, `pipeline_type` |
| texture inputs | image + `mesh` | `shape_artifact` only — **the image is rejected** |
| texture params | `paint_step`, `guidance_scale`, `export` | — |
| export inputs | `material_artifact` + `mesh_glb` | `material_artifact` + **`shape_artifact`** |
| stages | background, shape, simplify, render, texture, export | background, shape, simplify, texture, export |
| shape artifact | `shape` (GLB) | `shape` (zip) + `shape_preview` (GLB) |

The device states the requirement in its own errors: `Unsupported inputs for
trellis2/texture: ['image']; allowed=[…]`, `Missing stage input 'shape_artifact'`,
`Unknown input reference field: mesh`. Submitting a stage with no inputs at all is
the cheapest probe for what it needs — it answers `Missing stage input '<name>'`.

The plugin therefore tries params and reference names in order and adapts, rather
than hard-coding one vendor's dialect. `TIINY_DEBUG_3D=1` logs every submission.

Measured end to end on the same 512² input: **Hunyuan3D ≈ 15 min**, **TRELLIS.2
≈ 105 s** for a textured GLB (8 MB, 68,778 vertices).

## Capability map: what is actually reachable

The official reference is <https://dev.tiiny.ai> — its pages are served from
`/docs-data.js`, which is readable markdown if you want the whole thing offline.
It documents native endpoints this plugin spent two releases calling "unreachable"
because their paths are not the ones the OpenAI-shaped surface suggests.

| Capability | Endpoint | Call shape |
| --- | --- | --- |
| `chat` | `/v1/chat/completions` | `messages`, `thinking_enabled`, `reasoning_effort` |
| images | `/v1/images/generations` | `prompt`, `size` |
| edits | `/v1/images/edits` | multipart `image` + `prompt` |
| speech | `/v1/audio/speech` | `input` + (`voice` preset or `instructions`) |
| transcriptions | `/v1/audio/transcriptions` | multipart `file` |
| **native ASR** | `/v1/asr/recognize`, `WS /v1/asr/listen` | hotwords, streaming |
| embeddings | `/v1/embeddings` | `input`, `dimensions?` |
| rerank | `/v1/rerank` | `query` + `documents` |
| videos | `/v1/videos` (+ `/video/generate` for streaming) | `prompt`, model canvas, 5 s |
| 3D | `/v1/3d/tasks` | multipart `stage` + image, per-model params |
| ocr | `/v1/ocr`, `/v1/ocr/layout` | image URL or base64 |
| **music** | **`/v1/music/generate/{wav,mp3}`** | `{model, config: {caption, lyrics}}` → audio bytes |
| **svg** | **`/v1/svg/vectorize`** | multipart `image` → SVG (409 while busy) |
| **classification** | **`/v1/systemone`** | `{model, state, questions}` → answers + probabilities |

The lesson worth keeping: `/v1/music` answers "No model serving music is loaded"
even with a music model running, because the real path is
`/v1/music/generate/wav`. A 404-shaped error from a guessed path is not evidence
that the capability is missing — check the official reference first.

`tiiny_capabilities` answers this for the live device, per installed model, and
names the path for each.

**Unlimited-SVG is its own thing**: it turns an image into vector shapes, so it is
categorised as `Image-Text-to-Text` but supports neither chat nor vision. Call
`/v1/svg/vectorize`, never chat.

**Video is a job queue, and it is slow.****Video is a job queue, and it is slow.** `POST /v1/videos {prompt, model?}` answers
`{id: "video_…", object: "video", model, status: "queued", progress, created_at,
completed_at, expires_at, size, seconds, frames, fps, error, usage}`;
`GET /v1/videos/<id>` reports `status` (`queued` → `in_progress` → `completed`) and
`progress` 0-100. On this device one clip took roughly **90 minutes** at 25%
after 24 minutes, with the model pinned at 49% NPU and `active_request_count: 1`.
Plan for a long job, not a request. `GET /v1/videos` lists jobs.

**Video models differ in speed by more than 7x, and in which fields they accept.**
Measured on firmware 0.1.62, both rendering 5 s with audio:

| Model | Resolution | Render | NPU | Request fields |
| --- | --- | --- | --- | --- |
| `Lightricks/LTX-2.5-distilled` (22B) | 768x512 | **139 s** | 46% | `width`, `height` **required**, plus `seconds`, `fps` |
| `Lightricks/LTX-2.5-distilled` (22B) | 1344x768 | **480 s** | 46% | same |
| `lightx2v/MiniMax-H3-Turbo` (33B) | 1344x768 | **3603 s** | 49% | ignores `width`/`height`, renders about 5 s regardless |

**A start frame is the multipart field `input_reference`, and only works at
1344x768.** `image` is rejected (`unexpected file field 'image'`). Conditioning on
the 768x512 canvas fails after ~25 minutes with `ERR_KERNEL(11)` on the `hmm`
submodel, while the identical request at 1344x768 completes in ~480 s. Duration is
fixed at 5 s / 121 frames / 24 fps; other lengths fail with
`LTX frame count is not declared for this canvas`. Details and measurements:
[VIDEO-NOTES.md](VIDEO-NOTES.md).

LTX is the practical choice — 7.5x faster at the same resolution, and it loads in
11 s. The plugin therefore ranks it first: `tiiny_text_to_video` without a `model`
selects LTX-2.5-distilled, loading it if needed, and defaults `width`/`height` to
768x512 because LTX rejects a request without them. MiniMax remains in the
preference list behind it, so a device that still has it installed can use it but
gets a note about the speed difference. **Prompt style decides quality**: "a single red apple on a white table"
produced an unrelated scene (a man holding an apple), while "Close-up product
photograph of one red apple resting on an empty white tabletop, plain white
background, soft studio lighting, static camera, no people" produced exactly that.
Describe subject, framing, lighting and camera movement.

**The video model needs headroom beyond its reported share.** MiniMax-H3-Turbo
reports 49% NPU, but a run with only 3% free failed at 15% with
`load hmm model failed: UNINITIALIZED(1)` — it loads an extra submodel mid-render.
Unload other models first; a run that succeeded had the device nearly to itself.

**Failed jobs persist and can be deleted.** A failed video stays in
`GET /v1/videos` with `error: {code, message}`, and `DELETE /v1/videos/<id>`
answers `{"object": "video.deleted", "deleted": true}` — use it to clear a stuck
job instead of waiting out its expiry.

**Unknown fields are ignored** by `POST /v1/videos`: a request carrying an invented
key is queued rather than rejected, so there is no probe-by-error way to learn
the accepted parameters, and no way to make a clip shorter or smaller — the
output is fixed at about 5 seconds, 1344x768, 24fps.

**Retrieving a finished video works — read it promptly.** A completed job serves
its file at `GET /v1/videos/<id>/content`: a real run returned a **5,961,942-byte
MP4** (h264 1344x768 24fps + AAC, 5.2s), fetched both at completion and again four
minutes later. One earlier completed job answered `video_not_found` a couple of
minutes after finishing, so treat the window as short and best-effort rather than
the hour `expires_at` advertises: poll often and grab the bytes as soon as
`status` is `completed`. `DELETE /v1/videos/<id>` clears a job; failed jobs stay
listed with their error.

**There is no text-to-3D model.** All four 3D models in the store take an image.
Text-to-3D is therefore a composition: render the prompt with an image model,
then run the mesh stages — which is what `tiiny_text_to_3d` does.

**Speech must go through the hub, not the instance port.** On 0.1.62 the voice
design instance refused connections on its own port while the same request
succeeded through the hub with an explicit `model`. Serve speech from the hub;
treat the instance port as a fallback.

**The hub IS the right first choice for speech.** Reasoning from the image case
(where the hub 500s) to speech gets this backwards.

**Instance ports are not always reachable from every network path.** Through
USB-C in our environment, ports above the management port accepted TCP but never
answered HTTP, while the management port on `:80` worked. If an instance port
times out where `/api/v1/...` succeeds, the management API is fine and the
instance is not reachable from where you are, not broken.

---

## Which layer should you use?

1. **Lifecycle** (load, unload, list, status): management API. Always.
2. **Chat**: the hub. It is the one endpoint that behaves like a normal OpenAI
   server for text and image input.
3. **Speech**: the hub, with an explicit `model` naming a **loaded** TTS model.
   Do not expect reference-clip cloning on this firmware.
4. **Image**: the image model's **instance port**. The hub returns 500.
5. **3D**: the instance port's task API. Nothing else exposes it.
6. **Anything else**: read the instance's `/v1/models` for its own
   `model_config` (`type`, `support_instruct`, `support_speed`, `max_speakers`)
   before writing a request. That document is the per-model contract.

## What each modality needs from you

| Modality | Needs a loaded model | Model-specific fields to read first |
| --- | --- | --- |
| Chat | yes | `reasoning` (needs token budget), image input if `Image-Text-to-Text` |
| Speech | yes | `supported` (`Voice Design` / `Custom Voice` / `Voice Clone`), `support_speed` |
| Image | yes | document's recommended `size`, `supported` (`Image Editing`) |
| 3D | yes | staged task names: `shape` → `texture` → `export` |
| ASR | yes | audio format accepted |

## Mistakes we made, so you do not have to

- Treating the hub as complete. It is not; images 500 and cloning is absent.
- Assuming a model id identifies a variant. In the Qwen3-TTS family it does not.
- Reading a model's `status` as "usable". It means downloaded.
- Sending a small `max_tokens` to a reasoning chat model and concluding the model
  was broken — it was still thinking.
- Assuming all instance ports answer from every network path.
