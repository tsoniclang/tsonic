# P06 — transferring an owner

This implements the [ownership conventions](../../OWNERSHIP.md#passing-and-binding)
and [checker flow rules](../../CHECKER.md), not a new callable convention.
Tests are the local transfer part of [B01, D01 and D02](../../TESTING.md).
A source transfer is independent of how a backend realizes the value.

## Binding and meaning

- Resolve the value through ordinary lexical, import and core lookup. The
  callee must resolve to the actual core `move` operation after grouping.
  A user function named `move` is only that function. No type arguments or
  first-class intrinsic. Exactly one operand; do not turn it into an implicit
  copy, not even for an integer.
- A whole local must be an initialized owner. Both `const` and `let` permit
  transfer; only the latter permits restoration. Loan parameters (including
  mutable ones), module constants, fresh results, computed expressions and
  already transferred locals are not such places. Diagnose absence of transfer
  authority at the operand (MOVE01), unavailability at a local read (LOCAL01,
  related declaration) and an overlapping grant at the conflicting operand
  (ACCESS03, related grant).
- Read the value once with its current refined type. The result is owned.
  On the normal edge retire the **whole** binding and its refinements including
  descendants, even when it currently holds a narrowed case. Record the source
  operand and actual intrinsic with `MoveTarget` and `ExplicitMove`; expose
  `MoveArgument`, no invented callable type or entry. Check those associations
  before publication. No test for availability at runtime.
- A move is instant, not a new grant to the caller. Check all still-live grants
  in evaluation order including receiver, earlier actuals, and addresses
  depending on a parent. A fresh detached result does not keep the original
  place borrowed. Thus `pair(x, move(x))` conflicts for two read parameters;
  `pair(copy(x), move(x))` does not if the explicit copy is legal.
- An immutable local used as a static argument must be live at that
  occurrence. Record unavailability at the explicit argument list before
  evaluating runtime arguments; inspect it only when trying a static slot.
  Thus `length<size>(move(size))` can use the same owner, but
  `move(size); length<size>(1)` cannot. An ordinary type alternative in
  the other namespace is unaffected. Structural annotations resolve at
  the point of use, before processing the initializer.
- Required scalar execution in an activation uses the same action order and
  step budget. Consume that activation's local, never external runtime state.
  No module evaluator for move and no implicit constant substitution for an
  effectful move.

## One flow domain

Use the ordinary initialization fact and its sparse changes, not an
independent moved-name set. An initialized local starts ready, an
uninitialized one empty. A transfer makes it empty. Reads, compound updates,
new grants and repeated moves require ready on every reached incoming edge.
Plain assignment inspects readiness **after** its right operand, so
`x = move(x)` reinstalls, rather than replacing an already-consumed value.

| Before successful installation | Checked operation |
| --- | --- |
| Empty on all paths | InitializeLocal |
| Ready on all paths | ReplaceLocal |
| Both possible | ConditionalLocalWrite |

Use the same joins for statements, conditional evaluation and short circuit.
A terminated arm contributes no normal state. Include the zero iteration edge,
fallthrough, continue via the step and break via the exit. Widen on a changed
backedge and recheck the body; a declaration inside a repeated body starts
fresh on each entry. Never retain provisional diagnostics or actions from an
abandoned round. Existing flow and access costs apply to the actual deltas,
comparisons and path walks.

## Closure and boundaries

Reject reuse after a single possible transfer, including at the next loop
header. Accept all-path restoration, transfer on an arm that exits and
a new owner on each iteration. Compare checked assignment modes, local,
target and operand identities. Check imported renaming versus a same-spelled
user function, scalar consumption, noncopyable nominal return, mutation
and read conflicts, closed evaluation and one-below budget refusals.

[Field extraction](../../RESOURCES.md) requires a direct writable field of
a mutable owned aggregate. It must retain independent sibling readiness
and require restoration before whole use, transfer or destruction on every
exit. Whole-root rules do not authorize field extraction. Neither this
slice nor scalar execution closes owned formal parameters, cleanup,
closure captures, returned loans or exceptional edges.
