# Loops and stable call choices

Apply [source control](../../LANGUAGE.md) and
[flow and selection dependencies](../../CHECKER.md#flow-and-selection-dependencies).
The same source tree supplies binding, execution order and the public
reader. Do not lower loops to branches or recursively check their bodies.

## Syntax, scope and publication

- While has a test and body. For has an optional initializer (a single
  local declaration or expression statement), optional expression test,
  optional ForUpdate enclosing an expression, and required body. Keep
  written order. Require both separating semicolons. Break and Continue
  have no label or expression. A bare declaration cannot be a branch
  or loop body. Apply ordinary statement termination to the body and
  transfers. Bind an else to the nearest incomplete if.
- The checked loop use exposes `loopInitializer()`, `loopTest()`,
  `loopStep()` and `loopBody()` as source references. An absent role
  yields null, not an invented literal. Omitted test means Then. A
  transfer exposes `jumpTarget()` for its nearest enclosing loop, even
  on an unchosen arm. Diagnose a transfer without a target as LOOP01.
- A For introduces its own scope. Its initializer precedes the first
  test and is checked once. Its local is visible to test, body and step,
  never after the loop. A While itself introduces no bindings. Keep the
  block body's own scope. Allocate in source order, including unreachable
  scopes. At run time each body entry creates fresh block bindings.
- A loop region accumulates reachable abrupt exits in execution traversal
  order, including the initializer, test, body and step. Propagate returns
  and nonreturning sites to the outer region. Break also crosses the For
  scope but never the enclosing block. Continue leaves body blocks and
  goes to the step or directly to the test. It does not leave the For
  scope. The test's false edge gives a normal For exit; a break gives
  its own exit, not a second normal one. Validate bindings, targets,
  scope ranges and reachability before publication.

## Facts and iteration

Keep one immutable fact per observation in the sparse log. Storage
carries definite absence, possible installation or definite readiness.
A tested view carries its exact cases, proof and choice dependencies.
A held continuation carries an optional suspension history key. An
empty history is the identity for joining histories. Only backing
support may treat absence as no demand at a storage join. Select
observations by their typed payload and compare their facts by value.
A join across domains is an internal error. Lend the flow's nullable
dependency and history slots directly during the join. Neither needs a
table when no fact depends on it.

Use the same sparse undo log as [branches](EXPRESSIONS.md). Mark the
header after the initializer. Snapshot changes on the false edge and on
break for the exit join. Merge all live continues with normal body
completion before evaluating the update. Only live completion of this
position goes back to the header. A nonreturning initializer, discriminator
or update ends that path at its actual source role.

Undo each change before handing it to a saved arm. Consume arm
projections before installing the joined value. A conditional exit
needs a case comparison against the old view. Record a dependency
on reachability only if it protects that view. Do not keep a dependency
for the discarded comparison. Give each arriving path one ordinal and
each changed slot one contribution per path.

Merge changed cells only. An untouched incoming path contributes the
previous state, not an empty cell. The initial header always participates:
a back edge may widen the stored cases or change definite initialization
to possible initialization, but never erase the first entry. Exclude
bindings introduced inside the body. Track both a binding and its
actual storage type: a fresh inferred local in a repeated region can
have a wider domain than an initial observation of its initializer.
Never grant whole-slot access from a stale inferred type.

The flow owns its pending choices. Record the reads once at the call
and keep the graph private through invalidation and cycle reporting.
Carry a single stable, retry or cyclic result from feedback through
closing or restarting the round.

The flow stack owns the current header marks and the sparse reads
visible to nested loops. The scheduler's active round owns the two
incoming states for update and exit. Keep both through a pause in the
test or update. Resolve marks on the current flow row when collecting
and rewinding. Verify the body when removing that row. Close the inner
iteration before applying an edge to the enclosing one.

Use private round marks for actions, generic obligations and demands,
payload grants, constants, exit ranges and findings. When a header
changes, discard that round and check again. Do not discard actual
work already consumed. No partially checked context or provisional
generic instance becomes visible. Keep at most the remaining diagnostic
capacity and the first excess finding; debit actual stable findings
once. Exhaustion of any resource is terminal, never an overload result.

An ordinal limit on the scope table does not mark a round. A deferred
closure may populate earlier lexical slots after a later sibling has
already completed. On feedback discard every Block and nested For in
the round's paid source interval, from the first written test, step or
body through the end of the loop. Never clear the initializer (its
captures and subscopes precede the round), enclosing blocks or siblings.
Rewind any completion-order release log independently to the mark at
round entry. Only a stable round may close the For scope itself. A
declaration retry discards its entire private table; a candidate trial
discards its temporary streams without publishing a table.

## Selection dependencies

Retain the actual applicable candidate set during a loop choice. Compare
effects on each selected receiver and input: read, write within payload,
or whole-slot write. Apply the common effect immediately. If alternatives
can differ, retain the exact narrowed reads on which their applicability
depends. Follow grouping and inferred local inputs. Use the observation
at argument evaluation, not the state after a later operand.

Connect the remaining potential writes only to the affected case facts
using the same projection index as definite writes. A flow join combines
their possible origins. A direct fresh test replaces a pending fact on
the proved edge. A disjunction with a bypass must not erase the earlier
dependency. Overwriting the slot removes that evidence. Nested loops
share the enclosing demand calculation: a break can reach the next
outer operation, a return cannot reach either header.

A call that could either return or terminate has a pending normal edge
until its choice is independent. Only returning candidates contribute
writes on that edge. Carry the condition through each arm and transfer:
a mutation reaching the header exclusively over the pending edge cannot
establish loss of a refinement yet. A bypass that reaches the same write
independently needs no such condition. This includes a snapshot read
before a write where the call follows the write. Do not suppress the
back edge on a provisional never result or introduce an artificial
runtime return. A call whose candidates all terminate has no normal edge.

After known flow stabilizes, follow pending origins through the header
links. A choice with no intervening pending operation is independent:
release its effect, then propagate again. Never assign a broad winner
to break a cycle. If all remaining choices wait on other choices, follow
real dependencies to a repeated choice. Report LOOP02 for each call
in that cycle, with the intervening call and the original tested
subject as related locations, in that order. Traverse iteratively,
charging work for graph edges and repeated source regions. No target
consultation, alternate backend rule or retry after budget refusal.

Use the two- and three-cell witnesses in [B07](../../TESTING.md),
reversal of source and declaration order, independent tests, a bypass,
identical candidate effects, inferred copies, nested loops, terminating
paths and every earlier work cut. Check concrete grants, selected entries
and scope exits through the installed public reader.
