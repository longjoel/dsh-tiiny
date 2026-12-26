// Device leases: who holds the Tiiny, and the guard that keeps sessions apart.
//
//   node test/lease.mjs
//
// No device and no NPU: the verdict is a pure function, and the store is a
// directory of lease files under a temporary path.
import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const dir = mkdtempSync(join(tmpdir(), 'tiiny-leases-'))
process.env.TIINY_LEASES_DIR = dir   // must be set before the plugin reads it
const mod = await import(pathToFileURL(join(here, '..', 'index.js')).href)
const lease = mod.__leaseTesting
const verdict = lease.conflictVerdict

let failures = 0
const check = (label, ok, detail = '') => {
  if (ok) console.log(`ok   ${label}`)
  else { failures += 1; console.error(`FAIL ${label}${detail ? ` — ${detail}` : ''}`) }
}

if (!lease || !verdict) {
  console.error('FAIL lease API is not exported')
  process.exit(1)
}

// --- the store -------------------------------------------------------------
lease.claimModels({ session: 'session-a', workspace: '/work/jungle-perils', models: ['Lightricks/LTX-2.5-distilled'], intent: 'video: shot 12' })
const live = lease.liveLeases()
check('a claim is visible to everyone', live.length === 1 && live[0].session === 'session-a', JSON.stringify(live))
check('the claim carries the workspace', live[0].workspace === '/work/jungle-perils')
check('the claim carries the intent', live[0].holds[0].intent === 'video: shot 12')
check('one file per session', readdirSync(dir).filter((n) => n.endsWith('.json')).length === 1)

lease.claimModels({ session: 'session-a', models: ['Tongyi-MAI/Z-Image-Turbo'] })
const two = lease.liveLeases()[0].holds.map((h) => h.model)
check('a second claim adds to the same lease', two.length === 2, two.join(','))

const fromB = lease.foreignLeases('session-b')
check('another session sees the lease as foreign', fromB.length === 1 && fromB[0].session === 'session-a')
check('the holder sees no foreign lease', lease.foreignLeases('session-a').length === 0)

lease.claimModels({ session: 'session-a', models: ['Lightricks/LTX-2.5-distilled'] })
check('re-claiming refreshes instead of duplicating', lease.liveLeases()[0].holds.length === 2)

lease.releaseModels({ session: 'session-a', models: ['Tongyi-MAI/Z-Image-Turbo'] })
check('releasing one model leaves the other', lease.liveLeases()[0].holds.length === 1, JSON.stringify(lease.liveLeases()))
lease.releaseModels({ session: 'session-a' })
check('releasing everything removes the file', lease.liveLeases().length === 0 && readdirSync(dir).length === 0)

// Expiry: a stale heartbeat must not hold the device hostage.
lease.claimModels({ session: 'ghost', models: ['Some/Model'], now: Date.now() - lease.LEASE_TTL_MS - 1000 })
check('an expired lease is ignored', lease.liveLeases().length === 0)
rmSync(dir, { recursive: true, force: true })

// --- the verdict -----------------------------------------------------------
const busy = verdict({ model: 'X', free: 20, needed: 46, computing: [{ model: 'Lightricks/LTX-2.5-distilled', requests: 1 }] })
check('a load that would displace an active render is refused', busy !== null && /in flight/.test(busy.message), busy?.message)

check('a load that fits is always allowed', verdict({ model: 'X', free: 80, needed: 23, computing: [{ model: 'Y', requests: 3 }] }) === null)
check('force overrides the guard', verdict({ model: 'X', free: 0, needed: 90, computing: [{ model: 'Y', requests: 1 }], force: true }) === null)
check('an idle device with room is allowed', verdict({ model: 'X', free: 100, needed: 46, computing: [] }) === null)
check('loading the model already computing is allowed', verdict({ model: 'Y', free: 10, needed: 46, computing: [{ model: 'Y', requests: 2 }] }) === null)

const holder = verdict({ model: 'X', free: 10, needed: 46, computing: [], holders: [{ session: 's', workspace: '/work/jungle-perils', holds: [{ model: 'Lightricks/LTX-2.5-distilled', intent: 'video: shot 12', heartbeatAt: Date.now() }] }] })
check('another session\'s lease is named in the refusal', holder !== null && /jungle-perils/.test(holder.message), holder?.message)

// The model running the conversation must never be the thing that gets evicted:
// that does not slow a turn down, it leaves the turn with no model to continue on.
// The device is short of room (needed > free), so something must go — and the
// conversation's model is the one thing that must not.
const conversation = verdict({
  model: 'Lightricks/LTX-2.5-distilled', free: 20, needed: 46,
  computing: [{ model: 'orcarouter/Qwen4-35B-A3B-Uncensored', requests: 0 }],
  protect: ['orcarouter/Qwen4-35B-A3B-Uncensored'],
})
check('displacing the conversation model is refused', conversation !== null && /running this conversation/.test(conversation.message), conversation?.message)
check('the refusal names the model to protect', /Qwen4/.test(conversation?.message ?? ''))
check('a load that still fits beside it is allowed', verdict({
  model: 'Tongyi-MAI/Z-Image-Turbo', free: 80, needed: 23,
  computing: [{ model: 'Qwen4', requests: 0 }], protect: ['Qwen4'],
}) === null)
// The device has evicted a running model even when the arithmetic said it fit,
// so a conversation in progress keeps a margin of headroom.
check('a tight fit is refused while a conversation is running', verdict({
  model: 'Tongyi-MAI/Z-Image-Turbo', free: 30, needed: 23,
  computing: [{ model: 'Qwen4', requests: 0 }], protect: ['Qwen4'],
}) !== null)
check('the same tight fit is allowed with nothing to protect', verdict({
  model: 'Tongyi-MAI/Z-Image-Turbo', free: 30, needed: 23, computing: [], protect: [],
}) === null)
check('force still overrides the conversation guard', verdict({
  model: 'X', free: 0, needed: 90, computing: [{ model: 'Qwen4', requests: 0 }], protect: ['Qwen4'], force: true,
}) === null)

if (failures > 0) {
  console.error(`\n${failures} lease check(s) failed`)
  process.exit(1)
}
console.log('\nAll lease checks passed')
