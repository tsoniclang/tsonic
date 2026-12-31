# Required observations

Keep a test if it checks a promise of the specification or handbook, a defect that occurred, or a result an ordinary program can depend on. Apply this rule to existing and new tests alike. Remove tests whose only purpose is to reach a line or branch. Keep one exact boundary test for each kind of limit.

Each row names what must be observed for one or more decisions of the [index](../docs/language/README.md#decision-index), and an opposite that must be refused or must behave differently. The last column names cases that show it. The [case corpus](../compilers/shared/test/cases/corpus) has more cases for most rows.

- A refused program must fail at the intended operation with its own code. An earlier unrelated finding does not count.
- An accepted case with calls also runs: in the interpreter of the compiler, and as emitted JavaScript in a separate process.
- A row about time or threads needs a run with a real provider. A sequential simulation does not show it.

## A. Inputs, syntax and independence

| ID | Required observation | Opposite or edge | Cases |
| --- | --- | --- | --- |
| A01 | Parse signed minima, separators, escaped identifiers, nested `>>` generic closers, shift and comparison, decorated class, `this` parameter and `let`; source text and exact ranges survive. | Check `SYN11` on exactly `\q`, `\z` or `\/`, including in module paths. Keep `SYN09` and `SYN10` for unterminated and malformed strings. Bad separators and excessive depth stop at a real location. CRLF plus a non-BMP character before the error locates it correctly. | [syntax/source-surfaces](../compilers/shared/test/cases/corpus/syntax/source-surfaces.json) |
| A02 | A default name, a direct import and a renamed re-export select one declaration. Check every home, aliases, empty lists, dependencies, overlap, forged `lang:` claims and generated text. | Same-shaped local `int32`, foreign `unsafe` and noncanonical operator keys do not gain intrinsic behavior. An own declaration comes first. An import of a module `tsonic/…` is diagnosed. | [numbers/core](../compilers/shared/test/cases/corpus/numbers/expressions/core.json), [modules/language-names](../compilers/shared/test/cases/corpus/modules/names/language-names.json) |
| A03 | Two resolved paths to one module agree. A declaration cycle can call in both directions. A library import causes no startup action. | Two package instances stay distinct. Missing export, type-only value use, runtime top-level call/initializer, unresolved forward cycle and cyclic constants have different causes. | [modules/modules](../compilers/shared/test/cases/corpus/modules/projects/modules.json), [modules/missing-names](../compilers/shared/test/cases/corpus/modules/names/missing-names.json), [modules/forwarded-exports](../compilers/shared/test/cases/corpus/modules/names/forwarded-exports.json) |
| A04 | Application entry is the selected exported `main`; library roots have no implicit execution. Diagnose an invalid unused function in the source closure. | Missing or ambiguous roots, forged manifest mapping, duplicate module ID and invalid UTF-8 fail before publication. Side-effect import, ambient global and mutable module state fail. | [modules/libraries](../compilers/shared/test/cases/corpus/modules/descriptions/libraries.json) |
| A05 | Run pure checker from a clean client on an input without a compiler SDK, target, file service or process globals being read. | Injecting a same-ordinal foreign reference or a fabricated use into a reader cannot yield a successful answer. Reordered queries and input enumeration preserve meanings and diagnostics. | [public/isolated](../compilers/shared/test/public/isolated.test.mjs) |
| A06 | Modern selected compiler decorator at its legal site has no runtime call. Ordinary library names preserve case. | Runtime decorators, duplicate decorators, parameter decorators, legacy builder/marker forms, namespace merging, class inheritance, unchecked member lookup, type assertions and `var` are not alternative paths. | [syntax/source-surfaces](../compilers/shared/test/cases/corpus/syntax/source-surfaces.json) |

**A01 — string and return boundaries.** Decode both quote escapes, a literal
backslash, control characters, a continued line and `\uD83D\uDE00`. Accept
multiline expressions begun on the return line, bare returns before a
statement keyword and explicit `return;`. Check `SYN12` at each expression
starter after a line break, including inside a comment and in a void
function. Reject `using` declarations and accept a bound `using()`. Check both
`SYN11` and `SYN12` at zero diagnostic budget.

**A03/A05 — one resolver.** Use identical logical inventories from disk
and memory. Resolve `./point.js` and `./geometry/../point.js` to the same
declaration, then resolve the same package spelling from two independent
dependency mappings to distinct declarations. Exercise a missing target
and two competing destinations. The same authored positions must fail
even if a matching file exists outside the inventory.

## B. Values and selection

| ID | Required observation | Opposite or edge | Cases |
| --- | --- | --- | --- |
| B01 | `Point` opt-in copies independently (1,2); `Camera` transfer preserves identity. Scalar `move` consumes even if target copies. | No silent duplication of an ordinary class, explicit shared owner or copied exclusive view. Reject reusing an owner after move. | [generics/capabilities](../compilers/shared/test/cases/corpus/generics/bounds/capabilities.json) |
| B02 | Context-free defaults are int32/float64. Verify every width at minimum, maximum, one inside and one outside; exact 9007199254740993 in uint64. | No context-free widening, lost separator digits or implicit conversion of an established int16 to int32. Signed literal minimum differs from negating an already typed value. | [numbers/literals](../compilers/shared/test/cases/corpus/numbers/expressions/literals.json), [numbers/integer-ranges](../compilers/shared/test/cases/corpus/numbers/integers/ranges.json) |
| B03 | int8 127 + 1 gives −128, uint8 255 + 1 gives 0; checked case faults; 2147483647 squared in int32 gives 1. | Zero divisor, signed min/−1 in both modes, min%−1, excessive counts, negative remainder, checked narrowing, nonfinite float conversion. Preserve error exit and cleanup. | [numbers/integer-oracle](../compilers/shared/test/cases/corpus/numbers/integers/oracle.json) |
| B04 | Test ties on both sides, subnormals, NaN comparisons, infinities and signed zero. Binary32 (16777216+1)−16777216 yields 0. Direct conversion of uint64 9223372586610589697 yields 9223373136366403584. | Via binary64 yields 9223372036854775808 and is wrong. Reject an overflowing finite literal. Compare selected bits before and after emission and required evaluation. | [numbers/float-evaluation](../compilers/shared/test/cases/corpus/numbers/floats/evaluation.json) |
| B05 | `null` selects the absence arm. Zero, false and empty text do not trigger fallback. Exact and partial pair tests give (true,true), (false,true), (false,false). | Same JS Number value under int32 and float64 arms remains distinct. Test a side-effecting discriminator once even for a known result. A write invalidates earlier narrowing. | [unions/coalesce](../compilers/shared/test/cases/corpus/unions/coalesce.json) |
| B06 | Declared nominal conformance and both required constraints select actual implementations. | Matching shape alone, weaker receiver permissions, swapped result origins or one missing bound fails. A template without a caller still fails if it uses an undeclared operation. | [interfaces/values](../compilers/shared/test/cases/corpus/interfaces/values.json) |
| B07 | Select `int16` with explicit argument, selected default int32 if offered, and the same result after reversing declarations. | `int16`/`uint16` literal tie; incomparable two-argument costs; invalid chosen borrow; result-only overload; no second attempt to evade a safety failure. | [functions/calls](../compilers/shared/test/cases/corpus/functions/arguments/calls.json) |
| B08 | A row times a column computes 11; each operand runs once left-to-right. Right-owned operator works without operand reversal. | Reverse order without a slot, unrelated declaration, counterfeit key and two equally good owners fail. A shared candidate reached from both operands appears once. | [classes/operator-slots](../compilers/shared/test/cases/corpus/classes/operator-slots.json) |
| B09 | Short-circuit and coalescing skip runtime work. Compare exact field/index and RHS counters for plain and compound assignment, including failure. | Earlier fault leaves later operand unread. An invalid ordinary unchosen arm still fails checking. No repeated base evaluation, speculative call or implicit string coercion. | [loans/location-contracts](../compilers/shared/test/cases/corpus/loans/origins/location-contracts.json) |

**B05/C02 — partitions.** Run the [project example](../docs/language/VALUES.md) with a
disjoint arm, a root union and an overlapping union. Inspect the false
partition in each, including the empty one. In a separate test distinguish
`Box<int32>` from `Box<int32 | string>` and match both with `Box<_>`.
Ensure an effectful subject is read once even for a known match.

**B07 — stability.** Use overloads taking a scalar and its optional union:
choose the union for an unknown input and the scalar after a presence test.
Reject the [two-call loop](../docs/language/GENERICS.md) and its three-cell variant
`step(a.value, b); step(b.value, c); step(c.value, a);` with all three
initially present. Require a diagnostic showing the selection cycle,
not work exhaustion, a candidate-dependent borrow failure or a broader
winner. Reverse declaration and inspection order. Independent presence
tests inside the loop must select the narrow calls on their taken edges.
An unrelated write or identical invalidation across all candidates
must not itself cause a cycle.

## C. Generics and compile-time execution

| ID | Required observation | Opposite or edge | Cases |
| --- | --- | --- | --- |
| C01 | `Twice<Box,int32>` and a unary alias over a two-argument family expand correctly without constructor objects. | Wrong arity/kind, restricted constructor in an unrestricted slot, implicit partial application, circular synonym and invented inverse of a non-injective alias fail. | [generics/type-constructors](../compilers/shared/test/cases/corpus/generics/arguments/type-constructors.json) |
| C02 | One generic use has separate semantic answers in two closed instances and a symbolic answer in its template. Query in both orders. | Same node plus wrong enclosing substitution cannot resolve. No cross-session leakage or key collision across type, kind and static arguments. | [generics/instances](../compilers/shared/test/cases/corpus/generics/instances/identity.json) |
| C03 | Matrix multiplication with rows [1,2,3], [4,5,6] and right rows [1,2,3,4], [5,6,7,8], [9,10,11,12] yields [38,44,50,56], [83,98,113,128]. | Reject mismatched inner dimensions even when outer shape fits. Distinct unconstrained N and M cannot be unified by assuming a future caller. | [generics/matrix-selection](../compilers/shared/test/cases/corpus/generics/numbers/matrix-selection.json), [functions/resolution](../compilers/shared/test/cases/corpus/functions/overloads/resolution.json) |
| C04 | Empty fixed array is legal, `Index<0>` has no occupant. Length 4: 0 and 3 valid, 4 rejected, `Index.from<4>(4)` throws. | Invalid static index, dynamic out-of-range fault and wrong `Index` extent have distinct behavior. Two bounded indices can still alias. No default-created handle. | [arrays/index-reads](../compilers/shared/test/cases/corpus/arrays/index/reads.json) |
| C04a | A list grows, shrinks and is empty again. An element that leaves is released once, the others from the last to the first, in the program and in the compiler alike. | An index outside, a loan of an element while the list changes, an element that must be finished, a loan in an element that ends before the list, and an input that reads the list which is lent for change. | [lists](../compilers/shared/test/cases/corpus/lists/) |
| C04b | A loop over an array or a list reads every element once, also in a loop inside of a loop. A sequence is closed once after `break`, `return` and `throw`, and not again after its end or its own error. `null` is an item. | Any change of the source inside of the loop, an `await` or a `yield` while it is lent, an item that is moved out or that leaves with a temporary source, a sequence that is only named, and a source without items. | [loops](../compilers/shared/test/cases/corpus/loops/) |
| C04c | A part of an array, a list or a part reads and changes the elements of its source, in the program and in the compiler alike. | A start or an end outside, a slice where no loan is, a source that changes or is read while a part is used, two parts at once, and `part[0]` taken for the first element of the source. | [slices](../compilers/shared/test/cases/corpus/slices/) |
| C04g | The two halves of a split are read and changed in turn, in the program and in the compiler alike, also of a part and of a half. | A position outside, the source used while a half that can change is used, a position that changes the source, a half that leaves with its source, a half that is used after the next round of a loop, and a split without names for its halves. | [slices](../compilers/shared/test/cases/corpus/slices/), [verify/places/splits](../compilers/shared/test/verify/splits.test.mjs) |
| C04d | A release that can fail goes to the handler and the finalizer around it with what is known at that point: the end of a scope, `break`, `continue`, `return`, a temporary, an old value, an element of a list. | A handler taken for unreachable, a missing `return`, a value that is still narrowed, a second store to a field, and a release that cannot fail taken for one that can. | [releases](../compilers/shared/test/cases/corpus/failure/releases/automatic.json) |
| C04e | Texts are joined, searched, split, read as numbers and written from them, with characters outside of the first 65,536. A position is found and used. The compiler and a program give the same results. | Another type beside `+`, a value in a template that has no text, a position of another text, an empty separator, a member that a text does not have, and `code` of a text that is not one known character. | [text](../compilers/shared/test/cases/corpus/text/) |
| C04f | A map and a set find, add, replace and remove entries and go through them in the order in which the keys came, in the program and in the compiler alike. A value is lent and changed in its place. The values are released from the last to the first. | A key that is no text, truth value or integer, a key that is not there, a map that changes while a value is lent, also by `get`, or a loop runs, `remove` of a value that can be `null`, and the name of an entry alone. | [maps](../compilers/shared/test/cases/corpus/maps/) |
| C05 | Calls at widths 4,4,8 return initial samples 1,5,9, count 16. Width 1024 twice reads 2048. Ordinary input remains runtime. | No specialization on an ordinary literal, no static microphone read, no skipped second execution. Repeated exact demand shares definition, not runtime result. | [generics/static-signatures](../compilers/shared/test/cases/corpus/generics/static/signatures.json) |
| C06 | Required evaluation of a loop, local mutation, recursion and a checked scalar operation produces the same exact typed result as ordinary execution. | File/time/random/native/unsafe/suspension effects reached directly or indirectly fail. No escaping evaluator storage, silently materialized reference or runtime fallback. | [constants/calls](../compilers/shared/test/cases/corpus/constants/values/calls.json), [constants/writable-arguments](../compilers/shared/test/cases/corpus/constants/values/writable-arguments.json), [concurrency/foreign-evaluation](../compilers/shared/test/cases/corpus/concurrency/inputs/evaluation.json) |
| C07 | Same-key runtime recursion closes. A constant cycle is diagnosed with the chain; changing-key infinite expansion and excessive evaluation exhaust the appropriate limits. | For each budget check the smallest sufficient allowance and one below it. No later demand, allocation or public partial value after refusal. Repeat with different diagnostic read order. | [limits/budgets](../compilers/shared/test/cases/corpus/limits/budgets.json) |
| C08 | Check a library template with downstream arguments, including a static expression requiring specialization; execute at two concrete widths. | An invalid universally typed operation fails at definition; a closed size-dependent violation identifies both its use and instantiation site. | [generics/templates](../compilers/shared/test/cases/corpus/generics/instances/templates.json) |

**B06/B07/C02 — selection versus fulfillment.** Check the
[display example](../docs/language/GENERICS.md) with string and int32. Both call the
ordinary generic declaration. The direct int32 tie fails in a separate
project. Also inspect two concrete implementations of a single selected
interface requirement. No target searches the family again.

**B06/F01/F04 — one interface, two suppliers.** Use the
[Shape example](../docs/language/GENERICS.md#interface-values).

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

**C02/C08 — [where checks](../docs/language/GENERICS.md#where-checks).**
Run accepted programs and compile the paired refusals on JavaScript,
C#, Rust and Mojo. Inspect the shared requests as well as the output.

- Use a static dimension directly, through a generic caller, a default,
  a partial constructor and an alias whose result drops the dimension.
  Check a class and method together with the two order states. Reject a
  false result and a thrown transition at the caller with the exact
  inputs, chain and message. Reverse the order of good and bad uses.
- Vary the marker import and shadow its spelling. Reject an unbound
  name, missing or extra argument, incompatible domain, non-read formal
  and nonboolean result in an unused declaration. Compare interface and
  implementation with renamed binders, then change a function or swap
  two inputs. Exercise the same pair on an inherited requirement.
- Verify conjunct order with a failing first check and a throwing second.
  A discarded overload issues no request. An accepted overload whose
  check fails cannot fall back. Refuse tests in alternatives and in
  `has`. Show one evaluation for repeated normalized inputs, two sites
  and distinct consumers of the same false result. Check a dependency
  cycle separately from ordinary terminating recursion.
- Compare a type input with an explicit description of that type,
  including a closed generic field and a recursive type reference.
  Check distinct instantiations, an alias and an inferred T. Require
  ordinary evidence for a cloning operation even after a successful
  check. Confirm that no description or predicate used only at compile
  time enters the generated program.
- For Mojo exercise convolution divisibility with a custom error,
  a power-of-two tile with at most 256 threads and a computed shared
  extent, and a packed upload with a separate Plain bound. Keep device
  limits observable at run time. Run the generic handbook calculations
  with constructor iteration, recursive extraction, capability branches
  and a calculated extent on all four hosts.

**C02/C08 — [named scalar types](../docs/language/VALUES.md#named-scalar-types).**
On each of the four hosts pair accepted and refused cases. Observe the
selected bodies in addition to their results.

- Compare a duplicate declaration and a forwarded alias with a changed
  function, fixed argument, input position or base. Exercise a generic
  range with equivalent closed inputs. Keep distinct arms in a union
  of the named type and its base. Reject a second predicate, a missing
  value position, an object base and a required type description.
- Check integer fit before the predicate, a signed floating zero, a
  supplementary character, both booleans and immutable text. Compare
  same-type equality and template output with explicit extraction.
  Reject cross-type equality, implicit literals, widening, arithmetic,
  mutable access to the base and implicit passage in either direction.
- Require a known failure in a literal, immutable local, module constant,
  explicit comptime request and closed generic use. Accept the matching
  successes without a dynamic call. Use a field, mutable local, ordinary
  parameter and ordinary call to require a dynamic check. Keep the
  operand and predicate counters at one even with repeated `_`. In an
  untaken dynamic branch both counters stay zero.
- Force a false result and a thrown error between two argument effects.
  Assert the exact message, the absence of the later effect, the catch
  reached and the order of all ends. Fail the operand separately and
  ensure the predicate never runs. Preserve the predicate's own error.
  Check a dynamic conversion executed inside a required computation.
- Copy, clone, return, store and transfer a checked value without
  another check. Compare layout with its base. Refuse zero fill and
  Plain even when zero passes. Test incoming native results, writable
  inputs, callback arguments, nested fields, closed generic deliveries
  and raw reads against the equivalent base deliveries. On Mojo check
  device writes and host construction after receiving the base.
- Fold identical text as plain string and as two different named types.
  Select all three arms of the same union on each host. Compare with
  dynamic construction and check that standalone text keeps base layout.
- Accept an external index that stores a base-bounded parameter and
  returns only positions. Refuse a concrete named field supplied by
  native code, a writable named input, an incoming callback argument
  and an actual native result of that named type.
- Follow `RefinedType.base` and compare references for an alias, its
  base and a second refinement. Reject a graph missing the arm or
  substituting an unrelated reference for the base field.

**C02/C08 — [named keys](../docs/language/VALUES.md#keys-of-named-types)
and the three forms together.** Run each pair on JavaScript, C#, Rust
and Mojo with the same observations.

- Insert `Month(1)` in `Map<Month, float64>`, replace its price, then
  grow, remove and reinsert. Read `entry.key` as Month in insertion
  order. Repeat with set membership, named strings and booleans.
  Compare public hashes with the corresponding base under the same
  seed. Count no predicate call beyond the written constructions.
  Reject a literal, a typed base, a different refinement, substitution
  of a map with the base key, and named keys over unsupported bases.
- Use an independent collection with the public base condition and
  read. Pass a projected value to a family with one overload per
  primitive. Reject the same call on K and a return of its computed
  base as K. Exercise both a singleton and a mixed bound. In a body
  over an ordinary numeric union allow a zero result, then refuse
  admission of Month. Keep the old union usable as a value while
  rejecting a field declared with the new Key condition.
- Instantiate one generic boolean function with a static integer, a
  type description and the unnamed integer of a named conversion.
  Reuse the known answer only for identical closed calls. At a
  dynamic use evaluate it anew. Compare concrete false messages on
  both paths and preserve a thrown message. Use two conjuncts beside
  `K extends Key`, pass `Map<Month, float64>` through a checked T and
  confirm the key description is the same as `ast<Month>()`. Reverse
  the conjuncts and assert which failure is observed.
- Confirm each writer emits an ordinary selected body and base
  storage with distinct semantic type identities. The JavaScript
  index returns a row number. Check stored key identity after a
  collision or growth in the shared bucket implementation.

## D. Ownership and access

| ID | Required observation | Opposite or edge | Cases |
| --- | --- | --- | --- |
| D01 | Read, exclusive and taking functions receive the intended authority. Caller sees actual write; owning callee may mutate even after transfer from `const`. | No mutation through const, default read or moved owner. Refuse two conflicting actuals, including receiver/argument, unless the reading one is copied: `c.add(c.n)` with an `int32`. A result that names the input keeps the loan. `copy` requires capability. | [ownership/inputs](../compilers/shared/test/cases/corpus/ownership/transfers/inputs.json) |
| D02 | Transfer consumes a named owner, fresh constructor passes directly, valid mutable reinitialization reopens use. | Refuse implicit take, double take, move from a loan and use after move on one incoming branch. Include zero iterations and loop back edges. | [ownership/reinstall](../compilers/shared/test/cases/corpus/ownership/places/reinstall.json) |
| D03 | Infer unambiguous result including `this`. Multiple possible origins retain both inputs. Exclusive result writes to actual selected place. | Missing origin, unrelated local, wrong backup, mut from read, write to either possible origin before last use. No receiver preference. | [loans/location-contracts](../compilers/shared/test/cases/corpus/loans/origins/location-contracts.json) |
| D04 | Disjoint direct fields and constant indices accept; exercise ordinary two-argument operation with indices 2 and 65000 of length 65536. | Same cell, parent and part, arbitrary dynamic pair and alias through a method reject. Index range alone is not separation. | [arrays/index-grants](../compilers/shared/test/cases/corpus/arrays/index/grants.json) |
| D05 | Move a view through a wrapper and return it while the input lives. Nested views keep exact field-level origins, including same-type inputs. | Escape of an expiring local/temporary, lifetime extension via an identity object, forged mapping and reversed assignments fail. | [generics/origins](../compilers/shared/test/cases/corpus/generics/instances/origins.json) |
| D06 | An exclusive editor reborrows into a child, uses child, then resumes parent. An unrelated sibling remains usable. | No implicit copy of a mutable return; reject copied editor, duplicate exclusive loan, early parent use or escape via a generic container. | [loans/exclusive-access](../compilers/shared/test/cases/corpus/loans/access/exclusive-access.json) |
| D07 | Move mutable owned field, read sibling, restore and return whole. Test with and without custom cleanup. | Missing restoration on normal, early and exceptional paths; moving from a borrowed parent; double read of missing field. No dummy replacements. | [ownership/fields](../compilers/shared/test/cases/corpus/ownership/fields/whole.json) |
| D08 | Read, mutable and consuming methods plus method returning from receiver or parameter. | Calling a consuming method on a nonimplicit named owner without transfer, mutation through const, invalid detached receiver and forged origin fail. | [ownership/owned-receiver](../compilers/shared/test/cases/corpus/ownership/activation/receiver.json) |
| D09 | Returned reader retains input, moved arrow owns capture, exclusive callback updates caller state and restores its grant. | Return a loan of a local, retain borrowed closure indefinitely, discard mandatory completion via capture, erase write-call requirement or transfer a capture twice. | [closures/callback-substitutions](../compilers/shared/test/cases/corpus/closures/callbacks/substitutions.json), [closures/callback-class-substitutions](../compilers/shared/test/cases/corpus/closures/callbacks/class-substitutions.json), [closures/callback-storage-substitutions](../compilers/shared/test/cases/corpus/closures/callbacks/storage-substitutions.json), [closures/callback-retention](../compilers/shared/test/cases/corpus/closures/callbacks/retention.json) |
| D10 | Replacing mutable storage on a throwing path preserves initialization and original lifetime constraints. A handler observes the write. | Reject storing a shorter loan, losing a guard dependency or optimizing by value-result writeback on normal return only. | [loans/location-contracts](../compilers/shared/test/cases/corpus/loans/origins/location-contracts.json) |

**D01/D06/F04 — exact writes.** In the [update example](../docs/language/OWNERSHIP.md)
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

| ID | Required observation | Opposite or edge | Cases |
| --- | --- | --- | --- |
| E01 | Observe scope order on fallthrough, early return, break, continue, error, nested finally and overwrite. No cleanup after transfer at the old site. | Test conditional move with cleanup on only the non-transfer path, receiver/argument failure before and after handoff, pending result replaced by finally. | [ownership/terminal-ownership](../compilers/shared/test/cases/corpus/ownership/finish/terminal-ownership.json) |
| E02 | Install b before a. Failure before either, between, after both: respectively no release, b only, whole/b/a. | Fail inside each initializer and after validation. No prefix-count shortcut, double release or partially initialized receiver exposure. | [ownership/field-faults](../compilers/shared/test/cases/corpus/ownership/fields/faults.json) |
| E03 | Commit, rollback and failing commit each consume once. Forwarding through a generic preserves the obligation. | Refuse abandonment, retry, overwrite, dropped pending argument, silent sharing, incomplete terminal method and failed construction losing a nested obligation. | [ownership/terminal-ownership](../compilers/shared/test/cases/corpus/ownership/finish/terminal-ownership.json) |
| E04 | Two strong handles release the payload once; upgrade works before zero and fails after. Exercise simultaneous last release and upgrade with synchronized observers. | No GC timing, resurrection, assumptions about uniqueness from identity, or strong cycle cleanup claim. No race certification from sequential simulation. | [concurrency/resource-grants](../compilers/shared/test/cases/corpus/concurrency/guards/resource-grants.json) |
| E05 | Mutate only the contracted atomic cell or guarded payload. Test static reentry, dynamic alias reentry, legitimate contention, thrown body and next acquisition. | Capture/return guarded loan, release twice, ordinary const field write, second same-owner grant and guard escaping through a generic fail. | [concurrency/resource-grants](../compilers/shared/test/cases/corpus/concurrency/guards/resource-grants.json) |
| E06 | Transfer-only payload, concurrent read-safe payload, correctly guarded transferable payload. Check capture modes and cleanup site. | Shared handle does not make payload safe; nontransferable payload inside mutex stays restricted. No unchecked declaration of either capability. | [generics/transfer-bounds](../compilers/shared/test/cases/corpus/generics/bounds/transfer-bounds.json) |
| E07 | Dead loan before await, protected named and temporary loans, scoped guard before yield, movable owned state across suspension. Observe close on error, cancellation and pre-first-resume abandonment. | Reject an unsupported loan or view, guard needed only by cleanup, borrowed deferred generator argument or mandatory resource without close path. | [concurrency/suspension](../compilers/shared/test/cases/corpus/concurrency/waiting/suspension.json) |
| E07a | A method, a static function and an arrow wait. Two tasks of one arrow run at the same time. An asynchronous generator gives items, `null` too, and `for await` takes them. `yield*` takes both kinds of sequence. | A receiver, an input or a capture after the first suspension, also in a finalizer. A mark where none can stand. `for await` over anything else, or in a function that does not wait. An item that has to be finished, contains a loan or cannot change thread. A wait in a finalizer. | [concurrency](../compilers/shared/test/cases/corpus/concurrency/) async-methods, async-arrows, async-generators |
| E07b | A native handle, an interface value, an `Unknown` and a function live across an `await`. A handler that a server keeps is accepted. | A task or a sequence for `T extends Send`. A loan that hides in a function, a list, a field, a sequence, an interface value or a type argument and is needed after the `await`: the caller gets ORIGIN02. | [concurrency/one-thread](../compilers/shared/test/cases/corpus/concurrency/threads/one-thread.json) |
| E07c | A generator, an asynchronous generator and an `async` function name a class or an interface that no body gives a value of. | The program has no layout for a type of a signature, or a layout is missing in the output of a backend. | [concurrency/results-without-values](../compilers/shared/test/cases/corpus/concurrency/sequences/results-without-values.json), `test/program/queries` |
| E08 | Correctly bound local unsafe call checks the minimum, returns absence without calling C, and returns 42 for −42. No closure generated. | Unsafe overload without acknowledgement, ordinary same-named function, permission in a nested callback, bad receiver and fake binding. Never execute a known-invalid native call. | [concurrency/foreign-boundaries](../compilers/shared/test/cases/corpus/concurrency/inputs/boundaries.json) |
| E09 | Distinct foreign success and failure contracts, real provider and exact ABI check; preserve identity, origin and storage for duration. | Misdeclared retention, missing provider, wrong package revision, address outliving its grant and unsafe function escaping as safe are refused at their respective owners. | [concurrency/foreign-boundaries](../compilers/shared/test/cases/corpus/concurrency/inputs/boundaries.json) |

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

| ID | Required observation | Opposite or edge | Cases |
| --- | --- | --- | --- |
| F01 | Public consumer enumerates every module, declaration, checked use, selected endpoint, result mapping, completion and exit twice in different orders with identical answers. | Crossed identities or private unfinished candidates never produce a usable operation. A rejected program has no target entry. | [concurrency/traversal](../compilers/shared/test/cases/corpus/concurrency/sequences/traversal.json) |
| F02 | Independent JS build imports public checked interfaces only. Actual generated ESM runs in a fresh Node process outside the compiler tree. | No TSTS checker, TS printer, old package entry, compiler runtime, undeclared global or target IO in the frontend. | [public/isolated](../compilers/shared/test/public/isolated.test.mjs) |
| F03 | First integrated project below produces 42,1,5,8,1 and one invocation of its entry. Import-only run has no events. | Change the matrix dimension, shadow the conversion, conflict actuals, remove cleanup or supply wrong provider; identify the exact phase that must reject or the observation that changes. | [f03](https://github.com/tsoniclang/tsonic/blob/main/compilers/js/test/programs/examples/recorder.test.mjs) |
| F04 | JS parity for numeric boundaries, closures, branches, borrow writes on failure, partial construction, operator and argument order. Verify exact release trace and emitted operation costs. | Detect double rounding, boxed monomorphic values, runtime static dispatch, callback masquerading as permission and proxy-based access. | [cost](https://github.com/tsoniclang/tsonic/blob/main/compilers/js/test/cost/README.md) |
| F05 | Publish the supported target profile with precise provider requirements. Verify every accepted arrangement including disposal and real provider progress. | Reject an unavailable platform implementation without reclassifying a valid source or routing through a substitute backend. | [concurrency/foreign-boundaries](../compilers/shared/test/cases/corpus/concurrency/inputs/boundaries.json) |

**F03/F05 — import-only conformance.** In fresh processes observe the
provider and the generated library separately before calling any operation.
Use a bad provider that performs output on load, then one whose dependency
does it. Both fail provider conformance. Check rejection of an unqualified
binding before output, with the same source result accepted. In a matching
provider expose the action explicitly: no events on import or first
unrelated call, one event at the authored initialization call.

## G. Kernels and device values

The shared cases cover type rules, captures and calls on every backend. Verify device effects with a real provider. A host with no usable device exercises discovery and the host path only.

| ID | Required observation | Opposite or edge |
| --- | --- | --- |
| G01 | A launch snapshots its scalar, reaches a helper and retains the storage behind a handle. A separate ordinary call uses the host instance. | A loan inside a capture gives KERNEL01. A host operation reached through a helper gives KERNEL02. A library with similar spellings gains no special treatment. |
| G02 | Select two different arrows through two forwarded arguments. Reuse code for one arrow with different data. | A runtime choice gives KERNEL03. Only the selected feature arm imposes requirements. A nonconstant test or failure message gives KERNEL06. |
| G03 | Store a plain record, class and fixed array. Keep permission to copy independent. | Refuse booleans and unions as buffer elements while allowing them as locals. Refuse silent copying with a plain bound alone. |
| G04 | Note a bad read, write and integer division. Check the first location at a wait and successful reuse afterwards. | A conflicting read and write on one name gives KERNEL05. Detect overlapping aliases before launch. |
| G05 | A wait under a group condition succeeds. Include a helper and a loop. | Check KERNEL04 after a varying early exit, under a differing condition and inside a helper. Check a direct acknowledgement without executing an invalid wait. |
| G06 | Cover 16-bit conversions, ties, subnormals, infinities and text round trips. | Distinguish direct rounding from conversion through `float32`. Check an out-of-range literal separately. |

## Observations across targets

- For [attributes](../docs/handbook/compile-time/attributes.md), inspect the actual symbol,
  alignment or diagnostic at the marker. Check deprecation messages after
  erasure, including parameters. Compare effects with the unmarked program.
- Compile the same [indexed operations](../docs/handbook/collections/unchecked.md) with
  and without `--test`. Inspect the selected bound and the other bounds in
  a nested access. Check the order of effects, fault handling and release.
  Run invalid acknowledged indices only with the check restored. On a
  device observe that a failed write leaves the destination unchanged.
- Exercise [conditions](../docs/language/BOUNDARIES.md) through direct calls, a
  constructor, an interface and a type parameter. Refuse an unacknowledged
  call inside the arguments or the body and loss of a condition on delivery.
- Run installed clients for [vectors](../libs/packages/simd/design/LLD.md) and
  [storage and addresses](../libs/packages/memory/design/LLD.md). Include a partial
  block, a failed store, a partial fill and an allocator that records releases.
  Check the import failure where raw addresses are unavailable.
- Check [editor declarations](../cli/command/design/21-command.md) from installed archives.
  Preserve public overloads and check that private construction remains closed.
  Count false errors separately from intended refusals
  and confirm that editing an editor declaration cannot alter compilation.

## Handbook examples

`node tests/handbook/handbook.mjs --target=js` checks the examples of the whole handbook for one target. The targets are `js`, `mojo`, `csharp` and `rust`. Pages or folders after the options limit the run to them. `--extract` writes the folder tree and stops. `--write` replaces the printed diagnostics of the pages, on JavaScript only, because all targets share them.

The run reads all pages first and writes every example into a new folder `.temp/handbook-<target>-XXXXXX`. All targets have the same layout.

| Path | Contents |
| --- | --- |
| `examples.md` | One row for each example: number, page and line, folder, main file, expected result |
| `accepted/` | One project with every example that must compile. Each example has its own folder `src/<chapter>/<page>/<example>`. |
| `accepted/src/callers/` | One generated module for each page, with one function for each example |
| `accepted/src/main.ts` | The generated entry. Its arguments are the numbers of the examples to run. |
| `refused/` | One project with every example that must be refused, in folders of the same form |
| `projects/` | One project for each example with its own settings, package or commands |

An example without a project name has the name of its file. A second one with the same name on the same page gets a number.

**Accepted examples.** Run the command and the platform build once for the project. The caller compares each result with the literal on the page, and each error by its message. The program prints the number of an example before it starts it, and the message if it fails. One process runs all examples with a call. If it ends early, the last number names the example, and a new process of the same build runs the ones after it. A program that prints runs in its own process of the same build, so that its output, its exit and its background tasks stay separate. An example with `result="compiles"` is part of the build and is not started.

**A failed build.** A diagnostic names a file of the tree. Its folder gives the example, and the line of the opening fence plus the line in the file gives the line of the page. A platform compiler reports the source file where the target writes one. Report every example that is named, take it out of the generated entry and the tree of sources, and repeat the failed step. The compiler checks in phases, so a repeat can name further examples. Stop after five repeats, or when a failure names no example, and report the text of the failure. Never build an example alone to find a cause.

**Refused examples.** One Node process loads the compiled command once and evaluates its entry `start.mjs` for each example, with settings whose `source` is the folder of the example. Compare the codes in their order. The public API of the packages is not enough here. `common:prelude` imports native files of the platform library. Their description comes from the reader of the target, which the command has and the API leaves to its caller. The command is the same code for all four targets, and its printed messages are the ones in the pages. An example that imports a library not made for the selected target must be refused with `LINK07` there.

**Projects.** Run them last, at most four at once. Each has its own installation. Run the commands of the page in their order. `npx tsonic` starts the command under test. After `build`, a target with a platform build also runs that build and the program.

The command under test is a `start.mjs` compiled for Node: `TSONIC_JS`, `TSONIC_MOJO_COMMAND`, `TSONIC_CSHARP_COMMAND` or `TSONIC_RUST_COMMAND`. Mojo also needs `TSONIC_SERVICE`, the folder of the built `@tsonic/service` package, and `mojo` on `PATH` or in `TSONIC_MOJO`. C# finds its runtime through `TSONIC_CSHARP_RUNTIME`, if it is not beside the command. A target supplies four things in `targets.mjs`: the platform files of a project, the build after the command, the start of the program and the environment variable. Everything else is common.

| File in `tests/handbook` | Owns |
| --- | --- |
| `handbook.mjs` | the arguments, the order of the steps and the report |
| `pages.mjs` | fences, attributes, the examples of a page and `--write` |
| `expected.mjs` | the calls and literal results in the attributes |
| `tree.mjs` | folders, `examples.md`, and the way back from a file and line to a page |
| `callers.mjs` | the generated modules |
| `packages.mjs` | the libraries and settings of a project |
| `targets.mjs` | the four platforms |
| `accepted.mjs` | the one build and its runs |
| `refused.mjs`, `refusals.mjs` | the refused examples, and the process that checks them |
| `projects.mjs` | the separate projects |
| `process.mjs` | child processes with a limit of time and output |
| `coverage.json` | the page of each form, name and diagnostic |
| `sample.md` | one example for each kind of block, to check the tool itself |
| `gaps.md` | what is not checked yet, and why |

The tests beside these files check the width and braces of the examples, the editor declarations, the attributes, the generated callers and the way back to a page. They start no compiler.

## Integrated witness F03

These source units form the minimal complete application. A specifier names the file of the source unit.
The only extra input is the example library's two source contracts and the
selected JS observation provider. The final observation is the **count**
of close events, not a constant printed by the program.

**fixtures.ts**

```ts
import { closed } from "./events.ts";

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

**samples.ts** imports `Microphone` from `"./fixtures.ts"`. Define and export
precisely the `readSamples` function in [Generics](../docs/language/GENERICS.md), with that
function's `N extends comptime<uint32>` parameter. The array is a part of the
language, not of an additional observation provider.

**main.ts**

```ts
import { Pixel, Microphone, Recorder } from "./fixtures.ts";
import { observe } from "./events.ts";
import { readSamples } from "./samples.ts";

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
