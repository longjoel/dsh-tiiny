# Tiiny end-to-end tests

Run these in a **new, empty workspace**. Each writes only inside
`./e2e-lab/`, and each ends with the agent reporting a verdict you can check
independently with [`scripts/e2e/assert.sh`](./assert.sh).

| Script | Runtime | Use it for |
| --- | --- | --- |
| [`short.md`](./short.md) | ~3 min | Every change; the fast loop |
| [`long.md`](./long.md) | 30–90 min | Overnight, before a release |

## How to run one

1. Make an empty directory and start a session there:
   ```sh
   mkdir -p ~/tiiny-e2e && cd ~/tiiny-e2e
   ```
2. Paste the whole script as one message.
3. When it finishes, check the verdict from a terminal — **not** from the
   agent's report:
   ```sh
   /var/home/longjoel/dsh-tiiny-plugin/scripts/e2e/assert.sh "$PWD"
   ```

`assert.sh` exits non-zero if anything failed, prints one `PASS|FAIL|SKIP` line
per check, and reads the device directly for NPU state. It never asks a question,
so it is safe to run at 3 a.m.

### Overnight

The long script is written for unattended runs: it records a baseline first,
does the slow device work last, and is safe to re-run (step 12 is explicitly the
same commands again, and a second run that passes is the regression check for
voice persistence). Capture the output:

```sh
mkdir -p ~/tiiny-e2e && cd ~/tiiny-e2e
# start the session, paste long.md, then afterwards:
/var/home/longjoel/dsh-tiiny-plugin/scripts/e2e/assert.sh "$PWD" \
  --baseline e2e-lab/BASELINE.txt | tee "e2e-$(date +%F-%H%M).log"
```

If the harness restarts mid-run, the artifacts stay on disk: re-paste
`long.md` in the same workspace and it resumes from the artifacts it finds
rather than assuming a clean start.

## What the checks do and do not prove

- **Prove:** files exist with plausible sizes, durations, dimensions and magic
  bytes; refusals actually refused; NPU returned to baseline; the job id from a
  tool resolves through `tiiny_jobs`.
- **Do not prove:** that an audio file sounds like the described voice, that a
  generated image is any good, or that the UI renders correctly. Those need
  eyes; the render harness (`test/render-client.mjs`) covers the third.

## Prerequisites on the host

`ffmpeg`, `ffprobe`, ImageMagick (`magick`), `rsvg-convert`, `potrace`.
`vtracer` is optional — the vector step falls back to monochrome without it.
