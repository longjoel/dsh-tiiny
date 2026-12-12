# Dining set — table and four chairs

Modeled with [Sculta](https://github.com/wrong-nebula/sculta) through the
`tiiny_cad` tool, in millimetres, Z-up. Watertight, manifold, and small: the
whole set is 18 KB of GLB because the chairs are instances sharing one mesh.

| | |
| --- | --- |
| `dining-set.glb` | glTF 2.0 — node hierarchy `table`, `dining/chairs/chair_0…3` |
| `dining-set.step` | ISO 10303-21 AP214, analytic B-rep (599 KB) |
| `dining-set.svg` | Dimensioned 1200×900 vector blueprint |
| `dining-set.png` | Studio render, isometric, 900 px |
| `dining-set-front.png` | Front elevation, 760 px |
| `dining-set.sculta` | The source script |

## Dimensions

| Table | |
| --- | --- |
| Top | 1600 × 900 × 40 mm, 6 mm bevel on the top rim |
| Height | 760 mm floor to top |
| Apron | 90 mm deep, 25 mm thick, inset 25 mm |
| Legs | 75 × 75 mm, inset 58 mm from the top edge |

| Chair | |
| --- | --- |
| Seat | 450 × 440 × 35 mm, top at 450 mm, 4 mm bevel |
| Legs | 40 × 40 mm, from floor to seat |
| Back posts | 35 × 35 mm, to 970 mm total height |
| Back slats | 420 × 70 mm, three, 20 mm thick |
| Stretchers | 20 × 20 mm between the side legs at 150 mm |

## Placement

Chairs sit at x = ±420 mm on both long sides, front edge tucked 50 mm under the
tabletop overhang. Seat-to-top clearance is 310 mm, so a tucked chair never fouls
the apron.

## Rebuild

Paste `dining-set.sculta` into `tiiny_cad` with `out=[...]` and `scene: true`, or
with the CLI:

```sh
sculta eval --strict --scene --out set.glb set.png set.svg dining-set.sculta
```

The `_`-prefixed meshes (`_top`, `_leg`, `_seat`, `_chair`) are script-local: they
stay out of the exported scene, which is why only `table` and the chair instances
appear in the GLB.
