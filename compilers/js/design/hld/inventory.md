# JavaScript writer file inventory

Paths are relative to `compilers/js/src`. Append `.ts` to each basename. The [declarations](../lld/src/) specify the final tree. The [common outline](https://github.com/tsoniclang/tsonic/blob/9befefcc987f39861d2527aa9e301b850a92c8f4/compilers/shared/design/hld/writers.md#common-writer-outline) gives the names used across languages.

## Destination tree

Stay means the source file is unchanged from the original tree. Change includes callers whose signatures stay but whose implementation uses the new contracts. Create and relocate name new paths. The second column counts only direct files in the destination folder.

| Folder | Units | Stay | Change | Create | Relocate here |
| --- | ---: | --- | --- | --- | --- |
| `src` | 1 | — | `index` | — | — |
| `emit` | 3 | — | `attributes`, `body`, `module` | — | — |
| `emit/adapters` | 4 | — | `convert`, `helper`, `library`, `table` | — | — |
| `emit/cleanup` | 7 | — | — | `ends`, `entries`, `general`, `groups`, `ordered` | `release`, `unwind` |
| `emit/expressions` | 11 | — | — | `bounds`, `calls`, `closures`, `construction`, `expression`, `machine`, `places`, `result` | `inputs`, `instruction`, `list` |
| `emit/frame` | 9 | `closed` | `expression`, `frame`, `link`, `source` | `address`, `bindings`, `declarations`, `events` | — |
| `emit/statements` | 5 | — | — | `choices`, `exits`, `iteration`, `statement`, `stores` | — |
| `emit/suspension` | 2 | — | — | `close`, `resume` | — |
| `emit/values` | 10 | `word` | `array`, `constant`, `number`, `place`, `slice`, `text`, `union`, `view` | `copy` | — |
| `layout` | 3 | — | `classes`, `fixed`, `layout` | — | — |
| `layout/loans` | 2 | — | `forms`, `place` | — | — |
| `layout/model` | 4 | `union` | `place`, `shape`, `view` | — | — |
| `printer` | 8 | `mapping`, `names`, `numbers`, `strength`, `words` | `code`, `module`, `writer` | — | — |
| `project` | 6 | `files`, `start` | `declarations`, `emission`, `manifest`, `types` | — | — |
| `runtime` | 2 | `files` | `catalog` | — | — |
| `selection` | 13 | `conversion`, `exports`, `options` | `async`, `diagnostic`, `entries`, `failure`, `library`, `links`, `modules`, `native`, `owners`, `request` | — | — |
| `tree` | 14 | `binding`, `block`, `intrinsic`, `literal`, `mark`, `operator`, `precedence`, `routine`, `run` | `expression`, `module`, `rows`, `statement`, `tree` | — | — |

## Old paths

| Former folder | Remove | What replaces the work |
| --- | --- | --- |
| `printer` | `repeats` | The selected cleanup join emits its common continuation once. Every statement occurrence carries its own mapping. |
| `emit/control` | `closing`, `control`, `depth`, `part`, `scope`, `step`, `suspend` | Named control children, destinations and suspension cases. Check depth on entry. |
| `emit/frame` | `next`, `storage` | Use saves and the selected binding list replace successor and slot tables. |
| `emit/operations` | `build`, `call`, `closure`, `compute`, `growth`, `machine-call`, `parts`, `transfer` | Typed expression and statement functions, including closure capture and authorized growth. |
| `emit/releases` | `chain`, `flags`, `handler`, `routes`, `tails` | Entry, Ordered and general answers replace route, suffix and handler analysis. |
| `emit/slots` | `actions`, `arrays`, `homes`, `induction`, `levels`, `literal`, `plan`, `result`, `variable` | Binding storage, declarations, indices, literals and exits come directly from shared. |
| `layout/loans` | `addresses` | Use Storage and the shared loan graph directly. |
| `layout/model` | `input` | The selected use supplies the root, passing mode and observation. |

| Relocate from | Destination | Retained responsibility |
| --- | --- | --- |
| `emit/operations/list` | `emit/expressions/list` | Native removal on prepared inputs. |
| `emit/operations/machine` | `emit/expressions/instruction` | Machine operation to native intrinsic or runtime function. |
| `emit/releases/unwind` | `emit/cleanup/unwind` | Type-driven end helpers, including stack-bounded recursive ownership. |
| `emit/releases/release` | `emit/cleanup/release` | Type-end calls and native finalizer nesting. Remove the verification action reader. |

The old folders `control`, `operations`, `slots` and `releases` under `emit` disappear. Outside the source denominator, `command/target.ts` receives the assembly and `command/links.ts` supplies a validated library export. Other command files, the reader, native runtime and build tools have no body writer. The API callers of `prepareJavaScript` and `linkFunction` must move with those signatures.

## Source size

Count physical LF lines of the 112 TypeScript files in `compilers/js/src` at `f8a182b2b6`. Include blank lines. Exclude command, build, tests, design and runtime assets outside that directory. The new tree has 103 files. Count each original file once. Relocated files remain in the adaptation budget, regardless of rename detection.

| Disposition | Files | Current lines and share |
| --- | ---: | ---: |
| Stay | 23 | 1,702 (8.3%) |
| Change | 51 | 11,847 (57.5%) |
| Relocate | 4 | 988 (4.8%) |
| Retire | 34 | 6,056 (29.4%) |
| Total | 112 | 20,593 (100.0%) |

The changed files include the table writer, view names, plain object builders, copier and corresponding tree and printer files. Tree and Rows accept one reserved expression per nested function, completed before printing. Ordinary data tables remove prototype initialization and prototype-copy syntax.

The retired count is the size of the files removed outright. The change and relocation rows include native logic that remains. They do not predict how many lines a diff will mark. The shared [early estimate](../../../shared/design/hld/body-change.md#1-size-of-the-change) counted individual obsolete mechanisms before the replacement files had names.

Estimated additions are implementation lines, independent of how many lines the type-only skeleton takes. The ranges budget one implementation for each listed job. They exclude mechanical import edits and relocated native helpers.

| New work | Lines | Basis |
| --- | ---: | --- |
| Binding homes, selected sites and frame | 190–300 | One allocation pass and direct point lookup |
| Expressions | 590–900 | 19 forms, use, checked location, call, spread and closure emission |
| Statements | 490–780 | 19 forms including the separate pattern check, plus loop and store helpers |
| Cleanup | 300–520 | Entry changes, ordered and residual paths, end work |
| Suspension | 120–230 | Native pause, initial and paused close |
| Other integration | 140–260 | Selection, layout, command-facing API inside src, declarations and native pattern printing |
| Total | 1,830 (8.9%) to 2,990 (14.5%) | Shares use the original 20,593 lines |

An implementation diff is needed for net size. Architecture limits are 20 direct units per folder, 1,050 lines per file, 120 per function and five inputs. The largest destination folder has 14 units. The longest two families have separate statement and expression files. Keep native construction, calls, conditions, exits and suspension helpers outside the dispatch functions.
