# Sharing one Tiiny between agent sessions

Several DSH workspaces can drive the same device. It has one NPU, one 3D service
that runs a single task at a time, and — on a video pass — needs nearly all of it.
Without coordination an agent that only checks `npu_available` will happily evict
a model another project is mid-render on. That happened here; this is the fix.

## What the device tells us, and what it cannot

The device reports state well:

```
Lightricks/LTX-2.5-distilled   port 9083   active_request_count=1
```

`active_request_count > 0` is ground truth that **someone** is computing — even
if that someone is not using this plugin. What it can never say is **who**. There
is no session, workspace or user in the device's model of the world.

Attribution therefore lives in the plugin.

## Leases

Every call that loads a model writes a lease:

```
~/.dsh/storages/tiiny-device/leases/<session>.json
```

```json
{
  "session": "…", "workspace": "/work/jungle-perils", "updatedAt": 1798308640000,
  "holds": [{
    "model": "Lightricks/LTX-2.5-distilled",
    "intent": "video: shot 12 of 20",
    "since": 1798308000000, "heartbeatAt": 1798308640000, "expiresAt": 1798309240000
  }]
}
```

- **One file per session**, so two sessions writing at once never clobber each
  other — no shared lock, no lost updates.
- Written atomically (temp file + rename): a reader never sees a torn lease.
- **Heartbeat** on every load/ensure call; expires after 10 minutes of silence, so
  a crashed session cannot hold the device hostage.
- Released on `tiiny_unload`, and when a session unloads everything.

## The guard

Before a load that would **not fit** in free NPU — that is, one that will displace
something — the plugin refuses if either:

1. a running model reports `active_request_count > 0` (someone is computing), or
2. another session holds a live lease.

```
The Tiiny is in use: LTX-2.5-distilled has 1 request(s) in flight.
Loading Big-Model/Needs-Almost-Everything needs 90% NPU and only 54% is free,
so it would displace them. Wait, or retry with force: true to take the device anyway.
```

A load that **fits** is never blocked — there is nothing to displace, so there is
nothing to negotiate.

`force: true` on `tiiny_image_generate`, `tiiny_image_edit`, `tiiny_image_to_3d`,
`tiiny_text_to_video` and `tiiny_music` overrides the guard deliberately.

## The conversation's own model is sacred

Offline, the device is the *only* inference: the agent's replies come from a model
on this NPU. Evicting that model does not slow the turn down — the next completion
has no model to go to, and the session simply stops.

With `background: true` as the default, this was easy to hit: the tool returned at
once, the job loaded an image model minutes later, and the agent's next request
went out while its own model was being swapped out. Restoring it afterwards was
far too late.

Three things now prevent it:

1. **It is identified, not assumed.** `conversationModel(exec)` reads the session's
   routed model and protects it whatever the provider is called — a route pointing
   at this device is this device's model even if it is not named `tiiny`.
2. **It is never a displacement candidate.** When a load would not fit, the guard
   refuses rather than take it, and says so:
   *"…and Qwen4 is the model running this conversation: evicting it would leave
   the agent unable to continue."*
3. **If the device takes it anyway, it is put back.** A load that appears to fit
   can still displace a model — the device evicts conservatively — so after every
   successful load the plugin checks whether the conversation model survived. If
   it did not, the newcomer is unloaded, the conversation model is restored, and
   the tool fails with an explanation instead of leaving a turn with no brain.

A load attempted while a conversation is running also keeps a **12% NPU margin**,
so the plugin refuses slightly early rather than winning the arithmetic and losing
the model.

### Awareness: the text model is reloaded if it goes missing

A model can be evicted by something this plugin never sees — another session, a
device reset, a job that swapped it out. An agent whose own model is gone cannot
reply at all, so **every tool call now starts by checking**: if the conversation's
model is not loaded and the device is otherwise idle, it is loaded again before
the tool does anything else, and the result says so.

```
orcarouter/Qwen4-35B-A3B-Uncensored was not loaded, so it was loaded again for
this conversation before continuing.
```

It only acts when nothing else is loaded, so it can never displace anyone, and it
costs one cheap status read per call.

### Suspend, run, resume

Offline there is one NPU, so some pairs simply cannot coexist: a 48% chat model and
a 63% image model do not fit together. Rather than let the device evict the chat
model and never bring it back, the plugin performs the swap itself:

1. **suspend** — stop the chat model deliberately, and say so (image, 3D, video and
   music all do this rather than refusing);
2. **run** — load the image model and generate;
3. **resume** — unload the image model if room is needed, reload the chat model,
   and verify it is actually running before the tool returns.

Both steps appear in the tool result:

```
· Suspended orcarouter/Qwen4-35B-A3B-Uncensored — the model running this
  conversation — to make room; it is restored when this finishes.
· Reloaded orcarouter/Qwen4-35B-A3B-Uncensored for the conversation after the
  image load.
```

Measured: suspend → 63% image model generated in 144 s → resume, with the device
returned to exactly its prior state.

Better still, this is often avoidable: with a conversation running, image models
that *fit beside* its model are preferred, so a request that would have forced a
63% model instead picks a 23% one and nothing is interrupted.

**Image generation therefore runs inline while the chat model is on the device** —
`background: true` cannot apply, because a background job would suspend the chat
model exactly while the next reply is being generated. The cost is a blocking call
of under a minute instead of a dead session.

## Looking before you leap

`tiiny_activity` answers "what is the device doing, and who is doing it":

```
The Tiiny is WORKING: LTX-2.5-distilled (1 request(s)).
NPU free: 54%

Loaded:
- Lightricks/LTX-2.5-distilled · port 9083 · 1 request(s) in flight

Jobs in flight:
- video_6149… Lightricks/LTX-2.5-distilled in_progress 80%
- video_35d4… Lightricks/LTX-2.5-distilled queued 0%

Other sessions hold:
- /work/jungle-perils: LTX-2.5-distilled (video: shot 12 of 20) 3m ago
```

Call it before a long render pass, the same way you would check a build queue.

## Honest limits

- **Leases are advisory.** They bind sessions using this plugin. A tool calling
  the API directly will neither see nor respect them — `active_request_count`
  remains the only signal that covers everyone, and it carries no identity.
- Sessions sharing a `HOME` share leases; two DSH instances with different home
  directories do not see each other's files.
- A hard kill leaves a lease until its TTL expires; the guard treats it as live
  for up to ten minutes.
- The guard reasons about **capacity**, not intent: it fires when a load would
  displace something, not on every call.
