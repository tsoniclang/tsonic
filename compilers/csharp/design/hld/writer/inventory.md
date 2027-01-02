# C# source inventory and projected size

The baseline is `compilers/csharp/src` at `9befefcc98`. Each destination
has its declaration at the corresponding path under [lld/src](../../lld/src).
The entries below omit `.ts`. Count every direct file and child directory
once. A dash means the directory disappears. The move table identifies
the source of every moved unit. Revising a file includes changing a
dependency or the fields read even when the signature stays the same.

| Directory under `src` | Children after | Keep | Revise | Add | Retire |
| --- | ---: | --- | --- | --- | --- |
| `.` | 8 | — | `index` | — | — |
| `emit` | 9 | — | `body`, `module` | — | — |
| `emit/cleanup` | 6 | — | — | `ends`, `entries`, `general`, `ordered` | — |
| `emit/control` | — | — | — | — | `control`, `finalizer`, `iteration`, `jump`, `ready`, `result`, `scope`, `suspend` |
| `emit/expressions` | 5 | — | — | `calls`, `construction`, `expression`, `machine`, `places` | — |
| `emit/frame` | 4 | — | `frame` | `bindings`, `events`, `source` | — |
| `emit/operations` | — | — | — | — | `build`, `call`, `closure`, `compute`, `list`, `parts`, `transfer` |
| `emit/releases` | — | — | — | — | `ending`, `flags`, `handler`, `release` |
| `emit/slots` | — | — | — | — | `forms`, `jobs`, `lending`, `local-closure`, `local-record`, `nullable`, `operand`, `placement`, `places`, `plan`, `prefixes`, `retained`, `variable` |
| `emit/statements` | 5 | — | — | `choices`, `exits`, `iteration`, `statement`, `stores` | — |
| `emit/suspension` | 2 | — | — | `close`, `resume` | — |
| `emit/types` | 5 | — | `dispatch`, `environment`, `interface`, `struct`, `variant` | — | — |
| `emit/values` | 7 | — | `array`, `constant`, `number`, `place`, `text`, `union`, `view` | — | — |
| `layout` | 12 | `carrier`, `class`, `plain`, `platform`, `union` | `address`, `layout`, `loan`, `shape`, `size`, `view` | `requirements` | — |
| `printer` | 20 | `callback`, `collections`, `foreign`, `indexed`, `numbers`, `plain` | `attribute`, `code`, `control`, `loan`, `module`, `native`, `projection`, `publication`, `statement`, `struct`, `symbol`, `types` | — | — |
| `printer/machine` | 4 | `machine`, `word` | — | — | — |
| `printer/runtime` | 7 | `reports`, `simd` | `async`, `executor`, `frame`, `operations`, `work` | — | — |
| `project` | 4 | `files`, `messages`, `start` | `emission` | — | — |
| `runtime` | 1 | — | `files` | — | `catalog` moves to `tree` |
| `selection` | 19 | `arguments`, `delegate`, `diagnostic`, `foreign`, `generic`, `machine`, `native`, `packed`, `signature` | `assembly`, `attributes`, `bounded`, `links`, `modules`, `names`, `options`, `raw` | — | — |
| `selection/public` | 5 | — | `names`, `ownership` | — | — |
| `selection/runtime` | 4 | `reports` | `executor`, `frame`, `operations` | — | — |
| `tree` | 11 | `attribute`, `binding`, `operator`, `type` | `catalog` from `runtime`, `expression`, `item`, `publication`, `routine`, `statement`, `tree` | — | — |

| Move and adapt | Destination |
| --- | --- |
| `emit/releases/step.ts` | `emit/cleanup/step.ts` |
| `emit/releases/stepped.ts` | `emit/cleanup/captures.ts` |
| `printer/pointer.ts` | `printer/machine/pointer.ts` |
| `printer/words.ts` | `printer/machine/words.ts` |
| `selection/exports.ts` | `selection/public/exports.ts` |
| `selection/properties.ts` | `selection/public/properties.ts` |
| `selection/publication.ts` | `selection/public/publication.ts` |

`cleanup/step` and `cleanup/captures` implement the bounded native stack
for recursive value destruction. Neither reads a verification body.
All recognition of source constructs, local alias recovery and exit
reconstruction in `emit/control`, `emit/slots`, `emit/operations` and
`emit/releases` disappears. Numeric widths, ABI and field layouts remain
target decisions.

## Physical lines

Count LF-delimited source lines, including blank and comment lines. Exclude
the skeleton, runtime C#, host, command, reader, tests and generated output.
Old paths are counted once, even for a move. The first four rows partition
the original files. The new rows are implementation estimates for the
design, measured against the same denominator.

| Disposition | Files | Lines | Share |
| --- | ---: | ---: | ---: |
| Keep | 33 | 3,718 | 15.6% |
| Revise | 60 | 12,899 | 54.0% |
| Move | 7 | 1,452 | 6.1% |
| Retire | 32 | 5,823 | 24.4% |
| Baseline | 132 | 23,892 | 100% |
| New `emit/frame` | 3 | 430 | 1.8% |
| New `emit/expressions` | 5 | 1,390 | 5.8% |
| New `emit/statements` | 5 | 1,320 | 5.5% |
| New `emit/cleanup` | 4 | 620 | 2.6% |
| New `emit/suspension` | 2 | 410 | 1.7% |
| New `layout/requirements` | 1 | 40 | 0.2% |
| All new paths | 20 | 4,210 | 17.6% |

The destination has 120 source files. If revisions and moves retain
their present length, removing 5,823 lines and adding 4,210 gives
22,279 lines (93.2% of baseline).
These budgets count writing each form and its native helpers once. They
do not predict the line diff inside revised files. Measure actual retention,
deletion and addition after implementation.
