# JavaScript verification by case

[Compiler guide](../README.md) / [Rebuild commands](rebuild.md) / [Known limits](#known-limits)

**22 December 2026.** All 52 cases through G05 passed within the scope
below. The [frontend](https://github.com/tsoniclang/tsonic/tree/6d8543d7278b5901400040101dc6cdf2eec25a52) and [JavaScript target](https://github.com/tsoniclang/tsonic-javascript/tree/ef5b8df65345deaf6440e1c672035b8addc502e4) passed their
strict builds and 908 frontend and 115 target checks. A consumer installed
the packed frontend and repeated 749 of the frontend checks. There were
no skips. The 17 parts of G04 count as one case.

## How to read the results

The **seed** is the compiler built with TypeScript. The **rebuilt compiler**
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
The evidence for F01, G01 and G03 differs between compilers as detailed below.

[Inputs](#inputs) · [Values](#values) · [Specialization](#specialization) · [Ownership](#ownership) · [Resources](#resources) · [JavaScript](#javascript) · [Self-hosting](#self-hosting)


## Inputs

| Case | Observation | Representative checks |
| --- | --- | --- |
| A01 | Escaped names, nested generic closers and shifts parsed correctly. A bad token after CRLF and a supplementary character kept its UTF-16 position. | [source-surfaces](../../test/e2e/source-surfaces.test.ts) |
| A02 | Canonical imports resolved with the prelude off. Shadowing a conversion changed both recorder samples to 99. | [core](../../test/e2e/core.test.ts) · [f03](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/f03.test.mjs) |
| A03 | Equivalent paths selected one module. The checker rejected missing and competing mappings and illegal initialization cycles. | [modules](../../test/e2e/modules.test.ts) · [loading](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/loading.test.mjs) |
| A04 | The chosen application ran its own `main`. Library imports stayed idle. Errors in unused definitions still surfaced. | [libraries](../../test/e2e/libraries.test.ts) · [loading](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/loading.test.mjs) |
| A05 | An isolated client checked an in-memory project. Reversing inputs and crossing program identities exercised the public boundary. | [isolated](../../test/contracts/isolated.test.mjs) |
| A06 | Compiler decorators had no runtime call. Unknown and misplaced decorators failed at the source. | [source-surfaces](../../test/e2e/source-surfaces.test.ts) · [selection](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/selection.test.mjs) |

## Values

| Case | Observation | Representative checks |
| --- | --- | --- |
| B01 | A copied point changed independently. Moving a camera preserved its identity and consumed the sender's access. | [capabilities](../../test/e2e/capabilities.test.ts) · [selection](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/selection.test.mjs) |
| B02 | All eight integer widths admitted their endpoints and rejected adjacent out-of-range literals. The integer 9,007,199,254,740,993 stayed exact. | [literals](../../test/e2e/literals.test.ts) · [numeric](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/numeric.test.mjs) |
| B03 | Signed 8-bit addition wrapped 127 to −128. Checked overflow faulted. Division and remainder by zero retained distinct operations. | [integer-oracle](../../test/e2e/integer-oracle.test.ts) · [faults](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/faults.test.mjs) |
| B04 | Direct conversion to binary32 produced bits `0x5f000001` where double rounding would give `0x5f000000`. Ties, subnormals and signed zero were exercised. | [float-evaluation](../../test/e2e/float-evaluation.test.ts) · [numeric](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/numeric.test.mjs) |
| B05 | Absence selected the fallback. Zero, false and empty text survived. Equal JS numbers retained distinct union alternatives. | [coalesce](../../test/e2e/coalesce.test.ts) · [selection](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/selection.test.mjs) |
| B06 | Two suppliers returned areas 4 and 1 and ran their own drop hooks. Concrete calls and forwarded interface values used the selected method. | [interface-values](../../test/e2e/interface-values.test.ts) · [dispatch](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/dispatch.test.mjs) |
| B07 | Reversing declaration order preserved selection. An unresolved literal tie and incomparable candidates failed. | [calls](../../test/e2e/calls.test.ts) · [selection](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/selection.test.mjs) |
| B08 | The right-hand implementation computed 11. The operands ran left to right exactly once. | [operator-slots](../../test/e2e/operator-slots.test.ts) · [selection](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/selection.test.mjs) |
| B09 | Short circuiting skipped unreachable effects. Field and index assignments evaluated the receiver and selector before the right-hand side. | [location-contracts](../../test/e2e/location-contracts.test.ts) · [borrows](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/borrows.test.mjs) |

## Specialization

| Case | Observation | Representative checks |
| --- | --- | --- |
| C01 | Nested type constructors and a unary alias produced concrete fields. The checker rejected wrong argument kinds. | [type-constructors](../../test/e2e/type-constructors.test.ts) · [specialization](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/specialization.test.mjs) |
| C02 | One source use had distinct answers in two closed instances. A query with the wrong enclosing context failed. | [instances](../../test/e2e/instances.test.ts) · [dispatch](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/dispatch.test.mjs) |
| C03 | Compatible dimensions produced the full matrix product without operand mutation. An unused incompatible product failed. | [matrix-selection](../../test/e2e/matrix-selection.test.ts) · [f03](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/f03.test.mjs) · [selection](../../test/e2e/values-resolution.test.ts) |
| C04 | Empty storage was legal. An out-of-range constant failed at checking and a dynamic bad index raised a bounds fault. | [values-index-reads](../../test/e2e/values-index-reads.test.ts) · [specialization](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/specialization.test.mjs) |
| C05 | Widths 4, 4 and 8 returned first samples 1, 5 and 9 after 16 reads. Two width-1024 calls read 2,048 samples. | [static-signatures](../../test/e2e/static-signatures.test.ts) · [specialization](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/specialization.test.mjs) |
| C06 | Loops and recursion gave 42 at compile time and runtime. An external call reached indirectly still failed required evaluation. | [constant-calls](../../test/e2e/constant-calls.test.ts) · [specialization](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/specialization.test.mjs) |
| C07 | Same-key recursion closed. Constant cycles and growing specializations stopped. Exact and reduced limits exercised ten budget dimensions. | [limit-client](../../test/contracts/limit-client.mjs) · [specialization](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/specialization.test.mjs) |
| C08 | A downstream static expression specialized at two widths. Invalid indices retained the caller location. | [templates](../../test/e2e/templates.test.ts) · [specialization](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/specialization.test.mjs) |

## Ownership

| Case | Observation | Representative checks |
| --- | --- | --- |
| D01 | A mutable scalar parameter wrote 42 through the caller's field. Read-only access could not authorize a write. | [ownership-inputs](../../test/e2e/ownership-inputs.test.ts) · [places](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/places.test.mjs) |
| D02 | Moving a named owner consumed it. Reinstallation allowed subsequent use. Failure around call entry released the right owner. | [ownership-reinstall](../../test/e2e/ownership-reinstall.test.ts) · [cleanup](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/cleanup.test.mjs) |
| D03 | A returned mutable location selected caller storage. A write before failure remained visible to the handler. | [location-contracts](../../test/e2e/location-contracts.test.ts) · [borrows](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/borrows.test.mjs) |
| D04 | Distinct constant indices admitted simultaneous grants. Conflicting accesses to the same place failed. | [values-index-grants](../../test/e2e/values-index-grants.test.ts) · [borrows](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/borrows.test.mjs) |
| D05 | A view moved through a generic wrapper retained its backing. Escaping a local through that wrapper failed. | [generic-origins](../../test/e2e/generic-origins.test.ts) · [borrows](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/borrows.test.mjs) |
| D06 | A child grant suspended conflicting parent access. Ending the child allowed the parent to resume. | [ownership-access](../../test/e2e/ownership-access.test.ts) · [borrows](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/borrows.test.mjs) |
| D07 | Moving one field left its sibling readable. Restoring the field reenabled whole-object use without a premature drop. | [ownership-fields](../../test/e2e/ownership-fields.test.ts) · [cleanup](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/cleanup.test.mjs) |
| D08 | Read, write and consuming receivers preserved their grants. Receiver handoff followed the same failure boundary as argument handoff. | [ownership-owned-receiver](../../test/e2e/ownership-owned-receiver.test.ts) · [cleanup](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/cleanup.test.mjs) |
| D09 | Named callbacks and arrows agreed across 38 substitutions. A reader borrowed caller storage and a moved closure kept its own snapshot. | [callback-substitutions](../../test/e2e/callback-substitutions.test.ts) · [borrows](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/borrows.test.mjs) · [retention](../../test/e2e/callback-retention.test.ts) |
| D10 | A handler saw the replacement after a throw. Write permission through a returned location could not install shorter-lived backing. | [location-contracts](../../test/e2e/location-contracts.test.ts) · [borrows](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/borrows.test.mjs) |

## Resources

| Case | Observation | Representative checks |
| --- | --- | --- |
| E01 | Normal exits, returns, loop exits and throws released the live owners in order. A pending result superseded in a finalizer was released. | [terminal-ownership](../../test/e2e/terminal-ownership.test.ts) · [cleanup](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/cleanup.test.mjs) |
| E02 | With `b` installed before `a`, failures produced no release, `b` alone or the whole hook followed by `b` and `a`. | [ownership-field-faults](../../test/e2e/ownership-field-faults.test.ts) · [cleanup](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/cleanup.test.mjs) |
| E03 | Commit, rollback and failing commit each consumed the transaction once, including through generic forwarding. | [terminal-ownership](../../test/e2e/terminal-ownership.test.ts) · [cleanup](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/cleanup.test.mjs) |
| E04 | Within the documented worker layouts each of 67 rounds had one cleanup. Upgrade before the last release succeeded. Upgrade after zero or during cleanup failed. | [resource-grants](../../test/e2e/resource-grants.test.ts) · [shared](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/shared.test.mjs) |
| E05 | A second worker really waited on the mutex. A fault preserved the write and later acquisition returned 44. Reentry failed. | [resource-grants](../../test/e2e/resource-grants.test.ts) · [worker-locks](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/worker-locks.test.mjs) |
| E06 | Transfer and concurrent access required their own capabilities. An identity-bearing handle failed to clone and stayed usable locally. | [transfer-bounds](../../test/e2e/transfer-bounds.test.ts) · [shared](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/shared.test.mjs) |
| E07 | A live guard blocked suspension. Closing before delivery released a pending task result. Abandoning a sequence closed its frame. | [suspension](../../test/e2e/suspension.test.ts) · [suspension](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/suspension.test.mjs) |
| E08 | The signed minimum made zero C calls. An acknowledged call on −42 invoked the function once and returned 42. | [foreign-boundaries](../../test/e2e/foreign-boundaries.test.ts) · [foreign](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/foreign.test.mjs) |
| E09 | A real provider wrote the caller's location and preserved error identity. ABI and contract mismatches failed before publication. | [foreign-boundaries](../../test/e2e/foreign-boundaries.test.ts) · [foreign](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/foreign.test.mjs) |

## JavaScript

| Case | Observation | Representative checks |
| --- | --- | --- |
| F01 | The seed client walked six endpoint families, origins, uses, exits and cleanup in both orders. The rebuilt compiler reproduced entry summaries and output. | [traversal](../../test/contracts/traversal.test.mjs) |
| F02 | The target consumed the public package. Fresh Node processes imported ESM without starting the app. A public callable named `then` was refused. | [isolated](../../test/contracts/isolated.test.mjs) · [loading](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/loading.test.mjs) |
| F03 | The recorder reported `observe(42, 1, 5, 8)` and closed once on success and on injected failure. Removing the hook removed the close event. | [f03](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/f03.test.mjs) |
| F04 | Fourteen operations agreed with handwritten controls. Median ratios ranged from 0.68× to 2.39×. Allocation and timing details follow below. | [cost](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/cost.test.mjs) |
| F05 | Missing, stale and wrong-profile provider evidence stopped publication. Import probes detected startup work in dependencies. | [foreign-boundaries](../../test/e2e/foreign-boundaries.test.ts) · [foreign](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/foreign.test.mjs) |

## Self-hosting

| Case | Observation | Representative checks |
| --- | --- | --- |
| G01 | Direct seed tests reversed literal candidate order and checked separate ID domains. Rebuilt evidence includes matching summaries and emission. | [literal-ranking](../../test/check/literal-ranking.test.ts) |
| G02 | Strict packages built from clean trees. Real platform calls to `fits` returned true, true, false, false, distinguishing ordinal zero from lookup failure. | [seed](../../test/architecture/seed.test.ts) |
| G03 | Seed checks grew 4,096 rows and rewound trials. Rebuilt evidence includes summaries, platform growth and the repeated compiler builds. | [trial-storage](../../test/check/trial-storage.test.ts) |
| G04 | The standalone frontend accepted 202 modules. A changed return gave only `BODY02` at `model/range.ts:4:12`. The unchanged project passed again. | [self-check](../../scripts/check-portable.mjs) |
| G05 | All 226 files matched across four generations. Three rebuilds ran without seed packages, global module lookup or TypeScript stripping. | [rebuild](rebuild.md) |

### Inside G04

The [17-part breakdown](../../spec/current/PLAN.md#g04-work-breakdown)
covers one portable frontend. The disk driver is outside the 202 inputs.

| Parts | Evidence |
| --- | --- |
| 01–03 | [Inventory](../../test/architecture/seed.test.ts) and [project export](../../scripts/frontend-project.mjs) classify 187 implementations and 15 host declarations with 98 operations. The common syntax passed the standalone check. |
| 04–07 | [Admission](../../test/e2e/inputs.test.ts), [diagnostics](../../test/e2e/diagnostics.test.ts), [syntax](../../test/e2e/source-surfaces.test.ts) and [binding](../../test/e2e/modules.test.ts) exercise the portable project path. |
| 08–11 | [Generic origins](../../test/e2e/generic-origins.test.ts), [signatures](../../test/e2e/static-signatures.test.ts), [calls](../../test/e2e/calls.test.ts) and [evaluation](../../test/e2e/constant-calls.test.ts) cover both successful selections and refusals. |
| 12–14 | The [reader](../../test/e2e/reader.test.ts), [callback conversions](../../test/e2e/callback-retention.test.ts) and [declaration consumer](../../test/contracts/declarations.test.ts) exercise identity, ownership and API privacy. |
| 15–17 | [Check, change, restore](rebuild.md#check-the-frontend-on-its-own) verified the standalone project. Both compilers also rejected the same changed expression in the combined project. |

## Costs

The [operation report](https://github.com/tsoniclang/tsonic-javascript/blob/6e2a89df37472f38ff72c0decb48736b9d7fc44a/test/cost/README.md) gives every timing,
spread, allocation measurement and module size. A mutable field update
took 2.39× the handwritten control, interface dispatch 2.00×, local weak
upgrade 1.73×, checked arithmetic 1.50× and the scalar loop 1.45×.
The median of three compiler rebuilds was 4.39 seconds against 4.54
seconds for one seed run. The separate check allocated 4.10 GB against
1.36 GB, about three times as much at similar speed.

## Known limits

- **Platform.** The measured system was Linux x64 with Node 26.13.1. The declared minimum Node 22.18 was untested in this run.
- **Workers.** [Only documented handles](javascript.md#dedicated-workers) with transferable payloads can move between agents running the same build. Mutexes need a supported fixed layout. A receiver that dies before releasing a transferred owner leaks it. Cloning a raw interface value can silently discard methods and cleanup.
- **Evidence.** Full typed traversal and direct storage tests for F01, G01 and G03 ran on the seed. The rebuilt compiler provided summaries, identical emission, platform observations and clean rebuilds.
- **Origins.** A generic [pair with ambiguous inputs](ownership.md#stored-views-and-replacement) needs explicit field origins. A returned callable or interface may retain an input. Use `owned<boolean>` for a factory flag when its result must be independent.
- **Sequences and errors.** The [JavaScript host](javascript.md) advances and closes sequences and inspects error details. Source can catch and propagate an opaque `Error`.
- **Fixed arrays.** Construction, move, indexing and cleanup work. The checker refuses implicit and explicit array copies.
- **Scope.** The seed remains available pending a separate retirement decision. Dynamic `dyn` dispatch, CIL, Mojo and native compiler hosting are outside this JavaScript run.
