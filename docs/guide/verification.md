# JavaScript verification by case

[Compiler guide](../README.md) / [Rebuild commands](rebuild.md) / [Known limits](#known-limits)

**22 December 2026.** The self-hosted compiler passed all 52 cases
through G05. The 17 parts of G04 count as one case. The current
source build passed 918 frontend checks and 117 JavaScript checks. These
cover [unknown escapes](../handbook/text.md), [split returns](../handbook/functions.md)
and their exact diagnostic locations. The frontend suite also covers
download and local tarball refusals. At the earlier
cutover a consumer installed the packed host and repeated 751 checks.
Both readers traversed the same graph in both orders.

## How to read the results

The **seed** is the [historical compiler](rebuild.md#recover-the-archive) built with TypeScript. The **rebuilt compiler**
is the JavaScript output of a compiler that itself ran from emitted JS.
Both received the same recorded project bytes, limits and external contracts.
The tables give an observation and link to representative checks. The
[verification contract](../../spec/current/TESTING.md) defines each full case.

| Comparison | Seed | Rebuilt |
| --- | ---: | ---: |
| Source summaries outside the budget tests | 3,003 | 3,003 |
| Accepted / rejected / invalid within those summaries | 1,278 / 1,706 / 19 | 1,278 / 1,706 / 19 |
| Budget refusals over ten dimensions | 18,091 | 18,091 |
| Emitted projects / target refusals | 98 / 31 | 98 / 31 |
| Executions with matching observations | 125 | 125 |

The [replay harness](https://github.com/tsoniclang/tsonic-javascript/blob/6e2a89df37472f38ff72c0decb48736b9d7fc44a/test/replay/README.md) compared ordered source
summaries, diagnostics and budget stops. It compared every generated file
against the driver output before starting a client. It also checked output
streams, exit status and recorded call counts. The seed suite separately
tested malformed host objects, the TypeScript API and private storage.
The current run also compared 99 emitted projects, 31 refusals and
126 executions between the installed and rebuilt compilers. One extra
program exercises shared constants and changes a returned object
from JavaScript. It accounts for the additional emission and execution.
The frozen comparison above keeps its original inputs.

[Inputs](#inputs) · [Values](#values) · [Specialization](#specialization) · [Ownership](#ownership) · [Resources](#resources) · [JavaScript](#javascript) · [Self-hosting](#self-hosting)


## Inputs

| Case | Observation | Representative checks |
| --- | --- | --- |
| A01 | Escaped names, nested generic closers and shifts parsed correctly. A bad token after CRLF and a supplementary character kept its UTF-16 position. | [source-surfaces](../../test/cases/corpus/syntax/source-surfaces.json) |
| A02 | Canonical imports resolved with the prelude off. Shadowing a conversion changed both recorder samples to 99. | [core](../../test/cases/corpus/numbers/core.json) · [f03](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/f03.test.mjs) |
| A03 | Equivalent paths selected one module. The checker rejected missing and competing mappings and illegal initialization cycles. | [modules](../../test/cases/corpus/modules/modules.json) · [loading](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/loading.test.mjs) |
| A04 | The chosen application ran its own `main`. Library imports stayed idle. Errors in unused definitions still surfaced. | [libraries](../../test/cases/corpus/modules/libraries.json) · [loading](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/loading.test.mjs) |
| A05 | An isolated client checked an in-memory project. Reversing inputs and crossing program identities exercised the public boundary. | [isolated](../../test/public/isolated.test.mjs) |
| A06 | Compiler decorators had no runtime call. Unknown and misplaced decorators failed at the source. | [source-surfaces](../../test/cases/corpus/syntax/source-surfaces.json) · [selection](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/selection.test.mjs) |

## Values

| Case | Observation | Representative checks |
| --- | --- | --- |
| B01 | A copied point changed independently. Moving a camera preserved its identity and consumed the sender's access. | [capabilities](../../test/cases/corpus/generics/capabilities.json) · [selection](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/selection.test.mjs) |
| B02 | All eight integer widths admitted their endpoints and rejected adjacent out-of-range literals. The integer 9,007,199,254,740,993 stayed exact. | [literals](../../test/cases/corpus/numbers/literals.json) · [numeric](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/numeric.test.mjs) |
| B03 | Signed 8-bit addition wrapped 127 to −128. Checked overflow faulted. Division and remainder by zero retained distinct operations. | [integer-oracle](../../test/cases/corpus/numbers/integer-oracle.json) · [faults](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/faults.test.mjs) |
| B04 | Direct conversion to binary32 produced bits `0x5f000001` where double rounding would give `0x5f000000`. Ties, subnormals and signed zero were exercised. | [float-evaluation](../../test/cases/corpus/numbers/float-evaluation.json) · [numeric](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/numeric.test.mjs) |
| B05 | Absence selected the fallback. Zero, false and empty text survived. Equal JS numbers retained distinct union alternatives. | [coalesce](../../test/cases/corpus/unions/coalesce.json) · [selection](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/selection.test.mjs) |
| B06 | Two suppliers returned areas 4 and 1 and ran their own drop hooks. Concrete calls and forwarded interface values used the selected method. | [interface-values](../../test/cases/corpus/interfaces/values.json) · [dispatch](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/dispatch.test.mjs) |
| B07 | Reversing declaration order preserved selection. An unresolved literal tie and incomparable candidates failed. | [calls](../../test/cases/corpus/functions/calls.json) · [selection](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/selection.test.mjs) |
| B08 | The right-hand implementation computed 11. The operands ran left to right exactly once. | [operator-slots](../../test/cases/corpus/classes/operator-slots.json) · [selection](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/selection.test.mjs) |
| B09 | Short circuiting skipped unreachable effects. Field and index assignments evaluated the receiver and selector before the right-hand side. | [location-contracts](../../test/cases/corpus/loans/location-contracts.json) · [borrows](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/borrows.test.mjs) |

## Specialization

| Case | Observation | Representative checks |
| --- | --- | --- |
| C01 | Nested type constructors and a unary alias produced concrete fields. The checker rejected wrong argument kinds. | [type-constructors](../../test/cases/corpus/generics/type-constructors.json) · [specialization](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/specialization.test.mjs) |
| C02 | One source use had distinct answers in two closed instances. A query with the wrong enclosing context failed. | [instances](../../test/cases/corpus/generics/instances.json) · [dispatch](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/dispatch.test.mjs) |
| C03 | Compatible dimensions produced the full matrix product without operand mutation. An unused incompatible product failed. | [matrix-selection](../../test/cases/corpus/generics/matrix-selection.json) · [f03](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/f03.test.mjs) · [selection](../../test/cases/corpus/functions/resolution.json) |
| C04 | Empty storage was legal. An out-of-range constant failed at checking and a dynamic bad index raised a bounds fault. | [values-index-reads](../../test/cases/corpus/arrays/index-reads.json) · [specialization](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/specialization.test.mjs) |
| C05 | Widths 4, 4 and 8 returned first samples 1, 5 and 9 after 16 reads. Two width-1024 calls read 2,048 samples. | [static-signatures](../../test/cases/corpus/generics/static-signatures.json) · [specialization](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/specialization.test.mjs) |
| C06 | Loops and recursion gave 42 at compile time and runtime. An external call reached indirectly still failed required evaluation. | [constant-calls](../../test/cases/corpus/constants/calls.json) · [specialization](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/specialization.test.mjs) |
| C07 | Same-key recursion closed. Constant cycles and growing specializations stopped. Exact and reduced limits exercised ten budget dimensions. | [budgets](../../test/cases/corpus/limits/budgets.json) · [specialization](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/specialization.test.mjs) |
| C08 | A downstream static expression specialized at two widths. Invalid indices retained the caller location. | [templates](../../test/cases/corpus/generics/templates.json) · [specialization](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/specialization.test.mjs) |

## Ownership

| Case | Observation | Representative checks |
| --- | --- | --- |
| D01 | A mutable scalar parameter wrote 42 through the caller's field. Read-only access could not authorize a write. | [ownership-inputs](../../test/cases/corpus/ownership/inputs.json) · [places](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/places.test.mjs) |
| D02 | Moving a named owner consumed it. Reinstallation allowed subsequent use. Failure around call entry released the right owner. | [ownership-reinstall](../../test/cases/corpus/ownership/reinstall.json) · [cleanup](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/cleanup.test.mjs) |
| D03 | A returned mutable location selected caller storage. A write before failure remained visible to the handler. | [location-contracts](../../test/cases/corpus/loans/location-contracts.json) · [borrows](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/borrows.test.mjs) |
| D04 | Distinct constant indices admitted simultaneous grants. Conflicting accesses to the same place failed. | [values-index-grants](../../test/cases/corpus/arrays/index-grants.json) · [borrows](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/borrows.test.mjs) |
| D05 | A view moved through a generic wrapper retained its backing. Escaping a local through that wrapper failed. | [generic-origins](../../test/cases/corpus/generics/origins.json) · [borrows](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/borrows.test.mjs) |
| D06 | A child grant suspended conflicting parent access. Ending the child allowed the parent to resume. | [ownership-access](../../test/cases/corpus/loans/exclusive-access.json) · [borrows](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/borrows.test.mjs) |
| D07 | Moving one field left its sibling readable. Restoring the field reenabled whole-object use without a premature drop. | [ownership-fields](../../test/cases/corpus/ownership/fields.json) · [cleanup](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/cleanup.test.mjs) |
| D08 | Read, write and consuming receivers preserved their grants. Receiver handoff followed the same failure boundary as argument handoff. | [ownership-owned-receiver](../../test/cases/corpus/ownership/owned-receiver.json) · [cleanup](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/cleanup.test.mjs) |
| D09 | Named callbacks and arrows agreed across 38 substitutions. A reader borrowed caller storage and a moved closure kept its own snapshot. | [callback-substitutions](../../test/cases/corpus/closures/callback-substitutions.json) · [borrows](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/borrows.test.mjs) · [retention](../../test/cases/corpus/closures/callback-retention.json) |
| D10 | A handler saw the replacement after a throw. Write permission through a returned location could not install shorter-lived backing. | [location-contracts](../../test/cases/corpus/loans/location-contracts.json) · [borrows](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/borrows.test.mjs) |

## Resources

| Case | Observation | Representative checks |
| --- | --- | --- |
| E01 | Normal exits, returns, loop exits and throws released the live owners in order. A pending result superseded in a finalizer was released. | [terminal-ownership](../../test/cases/corpus/ownership/terminal-ownership.json) · [cleanup](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/cleanup.test.mjs) |
| E02 | With `b` installed before `a`, failures produced no release, `b` alone or the whole hook followed by `b` and `a`. | [ownership-field-faults](../../test/cases/corpus/ownership/field-faults.json) · [cleanup](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/cleanup.test.mjs) |
| E03 | Commit, rollback and failing commit each consumed the transaction once, including through generic forwarding. | [terminal-ownership](../../test/cases/corpus/ownership/terminal-ownership.json) · [cleanup](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/cleanup.test.mjs) |
| E04 | Within the documented worker layouts each of 67 rounds had one cleanup. Upgrade before the last release succeeded. Upgrade after zero or during cleanup failed. | [resource-grants](../../test/cases/corpus/concurrency/resource-grants.json) · [shared](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/shared.test.mjs) |
| E05 | A second worker really waited on the mutex. A fault preserved the write and later acquisition returned 44. Reentry failed. | [resource-grants](../../test/cases/corpus/concurrency/resource-grants.json) · [worker-locks](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/worker-locks.test.mjs) |
| E06 | Transfer and concurrent access required their own capabilities. An identity-bearing handle failed to clone and stayed usable locally. | [transfer-bounds](../../test/cases/corpus/generics/transfer-bounds.json) · [shared](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/shared.test.mjs) |
| E07 | A live guard blocked suspension. Closing before delivery released a pending task result. Abandoning a sequence closed its frame. | [suspension](../../test/cases/corpus/concurrency/suspension.json) · [suspension](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/suspension.test.mjs) |
| E08 | The signed minimum made zero C calls. An acknowledged call on −42 invoked the function once and returned 42. | [foreign-boundaries](../../test/cases/corpus/concurrency/foreign-boundaries.json) · [foreign](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/foreign.test.mjs) |
| E09 | A real provider wrote the caller's location and preserved error identity. ABI and contract mismatches failed before publication. | [foreign-boundaries](../../test/cases/corpus/concurrency/foreign-boundaries.json) · [foreign](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/foreign.test.mjs) |

## JavaScript

| Case | Observation | Representative checks |
| --- | --- | --- |
| F01 | The standalone and linked readers reproduced all 9,239 bytes of the ordered graph in both directions, including all six endpoint families, origins, uses, exits and cleanup. | [traversal](../../test/cases/corpus/concurrency/traversal.json) |
| F02 | The target consumed the public package. Fresh Node processes imported ESM without starting the app. A public callable named `then` was refused. | [isolated](../../test/public/isolated.test.mjs) · [loading](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/loading.test.mjs) |
| F03 | The recorder reported `observe(42, 1, 5, 8)` and closed once on success and on injected failure. Removing the hook removed the close event. | [f03](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/f03.test.mjs) |
| F04 | Fourteen operations agreed with handwritten controls. Median ratios ranged from 0.68× to 2.39×. Allocation and timing details follow below. | [cost](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/cost.test.mjs) |
| F05 | Missing, stale and wrong-profile provider evidence stopped publication. Import probes detected startup work in dependencies. | [foreign-boundaries](../../test/cases/corpus/concurrency/foreign-boundaries.json) · [foreign](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/foreign.test.mjs) |

## Self-hosting

| Case | Observation | Representative checks |
| --- | --- | --- |
| G01 | Internal Tsonic clients reversed literal candidate order. All 11 ID domains accepted their own values. All 110 crossed assignments produced `BODY02`. | [literal-ranking](../../test/cases/corpus/functions/literal-ranking.json) |
| G02 | Both offline builds verified the npm tarball. Missing files, corrupt bytes and unexpected paths preserved the previous build. The platform probe distinguished ordinal zero from lookup failure. | [seed](../../test/architecture/seed.test.ts) · [tarball checks](../../test/architecture/bootstrap.test.mjs) |
| G03 | The typed storage test rejected a crossed projection at the same position and rewound 4,096 rows three times. The checked reader retained references across 4,097 bodies. | [trial-storage](../../test/check/trial-storage.test.ts) |
| G04 | The standalone frontend accepted 202 modules. A changed return gave only `BODY02` at `model/range.ts:4:12`. The unchanged project passed again. | [self-check](../../scripts/check-portable.mjs) |
| G05 | The npm-based build and three successors agreed on all 227 files. The last two rebuilds ran in isolation without installed packages, global module lookup or TypeScript stripping. | [rebuild](rebuild.md) |

### Inside G04

The [17-part breakdown](../../spec/current/PLAN.md#g04-work-breakdown)
covers one portable frontend. The disk driver is outside the 202 inputs.

| Parts | Evidence |
| --- | --- |
| 01–03 | [Inventory](../../test/architecture/seed.test.ts) and [project export](../../scripts/frontend-project.mjs) classify 187 implementations and 15 host declarations with 98 operations. The portable source uses [native Tsonic features](compiler-source.md). |
| 04–07 | [Admission](../../test/cases/corpus/modules/inputs.json), [diagnostics](../../test/cases/corpus/syntax/diagnostics.json), [syntax](../../test/cases/corpus/syntax/source-surfaces.json) and [binding](../../test/cases/corpus/modules/modules.json) exercise the portable project path. |
| 08–11 | [Generic origins](../../test/cases/corpus/generics/origins.json), [signatures](../../test/cases/corpus/generics/static-signatures.json), [calls](../../test/cases/corpus/functions/calls.json) and [evaluation](../../test/cases/corpus/constants/calls.json) cover both successful selections and refusals. |
| 12–14 | The [reader](../../test/cases/corpus/modules/reader.json), [callback conversions](../../test/cases/corpus/closures/callback-retention.json) and [declaration consumer](../../test/public/declarations.test.mjs) exercise identity, ownership and API privacy. |
| 15–17 | [Check, change, restore](rebuild.md#check-the-frontend-on-its-own) verified the standalone project. Both compilers also rejected the same changed expression in the combined project. |

## Costs

The [current measurements](https://github.com/tsoniclang/tsonic-javascript/blob/main/test/cost/README.md#self-hosted-compiler-on-22-december-2026)
cover five alternating fresh runs per compiler on each input. On the
same frozen source, the original bootstrap compiler allocated 4.01 GB during checking,
the current self-build 2.26 GB and the historical TypeScript build 1.38 GB.
The median current self-build took 4.80 seconds on its own sources. The
14 generated operations ran between 1.00× and 2.43× their handwritten controls.

**Reader allocation remains above target.** A complete public traversal
took 0.306 ms against 0.320 ms. Reading 4,097 bodies took 7.706 ms
against 7.641 ms. Both timing results were within the 5% allowance,
while allocations exceeded the historical values by 6.7% and 5.3%
respectively. These figures use direct reader calls without test adapters.

### Historical comparison

The historical [operation report](https://github.com/tsoniclang/tsonic-javascript/blob/6e2a89df37472f38ff72c0decb48736b9d7fc44a/test/cost/README.md) gives every timing,
spread, allocation measurement and module size. A mutable field update
took 2.39× the handwritten control, interface dispatch 2.00×, local weak
upgrade 1.73×, checked arithmetic 1.50× and the scalar loop 1.45×.
The median of three compiler rebuilds was 4.39 seconds against 4.54
seconds for one seed run. The separate check allocated 4.10 GB against
1.36 GB, about three times as much at similar speed.

## Known limits

- **Platform.** The measured system was Linux x64 with Node 26.13.1. The packaged CLI and API also passed the pixel and source checks on Node 22.18.0, 22.24.0 and 24.24.0 on Linux x64.
- **Workers.** [Only documented handles](../handbook/embedding.md#workers) with transferable payloads can move between agents running the same build. Mutexes need a supported fixed layout. A receiver that dies before releasing a transferred owner leaks it. Cloning a raw interface value can silently discard methods and cleanup.
- **Build input.** The build verifies a [pinned npm tarball](rebuild.md#starting-compiler). Offline builds need a local copy.
- **Origins.** A generic [pair with ambiguous inputs](../handbook/views.md) needs explicit field origins. A returned callable or interface may retain an input. Use `owned<boolean>` for a factory flag when its result must be independent.
- **Sequences and errors.** The [JavaScript host](../handbook/embedding.md) advances and closes sequences and inspects error details. Source can catch and propagate an opaque `Error`.
- **Fixed arrays.** Construction, move, indexing and cleanup work. The checker refuses implicit and explicit array copies.
- **Scope.** The historical TypeScript build remains available for recovery and comparison. Dynamic `dyn` dispatch, CIL, Mojo and native compiler hosting are outside this JavaScript run.
