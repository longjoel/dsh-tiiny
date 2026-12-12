# Maple tree

2.87 m tall, 3.04 m crown, 2,537 instances — and only four meshes, because every
branch and leaf is an instance of a shared prototype.

| | |
| --- | --- |
| `maple.png` | Isometric studio render, 1100 px |
| `maple-front.png` · `maple-top.png` | Elevation and plan views |
| `maple.glb` | 544 KB, 4 shared meshes, nodes grouped `maple/wood` and `maple/leaves` |
| `maple.sculta` | Generated Sculta-Pipe (122 KB, 23 dense lines) |
| `gen.mjs` | The generator that emits it |

## Structure

| | |
| --- | --- |
| Branches | 485: `1 → 4 → 12 → 36 → 108 → 324`, three children per node after the trunk |
| Leaves | 2,052 maple-leaf plates in two greens, clustered at the 324 tips and the two finest branch levels |
| Materials | `bark` (0.36, 0.26, 0.18), `maple` and `maple-light` for foliage |
| Meshes | 4 — one branch prototype, two leaf variants, the root flare; the GLB dedupes the six differently-scaled branch prototypes into one mesh with per-node scale |
| Prototype vertices | 368 total across all four meshes |

## Why a generator

Sculta-Pipe has no recursion and no L-system, so the branching is computed on the
host by `gen.mjs` (seeded LCG, so the same seed gives the same tree) and emitted
as Sculta-Pipe. The tree itself is pure Sculta: `sweep` for tapered branches,
`extrude2d` for the leaf, `inst` for placement, `mat` for colour.

The rotation convention is the non-obvious part. `rot=(rx, 0, rz)` sends `+z` to
`(sin rx · sin rz, −sin rx · cos rz, cos rx)` — i.e. the tilt is applied about X
first, then the azimuth about Z. `gen.mjs` inverts that so each branch points
along its computed direction.

## Rebuild

```sh
cd furniture/maple
node gen.mjs                      # writes maple.sculta (deterministic)
sculta eval --scene --strict \
  --out maple.glb --render maple.png --view iso --size 1100 maple.sculta
```

The 122 KB of generated script is driven through the CLI rather than the
`tiiny_cad` tool because it is far too large to round-trip through a tool call;
the tool is the right path for hand-authored scripts.

## Honest limits

- **Leaves interpenetrate by design.** `sculta lint --critique` reports
  `PART_INTERSECTION` for overlapping leaf plates and a pair-budget warning; for
  foliage that is expected and harmless, and it is why this build skips the
  critique.
- **Blueprints do not scale to foliage.** `--draw` produced a 16.7 MB SVG with
  2,537 vectorised objects, so it was not kept.
- **STEP is the wrong format here.** As with any organic mesh it would fall back
  to planar facets. `.glb` is the deliverable.
- The root flare is a separate cone because the DSL has no lofted transition from
  trunk to roots; its top radius is deliberately smaller than the trunk so the
  seam hides inside the trunk.
