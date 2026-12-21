# P04 — resolution and fulfillment

[Generics](../../GENERICS.md) defines the language. [Checker](../../CHECKER.md)
defines work and flow obligations. This contract joins the [signature and
instance owners](../P02/SIGNATURES.md), [call traversal](../P02/EXPRESSIONS.md#selection)
and [scalar selection](../P03/SCALARS.md) into one check, not another
selection phase.

## Candidate inputs

- A call has an ordered argument list and one lexical family, a receiver
  with methods justified by its declaration or promises, or a callable
  value. A value has its own signature, not a declaration chosen by shape.
  An operator visits both outer nominal owners under the canonical slot
  key and takes their union by declaration. Never reverse the operands.
  A compound update must use the already selected result for its one
  writeback. The call result has the selected signature's result type,
  not the assignment's void type. Save the left place before evaluating
  the second operand. A read result requires the same approved implicit
  copy as any other value destination, before replacing the old left
  value. An unavailable transfer fails without another candidate.
  No selection on result type, initializer expectations,
  permissions or the existence of a convenient implementation.
  Project a numeric operation to its overloadable slot or absence.
  Within that slot, an owner's complete family is identified by its
  first declaration. Two applications of one owner contribute the
  family once, before charging candidates. Different owners contribute
  their families in operand order. Verify the selected declaration
  and the resolved core table position at publication.
- Keep one ordered candidate source on the expression visit. A declaration
  source indexes its family and, for two distinct operator owners, the
  second family after the first. A method source keeps its first receiver
  selection and allocates additional rows only for further selections.
  Preserve positions through contextual input, preview, ranking, commitment
  and flow effects. Only a call can preview contextual arguments. Keep
  intrinsic operations separate from these candidates.
- A formal slot is an ordinary type, an unrestricted type constructor of
  fixed positive arity, or a particular static domain. A unary constructor
  must accept every ordinary type; testing today's concrete argument is
  not sufficient. An alias can close a restricted position with a verified
  fixed input and leave an unrestricted position free. Retain the supplied
  constructor identity in the instance even after expanding its application.
- Use the proved inputs at this occurrence. In each candidate's private
  solution apply explicit heads, then match corresponding nominal, applied
  and callable components. Require repeated bindings to be identical.
  A discarded alias argument supplies no equation. Neither a desired result
  nor a future caller solves an open equation. Use default literal types
  only for still-free direct slots. Validate every promised bound after
  applying the actual enclosing and method environments.
- For a deferred callable equation retain the formal, the input span
  and either the checked argument type or the pending arrow. Release
  the checked operation before trying arms. Read types again after
  forming an arrow signature. A retry uses the same input and the
  current solution, including newly fixed alternatives.
- Test scalar fit, inclusion and nominal interface delivery, then take the unique candidate
  dominating every other viable one position by position. A tied generic
  is not worse because it is generic. No trial mutates ownership, publishes
  a speculative diagnostic or forwards a losing candidate's requirements.
  An unavailable prerequisite suspends the containing check. Resume with
  the same inputs once available. A work refusal is terminal, never a
  failed overload. Keep the first argument mismatch as its source site,
  corresponding parameter site when present, and expected and actual
  domains. For a failed choice use the failing leaf's site. Form its
  diagnostic only when reporting. If no candidate fits, an argument
  mismatch precedes an inference failure, which precedes wrong arity.

## One requirement, multiple promises

Resolve the member declaration and its projected callable type for **each**
applicable claim head. Different declarations with identical names or
types are still different candidates. The same declaration at different
projected signatures is not a duplicate either.

```ts
interface Mark<T> {}
class Sample implements Mark<int32> {}
interface Mapper<T> {
    apply<U extends Mark<T>>(value: U): void;
}
function apply<X extends Mapper<string> & Mapper<int32>>(mapper: X, value: Sample): void {
    mapper.apply(value);
}
```

The projected callable types appear identical: both accept U. The hidden
obligation is different. Under the first head, Sample would have to claim
`Mark<string>`. Only the second head justifies this call. Reversing the
bounds cannot change that answer.

- With no method binders, coalesce identical declaration and projected
  signature during lookup. This retains any unique fixed literal context.
- For a generic method, do not discard a claim because an earlier claim
  presented the same signature. Try it with its own enclosing bindings
  for applicability. Coalesce only successful duplicates for this call.
  The same declaration and projected **template** at this same occurrence
  have the same ordered arguments, explicit prefix and inference equations:
  the claim affects the constraint proof, not the solution. Do not coalesce
  just by a closed result or by a method's spelling. Retain original family
  positions, including when an earlier failed proof precedes the winner.
- Record the successful head, method, actual inputs and signature together
  for call, callee and selected name. In an instance, substitute the
  containing type and own arguments; link its verified class method or
  forward its existing interface slot. A method may accept weaker prerequisites,
  never stronger ones. An ordinary overload chosen in the definition stays
  chosen; there is no second search in specialization or in a target.
- Retain the selected environment, including its ordered argument
  sequence key, from inference through a suspended evaluation and
  checked reads. Compare the exact environment and declaration on
  the method and its name. For a nested instance, project each term
  into the implementing declaration's context. Check the resulting
  slots on first demand. A call with only a containing receiver has
  no method argument range.
- The selected operation supplies the direct source declaration and
  argument environment to specialization, evaluation and checked reads.
  Project these facts without copying the mutable operation. Constructors
  use their selected initializer and containing type. An indirect function
  supplies its own declaration and arguments. Where evaluation has a
  linked destination or a witness slot, use its verified implementation.
  Preserve distinct public endpoints for indirect and external calls.
- Assign each new request an immutable instance ID in discovery order.
  Its owner retains the single mutable row. Preserve that ID in call
  destinations, witness slots, pending work, closure creators and
  checked contexts. Resolve the row when reading its images. The
  final ordering of entry points never renumbers requests. Use zero
  for the unspecialized case in compact indexes and one plus the
  request position for a concrete instance.

## Interface delivery and invocation

Use [interface values](../../GENERICS.md#interface-values) and the
[invocation contract](../../LLD.md#5-read-surface). Distinguish **where
the implementation is proved** from **where a method is called**.

Store the argument environment once per claim, indexed by its source
head. Group claim positions by receiver in source order. Keep the first
position directly and allocate additional positions only for multiple
claims. A match and a suspended witness request identify their selected
head. Resume against that exact claim. Read the claim table separately
from updating requirement signatures and implementation answers.
Keep both indexes private to conformance. A generic receiver's answer
is a signature type ID. A concrete claim's answer is a method declaration
ID. Test readiness against the matching index for the same head and
requirement after resuming a request. A check that continued after a
diagnostic or a missing annotation can still have no answer.

1. **Signatures.** For each eligible applied interface, a slot is the
   exact requirement declaration in that application. Enumerate in
   declaration order. Use the existing conformance relation
   `(implements head, requirement) -> method`. Names are used to check
   the claim, never again to find an implementation. Type-only imports,
   aliases and re-exports preserve this identity. Never equate two
   applications just because one of their methods has the same type.
2. **Selection.** At an input, return, initialization or replacement,
   test the supplied type against the destination after substitution.
   Identity needs no adaptation. A class needs the exact applied claim;
   a variable needs that bound. This is a directed fit, not type equality,
   a new inference equation, or permission to widen a writable location.
   When two separately checked claims close to one exact application,
   keep the first matching head as proof. Both use the same class
   member for each requirement. Count matching destination arms once
   each, independent of the number of proofs for an arm.
   At a union destination use the exact arm first; fail ambiguous
   interface delivery rather than breaking a tie by declaration order.
   A losing trial commits no acquisition, witness, effect edge or entry.
   On commitment preserve the selected operation and attach delivery to
   its supplying occurrence in this context. For a choice of different
   suppliers, record the deliveries at the arms; execute only the one taken.
   If a conditional or coalescing argument has no ordinary join and
   there is no single fixed input, retain the pending arms during the
   argument preview. Every arm must fit the same substituted formal.
   A contextual join ranks as a nonexact fit. It supplies no inference
   equation and cannot invent an interface or a union. Thus for
   `draw(flag ? new Tile() : new Disk(), scale)`, a Shape input can
   accept both claims. Two equally good destinations remain ambiguous.
   Keep an ordinary join for inference and exact ranking when it exists.
   In `flag ? new Tile() : null`, prefer an exact `Tile | null` parameter.
   A `Shape | null` parameter can also take those two arms individually.
   A stored `Tile | null` has no such arm expressions to contextualize.
   Store each unresolved pair once in its argument preview. Refer to a
   nested pair by position and a typed leaf by its site and type. Visit
   the left arm first, charging each pair and leaf. Open an already
   joined union expression only for the candidate being considered.
   The finishing visit hands an unresolved pair to its parent separately
   from a checked action. Groups forward the same pair. Only the original
   leaf site supplies an argument mismatch. A missing decision without
   a retained pair stays a failed or interrupted check.
   Discard the pairs when the preview ends, including on failure or
   a dependency request. A winning signature retains no preview position.
   Check the actual argument under the winner after rewinding the trial.
   Move the call visit onto the inquiry stack. Keep its callee and
   existing literal operands there once. Save the next argument position,
   pending operand count, reachability and checked-operation state.
   Append only the trial suffix. Keep the winner on the inquiry statement
   while rolling back. Discard the suffix, restore the saved state and
   return the visit with the winner to the caller. A failed or interrupted
   inquiry discards its visit with the unfinished statement.
   Keep pending literal owners, contextual arrows and unresolved pairs
   in separate ranges at the visit. Begin each range at its first input
   position. Use one exclusive end for the visit and save it on preview
   entry. Restore that end across all three ranges. Discard a range
   that started in the suffix. An arrow exists exactly when its range
   remains. Never rescan the retained prefix to find one.
   Rank ordinary calls and operators with the current invocation's flow.
   Only the preview and a visit tracking a loop choice need storage for
   viable alternatives. Filter
   candidate owners in source order, preserving the first diagnostic
   site and signature even if an entire context fails. Only the winner
   transfers its inferred arguments and thread obligations. When loop
   analysis needs the other viable choices, retain their family positions
   and substituted signatures in order, including the winner's.
   For each tracked place keep the least and greatest mutation among
   continuing choices in the order read, payload, whole. Apply common
   writes directly. Link the extra possible write to its varying inputs.
   Keep an alternative that stops execution for the continuation decision
   alone. Revisit the choice if the contributing read changes.
   Read the committed delivery at its original occurrence, including
   any surrounding group, when recording the installed alternative.
3. **Linking.** A bound supplier in a template retains the proof
   obligation until substitution. For a class, share one witness per
   (closed class application, applied interface, actual claim head).
   Link each slot through its verified method using the ordinary instance
   key with the **concrete** receiver. Link the actual owned release
   dependencies on the same acquisition as for a direct owner. Register
   keys before following recursive dependencies. Charge the normal
   conformance, substitution, work and instance budgets. Do not build a
   product of all declared classes and all interfaces. Forwarding an
   interface payload never creates a witness for the interface itself.
4. **Calling.** A method on an interface receiver selects only from that
   interface. Fix the slot, signature and receiver convention at checking.
   Evaluate the receiver once before the arguments. The supplied payload
   and witness stay paired through moves, returns, branches, storage and
   replacement. Invoke the slot on that payload, not on its container.
   A selected bound method becomes direct for a concrete class or uses
   this same slot when instantiated with the interface itself. No second
   overload search, inferred subclass or user-written adapter.
5. **Safety.** Check the body of a receiver-independent caller under the
   promised contract, not the first supplier. Preserve actual loans,
   origin substitutions, receiver writes, possible failure and retention
   on each exit. Without a sufficient guarantee, do not infer purity,
   non-failure, independence or transfer safety. Never let an owned
   delivery hide required completion, a guard or a shorter-lived origin.
   A known completion obligation is already an error in the declaring
   body, even without a concrete caller. Recheck open storage when closing
   each requested instance. Overwriting an owned slot releases its old concrete payload, not the
   incoming one. A borrowed receiver owes no owner cleanup.
6. **Required evaluation.** Use the actual selected witness in the
   evaluator's private value or location and run only the reached method
   under ordinary eligibility and limits. A computed scalar can escape;
   neither a dispatch handle nor a hidden payload is a new materializable
   constant kind. Ordinary fact queries never execute a slot.

### Public observations

- `CheckedType.kind()` distinguishes Interface from Self and a class.
  Expose its declaration and applied arguments. An interface declaration
  alone has no executable entry.
- The checked supplying use keeps its original `kind()` and `type()`.
  Its `interfaceDelivery()` identifies a new delivery or none. A new
  delivery exposes the destination and selected claim or bound in a template, or
  the closed witness with receiver type, claim head and ordered
  (requirement, implementation entry) pairs. Exact interface-to-interface
  forwarding uses the existing value. Do not claim a second delivery.
- The closed call exposes `InterfaceEndpoint`, the actual `receiver()`,
  requirement via `declaration()`, applied interface, `callableType()`,
  modes, origin arguments and exits. It cannot supply a unique `entry()`.
  A direct call still can. Keep `implementation(head, requirement)` a
  declaration query, not a runtime search. Finalization validates all
  slot and owner relationships; no public read adds entries.

## Close criteria

Use [B06–B08 and C01–C03, C08](../../TESTING.md) through public checked
programs. Check the following independently:

1. Reverse the claim order in the example. Check the selected head and
   concrete implementation from actual contexts. Reject missing claims
   even for matching shapes and unused callers. If both promises justify
   the same requirement, accept it once. Distinct requirements which tie
   must still fail. Refuse an implementation with a stronger receiver.
2. Reverse overload order, preserve ties and incomparable argument costs,
   and reject an invalid winning access without retry. Check back-edge
   dependencies using [loop rules](../P02/LOOPS.md), including a three-cell
   cycle and the control with independent guards. Exhaustion cannot certify
   a winner. Check ordered source operands even for right-owned slots.
3. Inspect a single template occurrence in both query orders. Keep
   different constructors, containing types and static values distinct
   even with equal signatures. Repeated identical requests must share
   one entry. A foreign context cannot answer a use. Reject a restricted
   constructor directly and through an invalid forwarding alias.
4. Match matrix inner dimensions by exact binder identity, reject unrelated
   open dimensions, and inspect the selected shape in concrete calls.
   Check size-dependent violations with both definition use and concrete
   origin, while an invalid universal operation fails before any use.
   This proves symbolic selection, not the execution of an array product.
   Origin and loan checks, full libraries, fixed storage and actual
   left-to-right runtime results remain the corresponding later gates
   in the [plan](../../PLAN.md).
