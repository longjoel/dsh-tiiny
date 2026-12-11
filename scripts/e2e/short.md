# Short test — about 3 minutes

Paste this whole block as one message in an **empty** workspace. Work through
the steps in order and print one line per step in the form
`STEP n: PASS|FAIL|SKIP — <what you observed>`. Do not skip a step because you
think it is redundant; a skip must say why.

1. **Baseline.** Run `tiiny_status` and `tiiny_models view=running`. Write the
   NPU free percentage and the loaded model ids to `e2e-lab/BASELINE.txt` as
   `npu_available=<n>` on its own line. *A model you did not load is not yours to
   unload — note it and move on.*

2. **Voice inventory.** Run `tiiny_speech_voices`. Report which voice modes are
   available and whether any saved voices exist.

3. **Design and save a voice.** Run `tiiny_speech` with `describe` and `name`,
   - `text`: "Welcome to lab seventeen. The observation deck is this way."
   - `describe`: "A warm mature woman in her sixties, low smoky alto, slow and
     deliberate, reassuring like a late-night radio host."
   - `name`: `e2e-narrator`
   - `format`: `wav`
   - `background`: `false`

   If it refuses because no voice-design model is loaded, print
   `STEP 3: SKIP — <the exact refusal>` and continue. **Do not pass `force`.**

4. **Reuse it.** Run `tiiny_speech` with `voice="e2e-narrator"`, different text,
   and `format="mp3"`, `background: false`. It must reuse the saved voice, not
   design a new one.

5. **Prove a bad preset is refused.** Run `tiiny_speech` with
   `preset="NOT_A_REAL_VOICE"`, `background: false`. This call should **fail**,
   and the error should name the valid presets and your saved voices. Record the
   error text verbatim. A success here is a bug; report `STEP 5: FAIL — it
   accepted a nonexistent preset`.

6. **Generate an image.** Run `tiiny_image_generate` with a concrete prompt:
   "a single brass green-domed desk lamp on a pale grey background, studio
   product photo, centered", `background: false`. Report the saved path and the
   pixel dimensions.

7. **Edit it.** Run `tiiny_image_edit` on the step-6 file with the prompt
   "make the lamp shade deep red and add a soft shadow to the right",
   `background: false`, saved to `e2e-lab/lamp-red.png`. Report the output path
   and confirm its byte size differs from the original.

8. **Check the running state.** Run `tiiny_models view=running` and report which
   models are serving.

`assert.sh` also expects a second image file and a saved voice, so do not skip
steps 3 and 7 — a skipped step shows up as a failed assertion, not a skip.

9. **Write the report.** Create `e2e-lab/REPORT.md` containing:
   - a table of steps 1–8 with verdict and one-line observation,
   - every artifact path with its byte size and, for media, its duration,
   - the refusal text from step 5,
   - the NPU free percentage at the end,
   - one sentence on anything that surprised you.

Finish with a single line: `RESULT: <n> passed, <n> failed, <n> skipped`.
