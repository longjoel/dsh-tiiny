#!/usr/bin/env bash
# Objective checks over an e2e-lab workspace. Verdicts come from files and the
# device, never from the agent's own report.
#
#   scripts/e2e/assert.sh <workspace> [--baseline <file>] [--quick]
#
# Exits 0 when every executed check passes. Prints one line per check as
#   PASS|FAIL|SKIP  <id>  <detail>
# so a run can be diffed against the previous one. Designed for unattended use:
# nothing here prompts, and a missing artifact is a FAIL with the path shown.
set -uo pipefail

WS="${1:?usage: assert.sh <workspace> [--baseline file] [--quick]}"
shift || true
BASELINE=""
QUICK=0
while [ $# -gt 0 ]; do
  case "$1" in
    --baseline) BASELINE="$2"; shift 2 ;;
    --quick) QUICK=1; shift ;;
    *) shift ;;
  esac
done

[ -d "$WS" ] || { echo "FAIL workspace  $WS does not exist"; exit 1; }
LAB="$WS/e2e-lab"
FAILS=0
PASSES=0
SKIPS=0

out() { # out PASS|FAIL|SKIP id detail
  printf '%-5s %-22s %s\n' "$1" "$2" "$3"
  case "$1" in PASS) PASSES=$((PASSES+1));; FAIL) FAILS=$((FAILS+1));; SKIP) SKIPS=$((SKIPS+1));; esac
}
pass() { out PASS "$1" "${2:-}"; }
fail() { out FAIL "$1" "${2:-}"; }
skip() { out SKIP "$1" "${2:-}"; }

need_file() { # need_file id path
  if [ -s "$2" ]; then return 0; fi
  fail "$1" "missing or empty: $2"; return 1
}

# --- media helpers ----------------------------------------------------------
duration() { ffprobe -v error -show_entries format=duration -of default=nw=1:nk=1 "$1" 2>/dev/null || echo 0; }
dims() { ffprobe -v error -select_streams v:0 -show_entries stream=width,height -of csv=s=x:p=0 "$1" 2>/dev/null || echo "?"; }

# Compare a measured number against a range: in_range id value min max unit
in_range() {
  local id="$1" v="$2" lo="$3" hi="$4" unit="${5:-}"
  awk -v v="$v" -v lo="$lo" -v hi="$hi" 'BEGIN { exit !(v >= lo && v <= hi) }' \
    && pass "$id" "${v}${unit} in [${lo}, ${hi}]" \
    || fail "$id" "${v}${unit} outside [${lo}, ${hi}]"
}

echo "== e2e assertions  workspace=$WS  quick=$QUICK"
echo

# --- 1. artifacts exist -----------------------------------------------------
echo "-- artifacts"
VOICE_WAV=$(find "$WS/tiiny-voices" -name '*.wav' -o -name '*.mp3' 2>/dev/null | head -1)
need_file voice.audio "$VOICE_WAV" && pass voice.audio "$(basename "$VOICE_WAV")"
if [ -n "$VOICE_WAV" ]; then
  SEC=$(duration "$VOICE_WAV"); in_range voice.duration "$SEC" 0.8 20 s
fi

VOICE_META="$WS/tiiny-voices/e2e-narrator/voice.json"
if [ -s "$VOICE_META" ]; then
  pass voice.saved "$(grep -o '"slug": *"[^"]*"' "$VOICE_META" | head -1)"
else
  fail voice.saved "no saved voice at $VOICE_META (step 3 did not save, or name differs)"
fi

# Search the lab directory and the default output folder only. Searching the
# whole workspace picks up the plugin's own docs screenshots and then compares
# two of those against each other, which passes for the wrong reason.
image_candidates() {
  find "$LAB" "$WS/tiiny-images" -type f \( -name '*.png' -o -name '*.jpg' \) 2>/dev/null | sort
}
IMAGE=$(image_candidates | head -1)
if need_file image.source "$IMAGE"; then
  D=$(dims "$IMAGE"); in_range image.dimensions "${D%%x*}" 256 4096 px-wide
fi

EDITED=$(image_candidates | sed -n 2p)
if [ -n "$EDITED" ] && [ -n "$IMAGE" ]; then
  SRC=$(stat -c %s "$IMAGE"); DST=$(stat -c %s "$EDITED")
  [ "$SRC" != "$DST" ] && pass image.edited "src ${SRC}B -> edit ${DST}B" \
    || fail image.edited "edited file identical in size to source (${SRC}B); was it a copy?"
else
  fail image.edited "expected two image files in the workspace"
fi

if [ "$QUICK" -eq 0 ]; then
SVG=$(find "$WS" -name '*.svg' 2>/dev/null | head -1)
[ -n "$SVG" ] && pass vector.svg "$(basename "$SVG")" || fail vector.svg "no .svg anywhere in workspace"

ANIM=$(find "$WS" -type f \( -name '*.mp4' -o -name '*.gif' \) 2>/dev/null | head -1)
if [ -n "$ANIM" ]; then
  SEC=$(duration "$ANIM"); in_range animation.duration "$SEC" 0.4 60 s
else
  fail animation.duration "no .mp4 or .gif in workspace"
fi

KEY=$(find "$WS" -name '*keyframe*' -o -name 'keyframes*' 2>/dev/null | head -1)
if [ -n "$KEY" ]; then
  SEC=$(duration "$KEY")
  # holds [1,2] with a small tween must land near 3s, never near 2s.
  in_range keyframes.holds "$SEC" 2.6 3.6 s
fi

VIDEO=$(find "$WS" -name 'assemble*' -o -name '*.mp4' 2>/dev/null | head -1)
[ -n "$VIDEO" ] && pass video.exists "$(basename "$VIDEO")" || fail video.exists "no assembled video"
else
  skip vector.svg "quick mode: the short test does not exercise media tools"
  skip animation.duration "quick mode"
  skip video.exists "quick mode"
fi

if [ "$QUICK" -eq 0 ]; then
  GLB=$(find "$WS/tiiny-3d" -name '*.glb' 2>/dev/null | head -1)
  if need_file model.glb "$GLB"; then
    MAGIC=$(head -c 4 "$GLB" | od -An -c | tr -d ' ')
    SIZE=$(stat -c %s "$GLB")
    [ "$MAGIC" = "glTF" ] && pass model.magic "valid GLB header" || fail model.magic "not a GLB: magic=$MAGIC"
    in_range model.size "$SIZE" 1000000 300000000 B
  fi
fi

# --- 2. refusals happened ---------------------------------------------------
echo
echo "-- refusals (a success here is a failure)"
REPORT="$LAB/REPORT.md"
[ -f "$REPORT" ] || REPORT=$(find "$WS" -name 'REPORT.md' 2>/dev/null | head -1)
if [ -n "$REPORT" ] && [ -s "$REPORT" ]; then
  grep -qi 'NOT_A_REAL_VOICE' "$REPORT" && pass refusal.preset "report mentions the preset probe" \
    || fail refusal.preset "report does not mention the NOT_A_REAL_VOICE probe"
  # Only a claim that the bad preset *worked* is a failure. The report's own
  # "PASS" verdict for the refusal step is expected, so do not match on PASS
  # near the word preset — that flagged a correct report during development.
  # A claim looks like "<probe> was accepted" or "accepted NOT_A_REAL_VOICE" with
  # nothing negating it. The report legitimately says "refused, not accepted".
  if grep -Ei '(NOT_A_REAL_VOICE[^.]{0,40}(was|got|is) (accepted|succeeded|worked))|(^(accepted|success)[^.]*NOT_A_REAL_VOICE)' "$REPORT" >/dev/null 2>&1; then
    fail refusal.preset-verdict "report claims the bad preset was accepted"
  else
    pass refusal.preset-verdict "bad preset was not reported as accepted"
  fi
else
  fail refusal.preset "no REPORT.md to check"
fi

# --- 3. device state --------------------------------------------------------
echo
echo "-- device"
AUTH_KEY=$(node -e 'try{console.log(require(process.env.HOME+"/.local/tiiny/config.json").account.authKey)}catch{}' 2>/dev/null)
ADDR=$(node -e 'try{console.log(require(process.env.HOME+"/.local/tiiny/config.json").deviceAddress)}catch{}' 2>/dev/null)
if [ -n "${AUTH_KEY:-}" ] && [ -n "${ADDR:-}" ]; then
  NPU=$(curl -s -m 10 -H "Authorization: Bearer $AUTH_KEY" "http://$ADDR/api/v1/models/npu/status" 2>/dev/null)
  FREE=$(printf '%s' "$NPU" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{console.log(JSON.parse(s).npu_available??"")}catch{console.log("")}})' 2>/dev/null)
  if [ -n "$FREE" ]; then
    pass npu.reachable "npu_available=${FREE}%"
    if [ -n "$BASELINE" ] && [ -s "$BASELINE" ]; then
      BASE=$(grep -o 'npu_available=[0-9]*' "$BASELINE" | head -1 | cut -d= -f2)
      if [ -n "$BASE" ]; then
        [ "$FREE" -ge "$BASE" ] && pass npu.restored "free ${FREE}% >= baseline ${BASE}%" \
          || fail npu.restored "free ${FREE}% < baseline ${BASE}% — the test left models loaded"
      fi
    fi
  else
    fail npu.reachable "device did not report NPU status"
  fi
else
  skip npu.reachable "no ~/.local/tiiny/config.json"
fi

# --- summary ----------------------------------------------------------------
echo
TOTAL=$((PASSES+FAILS+SKIPS))
echo "== ${PASSES} passed, ${FAILS} failed, ${SKIPS} skipped (${TOTAL} checks)"
[ "$FAILS" -eq 0 ] || { echo "RESULT: FAIL"; exit 1; }
echo "RESULT: PASS"
