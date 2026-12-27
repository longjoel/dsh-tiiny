# Tiiny Pocket benchmarks

Measured on the device itself, not estimated: **firmware 0.1.64**, 19 models
installed (228 GiB). Every timing comes from the wall clock of the process that
made the request; token counts come from the API's own `usage` block; load times
are measured from `POST /start` until the instance reports `running`.

Reproduce with `npm run bench -- --tier <chat|small|image|heavy>`; each run writes
`bench/bench-<utc>.json` and prints a markdown table.

## Text models

Prompt: "Explain in about 150 words how a bicycle gear train turns pedalling into
forward motion." Best of two runs, after a warm-up request that pays the kernel
warm-up cost. Decode rate excludes the first-token period.

| Model | Size | Load | First token | Decode |
| --- | --- | --- | --- | --- |
| `Qwen/Qwen4-35B-A3B` | 36.6 GiB | 9.8 s | **61 ms** | **31.6 tok/s** |
| `orcarouter/Qwen4-35B-A3B-Uncensored` | 36.8 GiB | 9.6 s | 309 ms | **33.0 tok/s** |
| `google/gemma-4-26B-A4B-it` | 12.9 GiB | 10.4 s | 375 ms | 28.1 tok/s |
| `baidu/Unlimited-SVG` | 3.2 GiB | 3.2 s | — | not a text model: it converts images to SVG, and its capability has no hub adapter |

A 35B mixture-of-experts model at ~32 tok/s on a 48 GiB NPU, and a 13 GiB model at
28 tok/s: on this device, **model size barely predicts speed**. The larger models
are MoE with few active parameters, and they also load fastest.

## Images

1024×1024, one image per model, prompt held constant.

| Model | Size | Seconds per image |
| --- | --- | --- |
| `Tongyi-MAI/Z-Image-Turbo` | 9.5 GiB | **30.5 s** / 32.7 s |
| `Viggle/Qwen-Image-2.1-viggle-turbo` | 14.6 GiB | **44.1 s** / 46.0 s |
| `Qwen/Qwen-Image-2.1` | 14.5 GiB | **124 s** / 127.0 s |
| `abenzerps/Qwen-Image-2.1-Uncensored-Quantized` | 14.5 GiB | **196.5 s** / 251.0 s |

Two figures where it was run twice: run-to-run spread is 10–25%, so treat these as
"about", not exact. Load times were ~1.7 s for every image model — the weights stay
in page cache, which is why swapping between them is cheap.

## Speech

| Model | Size | Load | Throughput |
| --- | --- | --- | --- |
| `Supertone/supertonic-3` (preset voice `F1`) | 0.2 GiB | 2.7 s | **57.7 chars/s** |
| `Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign` (`instructions=`) | 3.2 GiB | 5.7 s | 12.9 chars/s |
| `Qwen/Qwen3-ASR-1.7B` (transcription) | 5.8 GiB | 4.7 s | **15.7× realtime** |

The 0.2 GiB preset model is ~4.5× faster than the 3.2 GiB design model for the same
line. Voice control differs per model: presets take a speaker name, design models
take a description and no speaker — asking for the wrong one returns
`Unsupported speaker`.

## Embeddings and classification

| Model | Size | Load | Throughput |
| --- | --- | --- | --- |
| `Qwen/Qwen3-Embedding-0.6B` | 0.9 GiB | 2.2 s | **20.5 texts/s** (1024-d) |
| `vllm-sr/d3-lite` | 1.1 GiB | 2.7 s | *not exposed*: capability `systemone`, no hub adapter |

## 3D and video

Measured end to end on the same 512² input / 5 s clip:

| Model | Size | Measured |
| --- | --- | --- |
| `microsoft/TRELLIS.2-4B` (image→3D) | 9.6 GiB | **105 s** → 8 MB textured GLB, 68,778 vertices |
| `Tencent/Hunyuan3d-2.1` (image→3D) | 10.2 GiB | **543 s** → 11.2 MB painted GLB |
| `Wan-AI/Wan2.2-TI2V-5B-Turbo` (video) | 11.2 GiB | **291 s** at 1280×704 (its only canvas) |
| `Lightricks/LTX-2.5-distilled` (video) | 33.4 GiB | **139 s** at 768×512, **480 s** at 1344×768 |

Two things follow for offline use, where the chat model must stay resident:

- **TRELLIS is five times faster than Hunyuan3D** for image→3D and is now the
  better default.
- **Wan2.2 costs 32% NPU against LTX's 46%.** A 48% chat model plus Wan fits
  (80%); plus LTX it does not (94%). So when a conversation is running, Wan is the
  video model that can render without evicting the agent's own model — and it is
  faster than LTX at the higher resolution (291 s at 1280×704 vs 480 s at 1344×768).

## Not benchmarked here

- **Music**: never completed on this firmware — `/v1/music` exists on 0.1.64 but
  answers "no model serving music" with a model loaded, and `ACE-Music-V1-Flash`
  cannot launch (`status: error`). Nothing to measure yet.
- **Rerank / OCR**: the hub adapts both, but no such model is installed.
- **Music**: never completed on this firmware — `/v1/music` exists on 0.1.64 but
  answers "no model serving music" with a model loaded, and `ACE-Music-V1-Flash`
  cannot launch (`status: error`). Nothing to measure yet.

## Method, and what these numbers are not

- The device was idle before each suite and models were unloaded between runs, so
  load times are not measured against a warm instance by accident.
- Single runs for most cells; where a number was run twice both are shown. On a
  shared device, treat ±20% as noise.
- Decode rate is `(completion_tokens − 1) / (total − time_to_first_token)`, which
  is comparable across models with different prompt lengths but ignores prefill.
- These are firmware-specific. Re-run after an update rather than trusting the
  table: `npm run bench -- --all`.
