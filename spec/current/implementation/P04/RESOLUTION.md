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
- Test scalar fit and invariant inclusion, then take the unique candidate
  dominating every other viable one position by position. A tied generic
  is not worse because it is generic. No trial mutates ownership, publishes
  a speculative diagnostic or forwards a losing candidate's requirements.
  An unavailable prerequisite suspends the containing check. Resume with
  the same inputs once available. A work refusal is terminal, never a
  failed overload.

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
  containing type and own arguments; use its verified implementation for
  this requirement. An implementation may accept weaker prerequisites,
  never stronger ones. An ordinary overload chosen in the definition stays
  chosen; there is no second search in specialization or in a target.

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
