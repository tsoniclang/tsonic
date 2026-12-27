# 4. Unions and fixed arrays

[Design index](README.md) · [Core and Program](program/checked-program.md) · [Places and transfers](03-ownership.md)

The same storage can be seen as a union or as the arm that a test established. A write can change the active arm. The source, verifier and backends must agree on what is being changed.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| typing/calls/application | Complete inference and apply the chosen call or intrinsic to the evaluated inputs, including their grants | Candidate lookup and ranking rules |
| typing/expressions/tasks | Pending requests, forks and continuing edges on the shared expression stack | Selection rules |
| typing/rows/paths | Map source places to regions, including fields by name, and identify stable paths | Which paths are reachable |
| typing/context/narrowing | Arm facts, forks, invalidation, loop inputs and continuing exits | Loans, moves and cleanup |
| typing/values/patterns | Selection of a type test, presence check and matched alternatives | Union normalization |
| typing/choices/coalesce | Selected type and grants for the present and absent cases | Evaluation order |
| typing/collections/arrays | Fixed extents, construction, literals, subscripts and `Index` checks | Runtime representation |
| typing/rows/offers | Member shapes of [collections](17-arrays.md), [texts and maps](18-text-and-maps.md), patterns, matches, unknown values, positions, resources and type names | Checking inputs |
| lowering/expressions/tasks | Pending evaluations, projected transfers, branch destinations and incoming values, including scheduling nested indices | Selecting grants |
| lowering/places/unions | Test a prepared place and widen a value or read loan | Selection of a source arm |
| lowering/expressions/coalesce | Single evaluation and conditional result of coalescing | Type inference |
| lowering/places/pins | Hold the parent of a computed destination or an array during evaluation of an operand | Deciding whether an access conflicts |
| lowering/expressions/arrays | Array and list construction, counts, index snapshots, checks, element steps and map entry lookup | Proof of bounds |
| program/applications/targets | Read-only target queries during lowering for a reserved instance | Discovery of new instances |

The typed rows in `typing/rows/expressions` carry the types of roots and projections. The statement walk in `typing/bodies/check` uses the expression stack in `typing/expressions/spine`. Lowering has its stack in `lowering/expressions/expressions`. Each task holds only the inputs it needs.

## 2. Type formation during checking

A test of `A | B | C` can create `B | C` even when no declaration names it. Use the one intern table in `Types`. Keep the declarations, annotations and member evidence immutable after header publication. Hand the checker exclusive access to interning for the duration of a body. A type query borrows that table only until the next operation that can add a type. Store ids across such operations.

`Demand` keeps the instance queue, type ids and layout facts between bodies. It must not hold an active loan of the types during checking. After checking a body, collect its calls and request their layouts. Collection can intern types. It reads the same published field descriptions as lowering and verification. Lowering and verification take read-only views. The table that ends up in `Program` is the table that assigned every id. No secondary numbering or reconstruction from syntax.

## 3. A place and its current type

A stable path has a root (local, input or receiver) and a sequence of fields or proved constant indexes. Typing takes a field by its name, so a field that several members have is one place under every type that a test gives the union ([part 20](20-records-and-patterns.md#a-field-that-several-members-have)). Both typing and verification use `flow/regions` to intern steps, find a parent or a child, and decide containment and overlap. An unknown index can select any element of that array. Continue comparing the remaining steps. For example, `x[i].f` and `x[j].g` are disjoint even when the indices might be equal. A computed value has no identity across evaluations.

Keep the storage type of the last step and the type of its current view. A test leaves the storage type alone. When one arm remains, an operation on that payload follows an `ArmStep`. A remaining union of multiple arms still uses the union storage. For a replacement, select against the storage type. For a call requesting mutable access, the offered place must have the exact requested storage type or a single proved arm with a replaceable payload of that type. Absence has no such payload ([part 2](02-functions.md)). A variable holding an integer alone cannot back a mutable loan of a nullable integer (ACCESS02).

A typed test records the subject id, matching and remaining types and each active arm of the match. The intrinsic comes from the resolved core declaration. Use `types/relations/patterns.partition` and `partitionAbsence`, including a match that is certain or impossible. A pattern can have several alternatives. `null` and `undefined` are the same absence. Strict equality with absence, in either order, uses the same partition. Negation exchanges the edges. The typed tree carries the result of the selection into lowering.

## 4. Facts over control

Both the checker and lowering use their shared expression stacks for forks, including `a && b && c`, nested conditionals and coalescing. A continuation keeps the edge and the pending expression until its arm has finished.

Use `Facts` and `Paths` with stable paths as keys. Absence of a fact gives the declared storage type. Joining reachable edges unions the possible arms. The whole declared type gives no narrowing. Independent facts such as the availability of a callable local survive the join only if present on every contributing edge. The impossible edge is unreachable. Check both bodies for source errors even when only one contributes facts.

- Enter the right side of `&&` with the true facts and the right side of `||` with the false facts. Join the edges with the same answer. A conditional and an `if` use the same rule. Only continuing edges contribute after the choice.
- Check the receiver before the inputs. A store, move or exclusive use invalidates the affected path and overlapping projections. Siblings keep their facts. After an assignment the place has the arms of the value, except behind an index that is not known. Taking the address of an arm for mutation cannot replace the wrapper with a different arm. Use the selected input mode and the actual destination for invalidation.

  Use one dependency identity for a common field and its projections through narrowed alternatives. Whole replacement invalidates every such projection on each outcome that can replace it. A later use requires fresh evidence.
- A loop joins entry and back edges. A `continue` reaches the step before returning to the test. A `break` reaches only the exit. The false edge of the last test joins the breaks. Recheck from a saved mark when a fact at entry weakens. Discard provisional rows and findings, retain spent work. A choice of callee can depend on a fact that the call itself weakens. Keep the dependency from fact to selection and back. A cycle through a selection is LOOP02, with ordered call sites. Part 5 extends this to overloads.
- Consuming a local ends the facts that flow proved about its value. A known initializer of a `const` still gives its constant value. A use after the move is refused either way. For `const i: uint32 = 2;` followed by `move(i)`, typing rejects `a[i]` on an array of length one with INDEX01. For `i = 0` the index fits and ownership reports LOCAL01. Ownership decides LOCAL01 and MOVE02 on the resulting core.

## 5. Lowering and cleanup

For `Test`, prepare a place once, including any computed root. Read the tag without copying the payload. A known test still evaluates its source. Use [`Widen`](program/checked-program.md) at a union destination when the storage types differ and every possible arm fits, including after a test has excluded some arms of the source. This works for owned inputs and read loans. Narrowed reads and transfers use the typed path. Moving the active arm removes the owner of the entire union. A part of the payload cannot be moved (MOVE01), because a union has one state ([part 3](03-ownership.md)). Keep the payload alive for the destination. The emptied wrapper owes no release.

After substitution allow a single remaining payload. Use the checked conversion of part 0 and preserve any nullable outer layer.

When a transfer selects a place, apply only the projections written after the choice to each arm. With no projection, transfer from the storage of that arm and widen its value to the result type of the choice before the join. For example, `copy(b ? 1 : null)` needs the same two union arms as `b ? 1 : null`. A nested choice forms its own result first.

For `left ?? right`, evaluate the left once, test for presence and select the present value or evaluate the right. The right runs only on absence. When the left has a known scalar or text, its presence is known too, even if its type allows absence. Use this fact in the shared proof of conditions. The test still evaluates the left. Install each result with its selected grant and any widening before leaving the arm. If the test already holds a read loan of exactly the result type, the present arm can pass that loan directly. For example, `x ?? y` on two optional integers can keep the read loan of the whole optional integer. This avoids a chain of loans of payloads wrapped back into the same union. A fault or a return follows the existing edge rules. The same mechanism serves named places and computed values.

If the type of the left leaves no present value, the present arm has type `never` and contains no written expression. Lower the left once with its usual access, effects and releases. If it completes, lower the fallback directly, with the same projections, transfers and widening as in a choice. There is no present arm to join. For example, `(null ?? a).b` selects `a.b`. This also applies when narrowing gives the left the type `null`. Knowing the answer to a test alone does not remove an arm. In particular the written fallback of `f ?? stop()` is checked even when `f` is always present. A conditional assignment (`??=`) tests an existing place and produces no expression result ([part 2](02-functions.md)).

Keep the access needed through the test. In `let p: mut<int32> = x ?? y` the loan of the writable left place must allow change. Otherwise the present arm would have to turn a loan for reading into one for change. For a call, the fallback can be a function that changes a capture even though the left is a choice of ordinary functions. In `((g ?? h) ?? writer)()` with optional functions, the test only reads `g ?? h`. An optional function cannot be a changing function ([part 6](06-closures.md#6-functions-that-change-what-they-captured)). Do not widen a loan for change.

A choice of type `never` has no result slot, even when the caller asks for a loan. Lower the test and the arms by the same rules. Nothing reaches the enclosing call, so there is no loan to widen ([part 2](02-functions.md)). For example, in `x ?? abort(x ?? abort(x))` with an optional integer and `abort(x: mut<int32 | null>): never`, the inner test already knows that `x` is absent. Only the innermost call can run. With a separate optional `y`, the choice `y ?? abort(y)` can give a value. It cannot supply a writable place to `abort` (ACCESS01).

A layout follows every alternative and every element type. A releasable union has one `ArmPart` for each relevant alternative. Only the active one is released. A nonempty array of releasable elements has one `ElementsPart` and releases in reverse index order. The verifier and program use the same answers for the whole value and its parts.

## 6. Arrays and checks

A closed `T[N]` has a type id, element type and extent. Check all supplied values in order against T. Use `ArrayBuild` for those values or `ArrayFill` when the zero value is defined. Reject a wrong count or an unavailable default with CALL02. Numbers, `boolean`, types with `null` and arrays of these have a default. [Part 17](17-arrays.md) has the rules of a literal.

For a list with spreads, count individual elements while scheduling the inputs from right to left. Each spread keeps the count to its right for [part 17, section 11](17-arrays.md). For `[0, ...xs, 1, 2, ...move(ys), ...xs, 3]` the counts are 3, 1 and 1. Emit the initial elements together, then each remaining input in source order. No spread scans the rest of the literal.

A subscript has an array, index, element type and a proof or a required check. A known unsigned index outside the extent gives INDEX01 at the index with the array as related position. An invalid subject or index type gives INDEX02. A literal still goes through the unsigned numeric checks. An `Index<N>` proves the bound for its extent. `Index.from<N>` returns the checked value or absence. A dynamic unsigned index without proof needs a `Bound` before the element is used.

Prepare the receiver and index once, in order. The array is [pinned](program/checked-program.md) while the index is evaluated, so the index cannot change it or make a narrowed one absent, even through an arrow or an object that already has a loan of it. A change that breaks the pin gives ACCESS03, as in `a[edit(a)]` when `edit` replaces `a`. A named loan that has become unusable follows [part 3](03-ownership.md) (LOAN02). A nonconstant index is a snapshot in a slot. Use that slot in the check and in every `ElementStep` for this use. A simple assignment prepares the address before its value. A compound assignment holds its loan throughout. Reading or lending an element respects the receiver's access. Moving an element out is MOVE01. An unwritable destination gives FIELD06.

### Keeping a destination valid

Hold a place while evaluating an expression that might invalidate it. A literal, a name and field reads from a name need no hold. A `Pin` has a read slot and no runtime action. It keeps the place and its enclosing storage valid while allowing writes strictly inside the place. For a destination or an ordinary subscript, `Pin` and `Unpin` name the whole destination or subscript. In `p.x = f();` both name `p.x`. The write keeps its assignment site.

- In `a[g(a)]`, pin the actual array before evaluating the index. End the pin with `Unpin` before checking the bound. For nested elements use the already evaluated indices and the chosen branch of the receiver. In `(flag ? x : y)[edit(x)]`, each `Pin` names its selected arm. This locates the conflict at the receiver at risk, here `x` on the true arm. Each `Unpin` names the whole subscript where evaluation resumes.
- For `s.p.n = f(s.p.m)`, prepare the destination, pin `s.p`, evaluate the right side and end the pin immediately before installation. A write to `s.p.m` is allowed. Replacing `s.p` or `s` is a conflict. A simple local assignment has no enclosing place.
- A compound assignment already holds its loan through the write, and an input for change its loan through the call. An index on the way to that loan still needs its own pin.

## 7. Checks

Compare the released compiler and the public source entry on codes, ranges and related positions. Run the emitted modules with each input choice.

- A third arm left after two tests, an impossible match, a common field before a test, a nested field after a guard return, an early loop exit and a back edge that invalidates a fact.
- A nullable integer changed through its arm, a rejected mutable widening, and a coalescing right side that would fail if evaluated on presence.
- Move the only releasable payload, count its cleanup at the destination and verify the wrapper is empty. Test a replacement after the move and both arms at a join.
- Empty and nonempty arrays, zero fill, wrong extent, constant and dynamic bounds, a proved index, a changing index expression, overlapping and disjoint element loans, and reverse release order.
- Keep a long left chain iterative. Refuse excessive work through the same limit and do not retain speculative diagnostics.

An index snapshot keeps the operand of a literal. If a computed index is known, preserve the computation and use a constant for the resulting projection.
