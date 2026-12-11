# Long test — 30 to 90 minutes, safe to leave overnight

Paste this whole block as one message in an **empty** workspace. It is written to
survive interruption and to be re-run. Print one line per step as
`STEP n: PASS|FAIL|SKIP — <what you observed>`, and write `e2e-lab/PROGRESS.txt`
after every step with `last_step=<n>` plus a one-line note, so a restarted run
can resume.

**Ground rules — these are part of the test.**

- Never pass `force: true` to any speech call. If a model you need is not
  loaded, record the refusal and move on.
- Never unload a model you did not load yourself in step 1.
- Prefer `background: false` for steps where you need the result to check it;
  use the default background job where the step says so.
- On resume: read `e2e-lab/PROGRESS.txt`, skip steps already marked done, and
  keep going. Do not delete existing artifacts.

---

## Phase A — baseline (fast, ~1 min)

1. **Record the device.** `tiiny_status` and `tiiny_models view=running`. Write
   `e2e-lab/BASELINE.txt` with `npu_available=<n>` and one `loaded=<model_id>`
   line per running model.
2. **Inventory.** `tiiny_models view=installed`; record the count by type. Note
   which image, TTS, ASR and 3D models exist and whether each is downloaded.
3. **Voice surface.** `tiiny_speech_voices`. Record modes, presets and saved
   voices.

## Phase B — voice (~5 min)

4. **Design and save**: `tiiny_speech` with `describe`, text "The archive is open.
   Mind the brass rail.", describe "A low, unhurried man in his fifties, dry
   humour, slight rasp, like a museum guide after hours.", `name="e2e-narrator"`,
   `format="wav"`, `background: false`. If no design model is available, print
   SKIP with the refusal and continue; later voice steps will also skip.
5. **Reuse by name**: `tiiny_speech`, `voice="e2e-narrator"`, `format="mp3"`,
   different text. Confirm the same voice name comes back.
6. **Second described voice**: `tiiny_speech` with `describe`, `describe` "A bright,
   fast-talking young woman, energetic and cheerful.", `name="e2e-guide"`,
   `format="wav"`, `background: false`. Two saved voices prove the library is not
   a single slot.
7. **Bad preset refusal**: `tiiny_speech` with `preset="NOT_A_REAL_VOICE"`.
   Must fail and list valid options. Record the error verbatim in the report.
8. **Bad voice file refusal**: `tiiny_speech` with `reference_path` pointing at a
   file that does not exist. Must fail with a readable "cannot read" message, not
   a stack trace.
9. **Background voice job**: `tiiny_speech` with `describe` and default
   `background`. Capture the returned job id, then call `tiiny_jobs` with that
   exact id. It must resolve — "not found" is a failure. Report `tiiny_jobs`
   status and any progress line.

## Phase C — images (~10 min)

10. **Generate**: `tiiny_image_generate`, prompt "a single brass green-domed
    desk lamp on pale grey, studio product photo, centered", `background: false`.
    Note path, dimensions and model.
11. **Edit**: `tiiny_image_edit` on that file, "make the lamp shade deep red and
    add a soft shadow to the right". Note the output path and how its byte size
    differs.
12. **Generate again with an explicit size**: `tiiny_image_generate` with
    `size="512x512"`, `background: false`. Report the actual output dimensions;
    if the model ignores the requested size, say so — that is a finding, not a
    failure.
13. **Background image job**: `tiiny_image_generate` with default background.
    Capture the job id, confirm it appears in `tiiny_jobs`, and that the
    finished image was posted into the conversation.

## Phase D — vector and motion (~10 min)

14. **Trace**: `media_trace` on the step-10 image, `mode="mono"`. Report the
    SVG's own width/height (not the preview's).
15. **Render**: `media_svg_render` with inline SVG you author at `width: 640`.
    The output must be 640 px wide.
16. **Animate**: `media_svg_animate` with two tracks on elements you gave ids,
    plus one `draw` entry. Confirm both an `.svg` and a `.mp4`/`.gif` exist.
17. **Keyframes**: `media_keyframes` over the step-10 and step-11 images with
    `holds: [1, 2]`. The total duration must be about 3 s. If it comes out near
    2 s, holds were ignored: report FAIL with the measured duration.
18. **Assemble**: `media_assemble` with the step-17 clip and one still,
    `tween: 0`. Report the duration and confirm it equals the sum of the clip
    lengths within a tenth of a second.

## Phase E — 3D (slow, ~10–30 min; last on purpose)

19. **Image to 3D**: `tiiny_image_to_3d` on the step-10 image, `quality: "fast"`,
    `background: false` so you get the result back to inspect. Report the GLB
    size and whether the file starts with `glTF`.
20. **3D as a background job**: repeat with default background and a different
    `save_path`. Confirm the job id resolves via `tiiny_jobs` and the GLB appears
    on disk when the job completes.

## Phase F — repeatability (~5 min)

21. **Re-run the voice path.** Run steps 4 and 5 again with new text. They must
    succeed identically, and step 4 must report that it *replaced* the saved
    voice rather than creating a duplicate.
22. **Verify the library.** `tiiny_speech_voices` must show exactly two saved
    voices, `e2e-narrator` and `e2e-guide`, with durations greater than zero.

## Phase G — restore and report (~2 min)

23. **Unload only what you loaded.** Compare against `e2e-lab/BASELINE.txt` and
    unload models you started that were not in the baseline. Never unload a
    baseline model.
24. **Confirm the device.** `tiiny_status`; NPU free must be at least the step-1
    value.
25. **Write `e2e-lab/REPORT.md`**: the full step table with verdicts, every
    artifact with size and duration, the two refusal texts verbatim, the job-id
    round trips, NPU before/after, and anything surprising. End with
    `RESULT: <n> passed, <n> failed, <n> skipped`.
