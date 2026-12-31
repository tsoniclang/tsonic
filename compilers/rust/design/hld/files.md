# Rust writer file changes

Baseline at `9befefcc98` is 128 TypeScript files and 23,949 physical lines under `compilers/rust/src`, including blank lines. The [planned tree](01-output.md#1-directory-structure) has 122 files. The [skeleton](../lld/src) carries signatures and short responsibilities. Only signatures appear there. The design functions end in design(). The table below omits .ts. A dash means no files.

| Folder | Keep | Change | Add | Remove |
| --- | --- | --- | --- | --- |
| `.` | — | `index` | — | — |
| `emit` | — | `attributes`, `body`, `module`, `routine` | — | — |
| `emit/adapters` | `runtime` | `callback`, `conversion`, `driver`, `entry`, `foreign`, `plain` | — | — |
| `emit/cleanup` | — | — | `ends`, `entries`, `general`, `ordered` | — |
| `emit/control` | — | — | — | `control`, `finalizer`, `suspend` |
| `emit/expressions` | — | — | `calls`, `construction`, `expression`, `places` | — |
| `emit/frame` | — | `frame`, `link`, `source` | `bindings`, `events` | `choices` |
| `emit/operations` | — | `job`, `list`, `machine` | — | `machine-input`, `argument`, `call`, `closure`, `compute`, `parts`, `prefix`, `transfer` |
| `emit/releases` | — | `step`, `work` | — | `ending`, `flags`, `release` |
| `emit/slots` | — | — | — | `operand`, `space` |
| `emit/statements` | — | — | `exits`, `iteration`, `statement`, `stores` | — |
| `emit/suspension` | — | — | `close`, `resume` | — |
| `emit/types` | `packing` | `arrow`, `environment`, `interface`, `struct`, `typing`, `variant` | — | — |
| `emit/values` | — | `arm`, `array`, `constant`, `held`, `number`, `text`, `union`, `view` | — | `build`, `place`, `stable` |
| `layout` | `attributes`, `carrier`, `class`, `origins`, `packed`, `shape`, `view` | `box`, `deliveries`, `driver`, `environment`, `layout`, `loan`, `union` | — | `rounds`, `whole` |
| `printer` | `access`, `attributes`, `driver`, `enum`, `machine`, `names`, `numbers`, `parts`, `runtime`, `struct`, `words`, `writer` | `code`, `foreign`, `frame`, `loop`, `module`, `statement`, `types` | `files` from project | `walk` |
| `printer/release` | `header`, `step`, `work` | — | — | — |
| `project` | `manifest` | `emission`, `exposure`, `start` | — | `files` moves to printer |
| `selection` | `diagnostic`, `identifiers`, `native` | `arguments`, `constructors`, `exports`, `links`, `members`, `modules`, `names`, `once`, `options`, `structs` | — | — |
| `tree` | `attribute`, `binding`, `block`, `driver`, `instruction`, `literal`, `operator`, `rows`, `run`, `type`, `usage`, `work` | `expression`, `item`, `routine`, `statement`, `tree` | — | — |

Outside src the only planned compiler signature change is command/target.ts passing the mutable assembly. Keep reader and host interfaces. For the runtime preserve the public request, delivery and close contract in [part 5](05-tasks-and-threads.md#stored-requests). Retire the unused synchronous traversal helpers described there. Keep the existing packages, safety gates, link inspection and launch boundary. These files are excluded from the percentage denominator.

## Replacement boundaries

* Replace the former body, source and routine visitors with one root and the common dispatchers. The old control and slots folders have no remaining function. The declaration and storage answers replace the former slot indexing and choice scans.
* Ordinary list, numeric, text, arm, view and machine helpers receive already observed native operands. Typed calls, construction, uses and statements replace the former operation helpers. Keep the selected machine primitive itself.
* Cleanup owns lexical work and replacements. The surviving releases files implement only destruction of a typed value and recursion within that value. They never choose when an end runs.
* Remove traversal rediscovery, producer duplication and the special printer for a second walking entry. The selected protocol supplies a single request boundary. Remove whole-caller loan analysis. Use the ordinary ABI in its absence.
* Layout, selection and adapters use facts, selected signatures and per-invocation suppliers. Project and API pass one assembly into selection. Native tree and printer lose the second entry modes and gain Rust labelled value joins.

## Physical line budget

Counts of present files, baseline and whole-file removals are measured. Replacement and addition counts are planning estimates. These are the original estimates before implementation. The subsequent retirement of machine-input removes 26 more lines as a whole file. The four other unused functions are within changed files. Each percentage uses the original src as denominator. Retained plus removed equals the baseline. Retained plus incoming gives the proposed total.

| Category | Lines | Baseline share |
| --- | ---: | ---: |
| Retained in the proposed tree | 14,450 | 60.34% |
| Removed with complete files | 4,150 | 17.33% |
| Removed within changed files | 5,349 | 22.33% |
| Total removed | 9,499 | 39.66% |
| Incoming in new files | 3,214 | 13.42% |
| Incoming within changed files | 2,270 | 9.48% |
| Total incoming | 5,484 | 22.90% |
| Projected total | 19,934 | 83.24% |
| Net reduction | 4,015 | 16.76% |

## Estimate by changed folder

Use the full previous size for removed files. For a change count only the replaced portion. Budget new modules by the number of forms, control branches and required native rows. An import and delegation change without new logic is estimated at one seventh of its file, bounded to 4 through 32 lines, with equal incoming size. The new dispatchers keep individual form handlers under the function limit.

| Folder | Replaced | Incoming in changes | Incoming in new files |
| --- | ---: | ---: | ---: |
| `.` | 20 | 20 | 0 |
| `emit` | 1364 | 309 | 0 |
| `emit/adapters` | 189 | 155 | 0 |
| `emit/cleanup` | 0 | 0 | 599 |
| `emit/expressions` | 0 | 0 | 1142 |
| `emit/frame` | 888 | 170 | 265 |
| `emit/operations` | 241 | 183 | 0 |
| `emit/releases` | 22 | 22 | 0 |
| `emit/statements` | 0 | 0 | 960 |
| `emit/suspension` | 0 | 0 | 248 |
| `emit/types` | 132 | 132 | 0 |
| `emit/values` | 570 | 390 | 0 |
| `layout` | 460 | 219 | 0 |
| `printer` | 450 | 218 | 0 |
| `project` | 68 | 68 | 0 |
| `selection` | 554 | 269 | 0 |
| `tree` | 391 | 115 | 0 |

Count at most 20 direct units per folder, 1,050 lines per file, 120 per function and five explicit inputs. A folder does not count its children as files. The largest new file budget is 510 lines. Preserve the separate four-times [generated function limit](body-readings.md#line-charges).
