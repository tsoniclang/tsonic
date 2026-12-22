# Verification contract

See the [JavaScript verification record](../../docs/guide/verification.md) for measured results and limits on 22 December 2026.

These are required tests, **not** results of an implementation. Each row
specifies a distinguishing pair or an observable trace. A green suite
without the stated observations does not close the row. The IDs cross-link
the [decision index](README.md) and [plan](PLAN.md).

## Harness boundaries

- **P00:** install from the lockfile without a sibling compiler. Build the
  strict seed and test its real emitted modules. Check the portable and
  platform source inventory, including type-only dependencies. The root
  and private module paths must not resolve as package exports. This gate
  certifies foundations only; it is not a substitute for a source check.
  At P01 require the real public entry and continue denying private paths.
- **Unit:** invoke the actual owning component with its smallest legal
  typed inputs. Assert exact facts and exits, not incidental internal
  object dumps. Check each exported contract from a separately built client
  against fresh declarations. Require invalid cross-domain uses to fail.
- **Host end to end:** in-memory project or a real directory through the one
  adapter, through checking, to the public source reader or diagnostics.
  No target installed. Inspect the actual node, selected binding, typed
  arguments, grant dependencies, effects, exits and source location.
  Include forged same-spelling negatives. Do not replace these assertions
  with comparisons against a target compiler.
- **Target end to end:** consume the same accepted project, emit a clean JS
  project, start a separate Node process and compare values, exact events,
  exit status and absence of unrequested work with independent expectations.
  Do not use a mock checked program to claim source-to-execution success.
- **Counterexamples:** isolate the change that should flip the result.
  A negative must fail at the intended operation with a stable category and
  related cause. An unrelated earlier rejection is a failed test. Source
  rejection exposes no checked result. Target rejection exposes no output
  project and must leave the source result valid. Invalid input and resource
  refusal are distinct outcomes.

## A. Inputs, syntax and independence

| ID | Required observation | Opposite or edge |
| --- | --- | --- |
| A01 | Parse signed minima, separators, escaped identifiers, nested `>>` generic closers, shift and comparison, decorated class, `this` parameter and `using`; source text and exact ranges survive. | Check `SYN11` on exactly `\q`, `\z` or `\/`, including in module paths. Keep `SYN09` and `SYN10` for unterminated and malformed strings. Bad separators and excessive depth stop at a real location. CRLF plus a non-BMP character before the error locates it correctly. |
| A02 | Default prelude, explicit canonical import with prelude disabled and renamed re-export select one definition. | Same-shaped local `int32`, foreign `unsafe` and noncanonical operator keys do not gain intrinsic behavior. Missing import with prelude off is diagnosed. |
| A03 | Two resolved paths to one module agree. A declaration cycle can call in both directions. A library import causes no startup action. | Two package instances stay distinct. Missing export, type-only value use, runtime top-level call/initializer, unresolved forward cycle and cyclic constants have different causes. |
| A04 | Application entry is the selected exported `main`; library roots have no implicit execution. Diagnose an invalid unused function in the source closure. | Missing or ambiguous roots, forged manifest mapping, duplicate module ID and invalid UTF-8 fail before publication. Side-effect import, ambient global and mutable module state fail. |
| A05 | Run pure checker from a clean client on an input without a compiler SDK, target, file service or process globals being read. | Injecting a same-ordinal foreign reference or a fabricated use into a reader cannot yield a successful answer. Reordered queries and input enumeration preserve meanings and diagnostics. |
| A06 | Modern selected compiler decorator at its legal site has no runtime call. Ordinary library names preserve case. | Runtime decorators, duplicate decorators, parameter decorators, legacy builder/marker forms, namespace merging, class inheritance, unchecked member lookup, type assertions and `var` are not alternative paths. |

**A01 — string and return boundaries.** Decode both quote escapes, a literal
backslash, control characters, a continued line and `\uD83D\uDE00`. Accept
multiline expressions begun on the return line, bare returns before a
statement keyword and explicit `return;`. Check `SYN12` at each expression
starter after a line break, including inside a comment and in a void
function. Keep `using` declarations separate from `using()`. Check both
`SYN11` and `SYN12` at zero diagnostic budget.

**A03/A05 — one resolver.** Use identical logical inventories from disk
and memory. Resolve `./point.js` and `./geometry/../point.js` to the same
declaration, then resolve the same package spelling from two independent
dependency mappings to distinct declarations. Exercise a missing target
and two competing destinations. The same authored positions must fail
even if a matching file exists outside the inventory.

## B. Values and selection

| ID | Required observation | Opposite or edge |
| --- | --- | --- |
| B01 | `Point` opt-in copies independently (1,2); `Camera` transfer preserves identity. Scalar `move` consumes even if target copies. | No silent duplication of an ordinary class, explicit shared owner or copied exclusive view. Reject reusing an owner after move. |
| B02 | Context-free defaults are int32/float64. Verify every width at minimum, maximum, one inside and one outside; exact 9007199254740993 in uint64. | No context-free widening, lost separator digits or implicit conversion of an established int16 to int32. Signed literal minimum differs from negating an already typed value. |
| B03 | int8 127 + 1 gives −128, uint8 255 + 1 gives 0; checked case faults; 2147483647 squared in int32 gives 1. | Zero divisor, signed min/−1 in both modes, min%−1, excessive counts, negative remainder, checked narrowing, nonfinite float conversion. Preserve error exit and cleanup. |
| B04 | Test ties on both sides, subnormals, NaN comparisons, infinities and signed zero. Binary32 (16777216+1)−16777216 yields 0. Direct conversion of uint64 9223372586610589697 yields 9223373136366403584. | Via binary64 yields 9223372036854775808 and is wrong. Reject an overflowing finite literal. Compare selected bits before and after emission and required evaluation. |
| B05 | `null` and `undefined` select one arm. Zero, false and empty text do not trigger fallback. Exact and partial pair tests give (true,true), (false,true), (false,false). | Same JS Number value under int32 and float64 arms remains distinct. Test a side-effecting discriminator once even for a known result. A write invalidates earlier narrowing. |
| B06 | Declared nominal conformance and both required constraints select actual implementations. | Matching shape alone, weaker receiver permissions, swapped result origins or one missing bound fails. A template without a caller still fails if it uses an undeclared operation. |
| B07 | Select `int16` with explicit argument, selected default int32 if offered, and the same result after reversing declarations. | `int16`/`uint16` literal tie; incomparable two-argument costs; invalid chosen borrow; result-only overload; no second attempt to evade a safety failure. |
| B08 | A row times a column computes 11; each operand runs once left-to-right. Right-owned operator works without operand reversal. | Reverse order without a slot, unrelated declaration, counterfeit key and two equally good owners fail. A shared candidate reached from both operands appears once. |
| B09 | Short-circuit and coalescing skip runtime work. Compare exact field/index and RHS counters for plain and compound assignment, including failure. | Earlier fault leaves later operand unread. An invalid ordinary unchosen arm still fails checking. No repeated base evaluation, speculative call or implicit string coercion. |

**B05/C02 — partitions.** Run the [project example](VALUES.md) with a
disjoint arm, a root union and an overlapping union. Inspect the false
partition in each, including the empty one. In a separate test distinguish
`Box<int32>` from `Box<int32 | string>` and match both with `Box<_>`.
Ensure an effectful subject is read once even for a known match.

**B07 — stability.** Use overloads taking a scalar and its optional union:
choose the union for an unknown input and the scalar after a presence test.
Reject the [two-call loop](CHECKER.md) and its three-cell variant
`step(a.value, b); step(b.value, c); step(c.value, a);` with all three
initially present. Require a diagnostic showing the selection cycle,
not work exhaustion, a candidate-dependent borrow failure or a broader
winner. Reverse declaration and inspection order. Independent presence
tests inside the loop must select the narrow calls on their taken edges.
An unrelated write or identical invalidation across all candidates
must not itself cause a cycle.

## C. Generics and compile-time execution

| ID | Required observation | Opposite or edge |
| --- | --- | --- |
| C01 | `Twice<Box,int32>` and a unary alias over a two-argument family expand correctly without constructor objects. | Wrong arity/kind, restricted constructor in an unrestricted slot, implicit partial application, circular synonym and invented inverse of a non-injective alias fail. |
| C02 | One generic use has separate semantic answers in two closed instances and a symbolic answer in its template. Query in both orders. | Same node plus wrong enclosing substitution cannot resolve. No cross-session leakage or key collision across type, kind and static arguments. |
| C03 | Matrix multiplication with rows [1,2,3], [4,5,6] and right rows [1,2,3,4], [5,6,7,8], [9,10,11,12] yields [38,44,50,56], [83,98,113,128]. | Reject mismatched inner dimensions even when outer shape fits. Distinct unconstrained N and M cannot be unified by assuming a future caller. |
| C04 | Empty fixed array is legal, `Fin<0>` has no occupant. Length 4: 0 and 3 valid, 4 rejected, `Fin.from<4>(4)` absent. | Invalid static index, dynamic out-of-range fault and wrong Fin extent have distinct behavior. Two bounded indices can still alias. No default-created handle. |
| C05 | Calls at widths 4,4,8 return initial samples 1,5,9, count 16. Width 1024 twice reads 2048. Ordinary input remains runtime. | No specialization on an ordinary literal, no static microphone read, no skipped second execution. Repeated exact demand shares definition, not runtime result. |
| C06 | Required evaluation of a loop, local mutation, recursion and a checked scalar operation produces the same exact typed result as ordinary execution. | File/time/random/native/unsafe/suspension effects reached directly or indirectly fail. No escaping evaluator storage, silently materialized reference or runtime fallback. |
| C07 | Same-key runtime recursion closes. A constant cycle is diagnosed with the chain; changing-key infinite expansion and excessive evaluation exhaust the appropriate limits. | For each budget use exact measured demand, one below and earlier cuts. No later demand, allocation or public partial value after refusal. Repeat with different diagnostic read order. |
| C08 | Check a library template with downstream arguments, including a static expression requiring specialization; execute at two concrete widths. | An invalid universally typed operation fails at definition; a closed size-dependent violation identifies both its use and instantiation site. |

**B06/B07/C02 — selection versus fulfillment.** Check the
[display example](GENERICS.md) with string and int32. Both call the
ordinary generic declaration. The direct int32 tie fails in a separate
project. Also inspect two concrete implementations of a single selected
interface requirement. No target searches the family again.

**B06/F01/F04 — one interface, two suppliers.** Use the
[Shape example](GENERICS.md#interface-values).

- **Frontend:** Inspect `measure<Tile>` and `measure<UnitSquare>` for
  different direct entries. Inspect `read` for **one** receiver use and
  one closed slot, not two specialized copies of the body. Follow both
  original constructions to their claims and implementation entries.
  Reverse read order and cross a claim with a foreign requirement.
  Forward an existing Shape through `measure<Shape>` with no new witness.
  Supply Tile to `Tile | Shape` and `Shape | null`; require respectively
  the Tile and Shape arms. Matching Shape must not uncover a hidden Tile.
  Check `comptime(read(pick(true)))` = 4 and the false case = 1.
- **Counterexamples:** Reject shape-only matches, crossed type arguments,
  widening Tile storage to `mut<Shape>`, a caller-visible loan into a dead
  temporary, and concealed mandatory cleanup. Accept the same mutation
  through a real Shape slot. Check that concrete-self operands and method
  binders still work through bounds but not as interface values. Prefer
  an exact overload; tie two equally applicable interface destinations.
  Adding a same-named user type grants no compiler role.
- **Emitted JS later:** Vary the flag at runtime. Observe 4 and 1, one
  receiver evaluation per call, and no second selection. Repeat with a
  mutable receiver that writes then throws, and owning implementations
  with distinct drop traces. Observe the actual write and exactly one
  release per owner. Inspect dispatch cost separately from the direct path.

**B03/C04/C06/D04 — one constant boundary.** For a four-element array,
test index four and for a 32-bit shift test count 32. Require static
rejection for literals, named module constants, static arguments, chains
of immutable scalar locals, built-in sums and successful explicit
`comptime` results. Use two different valid constants to borrow distinct
elements, then collide them. Repeat with mutable locals, ordinary calls
returning the same integers and user-defined operators: no static
disjointness, and an actually reached invalid operation faults at runtime.
An ordinary division by zero inside a skipped branch must not become a
compile-time failure through folding. Any optimization must preserve these
source outcomes.

## D. Ownership and access

| ID | Required observation | Opposite or edge |
| --- | --- | --- |
| D01 | Read, exclusive and taking functions receive the intended authority. Caller sees actual write; owning callee may mutate even after transfer from `const`. | No mutation through const, default read or moved owner. Refuse two conflicting actuals, including receiver/argument. `copy` requires capability. |
| D02 | Transfer consumes a named owner, fresh constructor passes directly, valid mutable reinitialization reopens use. | Refuse implicit take, double take, move from a loan and use after move on one incoming branch. Include zero iterations and loop back edges. |
| D03 | Infer unambiguous result including `this`. Multiple possible origins retain both inputs. Exclusive result writes to actual selected place. | Missing origin, unrelated local, wrong backup, mut from read, write to either possible origin before last use. No receiver preference. |
| D04 | Disjoint direct fields and constant indices accept; exercise ordinary two-argument operation with indices 2 and 65000 of length 65536. | Same cell, parent and part, arbitrary dynamic pair and alias through a method reject. Index range alone is not separation. |
| D05 | Move a view through a wrapper and return it while the input lives. Nested views keep exact field-level origins, including same-type inputs. | Escape of an expiring local/temporary, lifetime extension via an identity object, forged mapping and reversed assignments fail. |
| D06 | An exclusive editor reborrows into a child, uses child, then resumes parent. An unrelated sibling remains usable. | No implicit copy of a mutable return; reject copied editor, duplicate exclusive loan, early parent use or escape via a generic container. |
| D07 | Move mutable owned field, read sibling, restore and return whole. Test with and without custom cleanup. | Missing restoration on normal, early and exceptional paths; moving from a borrowed parent; double read of missing field. No dummy replacements. |
| D08 | Read, mutable and consuming methods plus method returning from receiver or parameter. | Calling a consuming method on a nonimplicit named owner without transfer, mutation through const, invalid detached receiver and forged origin fail. |
| D09 | Returned reader retains input, moved arrow owns capture, exclusive callback updates caller state and restores its grant. | Return a loan of a local, retain borrowed closure indefinitely, discard mandatory completion via capture, erase write-call requirement or transfer a capture twice. |
| D10 | Replacing mutable storage on a throwing path preserves initialization and original lifetime constraints. A handler observes the write. | Reject storing a shorter loan, losing a guard dependency or optimizing by value-result writeback on normal return only. |

**D01/D06/F04 — exact writes.** In the [update example](OWNERSHIP.md)
pass an int32 to a read of the optional union but not to `clear`.
Check the narrowed payload write and subsequent whole-slot clear as
distinct paths. Remove the guard and require rejection. Hold a returned
payload loan across an attempted arm switch and then use it; reject the
switch. Allow it after last use. Test the same constraints on receiver,
field, array element and stored grant. When the callee increments 41
and then fails, the handler sees the int32 case containing 42, not a
restored copy. No new presence test in emitted code.

**D09/F01/F04 — callable endpoint.** In one project, inspect and execute:

```ts
function run(f: () => int32): int32 { return f(); }

function choose(first: boolean): int32 {
    if (first) return run(() => 1);
    return run(() => 2);
}
```

Require one checked `run` entry, one invocation through the parameter
use and results 1 and 2 respectively. Check evaluation of an effectful
callee before its arguments, exactly once. Pass a closure with a write
capture to an exclusive callable parameter and check the write even
before failure; reject the same closure under a read-call promise.

## E. Resources, concurrency and native contracts

| ID | Required observation | Opposite or edge |
| --- | --- | --- |
| E01 | Observe scope order on fallthrough, early return, break, continue, error, nested finally and overwrite. No cleanup after transfer at the old site. | Test conditional move with cleanup on only the non-transfer path, receiver/argument failure before and after handoff, pending result replaced by finally. |
| E02 | Install b before a. Failure before either, between, after both: respectively no release, b only, whole/b/a. | Fail inside each initializer and after validation. No prefix-count shortcut, double release or partially initialized receiver exposure. |
| E03 | Commit, rollback and failing commit each consume once. Forwarding through a generic preserves the obligation. | Refuse abandonment, retry, overwrite, dropped pending argument, silent sharing, incomplete terminal method and failed construction losing a nested obligation. |
| E04 | Two strong handles release the payload once; upgrade works before zero and fails after. Exercise simultaneous last release and upgrade with synchronized observers. | No GC timing, resurrection, assumptions about uniqueness from identity, or strong cycle cleanup claim. No race certification from sequential simulation. |
| E05 | Mutate only the contracted atomic cell or guarded payload. Test static reentry, dynamic alias reentry, legitimate contention, thrown body and next acquisition. | Capture/return guarded loan, release twice, ordinary const field write, second same-owner grant and guard escaping through a generic fail. |
| E06 | Transfer-only payload, concurrent read-safe payload, correctly guarded transferable payload. Check capture modes and cleanup site. | Shared handle does not make payload safe; nontransferable payload inside mutex stays restricted. No unchecked declaration of either capability. |
| E07 | Dead loan before await, scoped guard before yield, movable owned state across suspension. Observe close on error, cancellation and pre-first-resume abandonment. | Reject live loan, retained view, guard needed only by cleanup, borrowed deferred generator argument or mandatory resource without close path. |
| E08 | Correctly bound local unsafe call checks the minimum, returns absence without calling C, and returns 42 for −42. No closure generated. | Unsafe overload without acknowledgement, ordinary same-named function, permission in a nested callback, bad receiver and fake binding. Never execute a known-invalid native call. |
| E09 | Distinct foreign success and failure contracts, real provider and exact ABI check; preserve identity, origin and storage for duration. | Misdeclared retention, missing provider, wrong package revision, address outliving its grant and unsafe function escaping as safe are refused at their respective owners. |

**E03 — drop authority.** Replace a dropping receiver through a helper
that overwrites its whole mutable argument. Even if a field is cleared
first to ensure the next hook would stop, require rejection before
execution, not a second release. Repeat through a reborrow and a callback.
Allow a helper restricted to field updates and release of a different
owner. Observe one release on returning paths. Reject suspension and
escaping errors. Check a non-failing loop depending on an external
condition without demanding a termination proof; never run a hanging
negative. Required evaluation still has its own finite limits (C07).

## F. Publication and JS acceptance

| ID | Required observation | Opposite or edge |
| --- | --- | --- |
| F01 | Public consumer enumerates every module, declaration, checked use, selected endpoint, result mapping, completion and exit twice in different orders with identical answers. | Crossed identities or private unfinished candidates never produce a usable operation. A rejected program has no target entry. |
| F02 | Independent JS build imports public checked interfaces only. Actual generated ESM runs in a fresh Node process outside the compiler tree. | No TSTS checker, TS printer, old package entry, compiler runtime, undeclared global or target IO in the frontend. |
| F03 | First integrated project below produces 42,1,5,8,1 and one invocation of its entry. Import-only run has no events. | Change the matrix dimension, shadow the conversion, conflict actuals, remove cleanup or supply wrong provider; identify the exact phase that must reject or the observation that changes. |
| F04 | JS parity for numeric boundaries, closures, branches, borrow writes on failure, partial construction, operator and argument order. Verify exact release trace and emitted operation costs. | Detect double rounding, boxed monomorphic values, runtime static dispatch, callback masquerading as permission and proxy-based access. |
| F05 | Publish the supported target profile with precise provider requirements. Verify every accepted arrangement including disposal and real provider progress. | Reject an unavailable platform implementation without reclassifying a valid source or routing through a substitute backend. |

**F03/F05 — import-only conformance.** In fresh processes observe the
provider and the generated library separately before calling any operation.
Use a bad provider that performs output on load, then one whose dependency
does it. Both fail provider conformance. Check rejection of an unqualified
binding before output, with the same source result accepted. In a matching
provider expose the action explicitly: no events on import or first
unrelated call, one event at the authored initialization call.

## Integrated witness F03

These source units form the minimal complete application. Use the canonical
prelude. Resolve the `.js` specifiers to the corresponding source units.
The only extra input is the example library's two source contracts and the
selected JS observation provider. The final observation is the **count**
of close events, not a constant printed by the program.

**fixtures.ts**

```ts
import { closed } from "./events.js";

export class Pixel {
    red: int32;
    constructor(red: int32) { this.red = red; }
}

export class Microphone {
    count: uint32;
    constructor() { this.count = 0; }
    read(this: mut<Microphone>): float32 {
        this.count += 1;
        return float32(this.count);
    }
}

export class Recorder {
    @drop
    release(this: mut<Recorder>): void { closed(); }
}
```

**events.ts**

```ts
export declare function observe(red: int32, first: float32, second: float32, count: uint32): void;
export declare function closed(): void;
```

Bind the two exact declarations to the test sink. Both are synchronous,
read-only with respect to inputs, no retention, callback or transfer,
not eligible for compile-time execution, no unsafe caller obligation.
`closed` is non-failing; `observe` may fail after recording its arguments.
Have the JS provider append one event per call and expose the ordered
events to a separate test observer. In the failure mode record and then
raise a declared language error. Neither host nor compiler observes the
sink while compiling.

**samples.ts** imports `Microphone` from `"./fixtures.js"` and `FixedArray`
from the selected collections library. Define and export precisely the
`readSamples` function in [Generics](GENERICS.md), with that function's
`N extends comptime<uint32>` parameter. The project's canonical collections
library supplies the fixed-storage operations, not an additional observation
provider.

**main.ts**

```ts
import { Pixel, Microphone, Recorder } from "./fixtures.js";
import { observe } from "./events.js";
import { readSamples } from "./samples.js";

function advance(target: mut<int32>): void { target += 1; }

export function main(): void {
    let pixel = new Pixel(41);
    let source = new Microphone();
    const recorder = new Recorder();
    advance(pixel.red);
    const first = readSamples<4>(source);
    const second = readSamples<4>(source);
    observe(pixel.red, first[0], second[0], source.count);
}
```

Inspect two distinct uses calling one width-4 specialization, two live
runtime calls, exactly eight microphone operations, field mutation in
caller storage, no release before `observe`, and release even on an injected
error from `observe`. Expected trace on success: `observe(42,1,5,8)`,
`closed()`, successful exit. On failure: the same two events, then the
original failure reaches the driver. An import without the launcher logs
nothing. A JS printer that simply preserves the input syntax
cannot satisfy this test. Include separate B08/C03 matrix files in this
project as a second variant; import their definitions into the entry's
source closure. Their shape opposite must fail **even if unused by main**.

## G. Compiler construction and self-hosting

Use the [G04 work breakdown](PLAN.md#g04-work-breakdown) to track the
portable sources, library contracts and the two self-check outcomes.

| ID | Required observation | Opposite or edge |
| --- | --- | --- |
| G01 | A small client invokes each real decision owner with typed inputs, without constructing a global checker. Correct output flows into the normal pipeline. | A test of overload ranking must not need IO, a complete checker object, a real backend or a mutation of the winning argument. Test crossed type and declaration IDs. |
| G02 | Build the portable compiler units with the strict seed during bootstrap, then with the self-hosted compiler after retirement. Run the same text and collection contracts on the actual platform bindings. Test the `fits` boundary tuple in Self-hosting; require true, true, false, false. | No SDK decision imports, erased type tricks, alternate seed grammar or second implementation of inference. Non-BMP spans and numeric boundaries remain exact. |
| G03 | Grow the syntax, type and use tables under a real parse/check. Revisit first, middle and last references; trial state is released and winners survive. | No pointers retained into grown buffers, per-node closure creation, accidental vector copy, domain erasure or whole-program cloning. Inspect hot-path allocation. |
| G04 | Check the actual portable frontend as ordinary input with complete library contracts. The self-check and a modified compiler file with a genuine error give the expected distinct results. | No filename exception, pretyped compiler AST, declaration-only substitute for a body or exclusion of a difficult module from the portable closure. |
| G05 | Starting from the seed during bootstrap and the identified compiler thereafter, emit the compiler including the JS target. That emitted compiler rebuilds from the same input and passes the same accepted and rejected projects; compare deterministic artifacts and emitted runtime traces. | No call back to the seed, no second emitter, no implementation use of target-only ambient services. Mutate one source and require the diagnostic to change. |
| G06 | Future CIL and Mojo hosts separately rebuild the same portable compiler and compile the same projects. Measure row layout, indexing, scanning, type specialization, flow and emission against handwritten equivalents. | A different frontend source tree, native port of an algorithm, nominal ID boxing, borrowed pointer across growth or missing target performance evidence prevents admission. |

**G02/G04/G05 — portable results.** Exercise a real scalar success of zero
versus failure, then inspect exactly one payload in each public outcome.
During bootstrap use the same consuming source under both builds. A pair
of erased generic tests cannot distinguish variants. Repeat the self-build with only the
identified self-built compiler and platform bindings before retiring the
stock seed; the rebuilt compiler must reproduce the observations.

G01–G03 apply as code is written. G04 closes with the frontend. G05 belongs
to the JavaScript endpoint. G06 is a future native-host gate, not a reason
to start other backends now.

## Review and performance evidence

For each implemented row keep the smallest test, original input, actual
observations, relevant compiler/runtime revisions, build command, exit and
resource result. Reuse valid results only for identical relevant inputs.
Inspect generated operations before timing. Compare with idiomatic handwritten
equivalents on the same machine, inputs, process setup and warm-up. Report
absolute times, spread, allocations and output size. Separate compilation,
module load and repeated execution. Never trade a correctness case for speed,
or impose a runtime check to satisfy a compile-time assertion.
