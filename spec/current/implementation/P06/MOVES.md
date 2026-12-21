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

## Direct field holes and failure

Allow a direct chain of writable fields of a mutable local owner. Every
intermediate step must be an actual stable field, not a narrowed union case,
temporary, loan or getter. Moving a narrowed **leaf** takes its entire field,
not a reference into the arm. Removing a child opens a hole, **not** a new
whole-owner state. Use the same sparse readiness cells and transition log
as for a root, keyed by checked place identity. Keep only open holes in
the overlap check; index maintenance follows the same forward and undo
transitions. The full selection must be readable, but qualifying an
independent sibling does not read the whole parent. Reject overlap of a
read, update, move or whole replacement with a hole (MOVE02, related field
declaration; repeated or conditional extractions may have different sites). The one
write through a hole is the installation of that exact field; check
again after the right operand. Use the existing field installation modes.

Check open holes at each reached destruction boundary, including nested
block exit, return and loop transfers. Only bindings leaving that edge
need restoration there. A continue retains the loop initializer, not a
body-local owner. For example, moving a local field and then breaking
without refilling is invalid when the loop body owns the local, but an
outer owner may be refilled after the break.

A [language fault](../../VALUES.md) also leaves the current unhandled
scope. Before accepting an intervening operation use its actual reachable
failure behavior. Follow selected bodies, including recursive cycles, only
when required. A call that diverges without error need not unwind; a
never-returning call that raises an error does. Ignore skipped alternatives
and operations performed solely during required evaluation. An opaque call
has no implied safety guarantee. Do not assume that an unfinished recursive
callee is non-failing. A possible failure before restoration rejects the
unrestored exit, not all intervening calls. This is the failure projection
of [recursive effects](../../CHECKER.md#recursive-effects). Follow the
actual [handler and cleanup edges](../P07/UNWIND.md). At each leg of a
failure consider **only** holes whose owners leave on that leg.

For example, if `p` and `saved = move(p.body)` are outside a try, both
normal and exceptional paths through `try { mayFail(); } finally {
p.body = move(saved); }` can restore p. A restoring catch works for its
own incoming failures if the normal path also restores before destruction.
Move the declaration of p into the protected block and neither handler
can repair it: that block releases p **before** reaching either. An
abrupt exit in finally is a fresh destruction edge even if it suppresses
the original failure. A resumed failure uses the post-finally state and
the original operation's effect, not a new synthetic throw.

### Failure query (first P07 consumer)

Use one failure query at the reached action, not a scan for operation
spellings or for files that contain transfers. Keep a pending pair only for
a potentially failing operation that crosses an unrestored owner: the
actual selected site and a live field origin. Immediate exits and possible
failures use the same lookup; charge each skipped fragment there and the
matched one at the immediate finding or pending obligation. Retain reach
exclusions for operations checked but not executed, including operands
past a nonreturning argument. Rewind
both with their owning body on provisional rounds. A stopped branch cannot
acquire a move grant or consume readiness even though its syntax is checked.

With no pending pairs, build no graph. Otherwise, before publication:

1. Resolve each demanded operation in the committed action table. Use exact
   scalar facts, selected domain and arithmetic mode, e.g. `checked(n / 2)`
   cannot overflow or divide by zero; `checked(n / -1)` can overflow for
   signed minimum. No folding of dynamic values by assumption.
2. Follow the selected constructor, operator, named function or concrete
   method. Through an immutable function binding, follow the original
   initializer including grouping and ownership transfer. No concrete body
   via a callable parameter, mutable binding or unconcretized interface means
   possible failure, not presumed purity.
3. Once per demanded declaration, visit only its committed body, skip
   unexecuted operations and keep reverse dependencies to exact callers.
   Mark direct failures and propagate to callers until stable. A cycle
   without a failure source is not itself a fault. Work covers body rows,
   provider steps and propagated edges, including refusals during closure.
4. Diagnose a failing dependency at the originating operation while the
   field is still absent. Keep the field declaration as related evidence.
   Do not change the selected provider or erase evaluation to force success.

For example `move(cell.value); cell.value = keep(n);` is legal if the
selected body merely halves an integer. If it divides by a parameter it
may fault before installation. A different, unused overload is irrelevant.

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
