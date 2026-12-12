# Tiiny video: verified findings

Observed on hardware, not inferred. Firmware 0.1.62, device at
`172.26.63.77:80`. A project agent drove `POST /v1/videos` by hand and reported
these; the ones marked **re-checked** were reproduced while fixing the plugin.

## Routing and auth

```
Host: openai.api.tiiny     # required vhost; curl and node http can set it
Authorization: Bearer <authKey>    # ~/.local/tiiny/config.json → account.authKey
port 80                    # not 8080/8000
```

## The start frame is `input_reference`

**Re-checked.** This is what makes shot-to-shot consistency possible: the model
conditions on a supplied frame.

```bash
-F "input_reference=@keyframe.png;type=image/png"
```

`image` is rejected outright — `{"error":{"message":"unexpected file field 'image'"}}`
— so a request that names it silently produces an unconditioned clip, or fails.
The frame is resized to the canvas: a 640x480 keyframe arrives as 1344x768.

## Conditioning only works on the 1344x768 canvas

**Re-checked.**

| Canvas | Conditioning | Result |
| --- | --- | --- |
| 768x512 | text-only | OK, ~135 s |
| 768x512 | `input_reference` | **fails** — `ERR_KERNEL(11)` on the `hmm` submodel after ~25 min |
| 1344x768 | `input_reference` | OK, ~480–495 s |

The 768x512 canvas accepts the frame, runs for 25 minutes, then dies on a kernel
fault. Worse, its progress sits at 0% the whole time — so a long 0% on a
conditioned job is a symptom, not coarseness.

The plugin now defaults a conditioned render to 1344x768 and refuses 768x512 with
a start frame, so this cannot be triggered by accident.

## Duration is fixed at 5 s

**Re-checked.** The device declares one canvas per size: **5 s, 121 frames,
24 fps**. Other lengths are accepted at submit and then fail the job with
`LTX frame count is not declared for this canvas`. The plugin refuses any other
`seconds` before queueing, and points at the edit for pacing.

## The device needs to itself

Video holds ~46–49% of the NPU and, for conditioned renders, loads a second `hmm`
submodel. Unload everything else and render all clips back to back in one session
rather than switching models per shot.

## Job lifecycle

- `POST /v1/videos` → `{id: "video_…", status: "queued"}`
- `GET /v1/videos/<id>` → `queued` → `in_progress` → `completed`, `progress` 0–100
- `GET /v1/videos/<id>/content` → the MP4 bytes, **short and best-effort window**
- `DELETE /v1/videos/<id>` → clears a stuck or failed job
- Failed jobs persist in `GET /v1/videos` and do not block the queue

Fetch the bytes the moment `status` is `completed`. One earlier finished job
answered `video_not_found` minutes later.

Output: h264 or AV1 + AAC, 24 fps, ~5.08 s.

## Music: no route on this device

`m-a-p/YuE2-3B` is installed but serves nothing reachable: `/v1/audio/generations`,
`/v1/audio/music`, `/v1/music/generations` and `/v1/audio/speech` all refuse on
the instance port, through the hub. Treat music generation as unavailable, and
score with:

1. **Diegetic sound only** — breath, cloth, water, the beam; often better than a
   score for tight work.
2. **A synthesised drone** with ffmpeg — two detuned sines (43 Hz and 61.5 Hz, so
   they beat) plus brown noise low-passed at 170 Hz, faded in over 4 s and out
   over 4.5 s. Tension without melody.

Speech is a separate route on the management port and is unaffected by this.
