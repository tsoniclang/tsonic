# Decisions, failure and cleanup

[Writer entry points](../LLD.md#entry-points)

## Observations, failure and departure

Record whether C# can fall through the end of a block as statements
are appended. A compound statement uses the answers of its completed
children. Appending a nonempty prefix carries its last statement's
answer. Only the fallback required by the C# compiler uses this fact.
Shared still selects every source exit and its cleanup.

At `Sequence.fallthrough` use the outcome for the actual transfer.
An explicit completion path takes `completed`. An implicit function
exit takes `left`, including the end of a void body with owned
parameters. Consume its cleanup entry before leaving. A plain CLR
method can fall off the end. A ready or suspending task with no
source result returns its unit after that work. A closing cursor
uses `yield break`. `resumesWaiting` always preserves its pending
transfer. An unreachable fallthrough does none of this.

`Use.access` and `Use.mode` answer different questions. A read
argument with `CopyValue` observes its independent value before
passing it. If the C# formal takes `in` and the source names a
place, save the value once so a second argument changing that
place cannot change the first input. A later `Lend` observes the
original place. For a saved read of an owned call result, the
temporary is an independent value even where the body gives it
an address for a subsequent borrow. A `Read` or a projection of
a live place can bind by reference. The signature of a ref-returning
call, rather than a syntactic invocation, supplies its mode.

`Store.previous`, `Store.condition` and `Update` use one prepared
destination. Stabilize an observable selection before reading its
old value and before the right operand. An unchanged local or
direct field chain needs no extra ref. The exact saved coordinate
is also used by the install. A `Lend` capture in an environment
holds the original location. Reuse a shared cell, or bind a typed
getter to a CLR local or the sole supplied reborrow backing with
its selected field and evaluated index. A captured ref local itself
cannot be a lambda capture. Never replace a mutable capture with
a copy. Capturing a moved value does not move it twice.

For a checked bound use the original event's site, comparison and
failure route. `BoundFailure` writes `Fault.At(site, Messages.Bounds)`.
Save a failing check's error before a selected cleanup suffix and
allow that suffix to replace it. Only a language failure is caught
by the source handler. No failed index reaches the store or its right
operand. Skip a proven bound. A `TestOnly` bound runs in test builds. An `AlwaysCheck` bound runs in every build. For a
conversion with the truncate-or-fault rule, translate overflow at the
conversion itself. Evaluate the operand before entering conversion
handling. Preserve any earlier language failure and the selected site.

A sum cast delivers into the cast expression's own closed type first.
The following consumer accepts that exact result. A checked narrowing
selects its declared destination tags. A delivery widening that
result selects the source tags. No intersection of arm sets proves
an additional narrowing. Identity transports the same representation.

## Protected completion and projected entry changes

Read `Protected.after` after normal completion of the native protected
statement. Keep its selected onward work outside both handler and
finalizer. Use the single supplied local answer for a shared operation
in a finalizer. Distinct answers require the active waiting context.
For a projected first entry sample all guards before its changes,
also on a continuation, failure during cleanup or `NoWork`. Read
changes from that entry only. A skipped action does no work.
The enabled action still consumes its own `before` list.
A constructor whose identity uses `Owner` starts with
`Owner.Create<T>()` so its fields address an allocated payload.
An ordinary struct constructor keeps CLR initialization.

## Backing storage, absent arms and admission

A separate record keeps its generated empty CLR constructor as the
single allocator of its storage. A source constructor with inputs
chains to it using `: this()`. A source constructor that would occupy
that same empty signature uses the existing static factory form.
A separate record factory initializes its receiver with `new T()`.
This ensures that the first write through a ref property has a
destination, including in recursive aggregates. Neither case changes
how inline records are passed.

For `UnionLoan` the absent alternative has tag zero and no address.
An observation of this alternative preserves receiver evaluation and
returns the empty representation. It never asks `As<T>()` for an
absent payload. The typed descriptor carries the absence through a
subsequent loan to another optional.

A background statement evaluates its task once before attempting
admission. Only the admission runs inside a catch of `Fault`. The root
ends the work on rejection. Pass the resulting fault once to
`selection.facts.driver.report` with `true` using that method's normal
executor argument. Continue the containing block if reporting returns.
A failure of the report itself escapes, as does rejection of an explicit
`task.background` invocation. Once admitted, the frame owns failures.

## Guard storage in a fresh routine

Reserve flag homes from the projection before emitting any paths.
Emit a region's initial declarations at its `Sequence.enter`, including
re-entry on each loop visit. A region with no lexical declaration has
its initial values in the fresh routine prologue. Preserve these homes
across suspension. No second traversal of the body is needed.

`InitialFlag.initialRead` permits omission of the initial write only
when false. C# checks a `finally` from the assignment state before
its `try`, so emit the supplied initial value at declaration. A write
in the `try` alone would cause CS0165. `rewritten` distinguishes a
second assignment on a reachable path. Both cases use an ordinary
`bool` local in C#. A `const` cannot receive even one later write.

`Guarded.join` identifies a common continuation within a general plan.
Addressing each reached step by plan and position already gives both
arms one label for that continuation. Keep the label distinct from the
entry’s final destination. A null join requires no extra label.

At a named normal completion enter its selected `Path` once. A local
continuation has no such work. A value that precedes the entry must
be evaluated before the entry. Installation in a replacement plan
belongs to that plan. Only the first projected entry owns transfer
changes, including at handoff and after a wait. Keep `before` at the
enabled end itself. A plain start already has the prepared task.
Only a background statement needs a native admission expression.

## Calls that end removed contents

Read `Outcomes.replacement` on the call’s invoke event even when
`Invocation.fails` is false. Preserve the same entry, samples and
guard changes as for all replacements. A projected `EndRange` acts
at the call itself. The CLR list operation publishes the shorter
length, releases detached items in reverse order and reports the
last failure. Pass that one expression as `ContentCall` to the
action. Its exception takes `Action.failure` through the ordinary
cleanup writer. Never repeat an end by indexing a shortened list
or reissue the call on its own failure path. A transfer of an item
to the caller such as pop supplies no such action. A direct failure
of the invocation uses the separate `failed` outcome.

## Decisions with only one successor

Read `Use.decision`. When the event has one direct `Outcomes`,
`Impossible` in `yes` or `no` removes just that edge. When
`outcomes` is a list, retain the ordinary native test. Inside a
CLR finalizer its runtime condition handles all incoming reasons.
No context is needed to print the original test. Never select a
waiting chain merely to simplify a condition. Evaluate the test once at
the original point, including every iteration, even if its truth
value is fixed. A branch with an impossible false edge runs its
true arm directly even when no else was written. A loop can use
`while (true)` with the required observation at the test point.
Keep a normal C# condition whenever both outcomes are possible.
A return operand of type `never` ends with the same explicit
unreachable endpoint as a nonreturning conditional arm. There is
no language return or replacement of a pending result there.

## Checking emitted outcomes

Follow [the shared writer contract](../../../../shared/design/hld/writers.md#checking-emitted-outcomes).
A frame starts with the selected body's `emission()`. Its obligations
are independent of visits. A call records replacement in the arm that
performs the range operation, separately from failure. A store does so
at the selected installation. Ordinary lexical edges and propagation
use native disposition only when the CLR performs the transfer without
extra work. Local completion, failure, loop exhaustion, close and
return report the actual group or the supplied resumption index where
their work is emitted. Report an impossible alternative as such.
Never report from a query, preflight scan or group comparison.
Every accepted body passes `check()`. Shared's negative test in
`test/program/control/emission.mjs` omits only the replacement of
a clear. The C# target also runs the ordered failing-end examples
against actual emitted code. A complete mask cannot prove order.

For target dispatch the only input from a link is `Dispatch.callable`.
Its supplier selects a body number or an external key. Use the
published callable type directly without a reverse table of nodes.

The failure boundary belongs to the operation that can fail. For
`consume(move(x), 1 / n)`, an exception from division runs the
`Observe.failed` entry before control reaches the user's handler.
The call has not received `x` yet. A failure from an awaited
operation similarly belongs to `Suspension.point`. The writer
shares one `protectedValue` for these and invocation. It emits a
catch only for residual work outside existing protection.

The wait and its continuations use the same native group. The
awaiter owns cancellation of the child. `Gate.BeginClose` takes the
child of `Wait` before resuming the parent with `Closed`. In this
context `Resumption.outstanding` identifies the whole end that has
already run. Emit no second end for that binding. A projection, a
different local or the enclosing file in reading 14 remains subject to
its selected cleanup. If `closed` at the operation
still has work outside surrounding `finally` blocks, catch the runtime
`Closed` at that await and run the residual transfer. Propagate the
same close unless the transfer fails. Carry such a fault on `Closed`
so a source catch cannot intercept cancellation. An empty transfer
needs no catch. A pause has no separate list of deferred blocks.

A traversal advances inside its test. On a missing item follow
`request.exhausted` even on an asynchronous request, then
`left` at `Traversal.exhausted`. The item is unavailable on this
edge. On success take completion before delivery. A native `foreach`
supplies the test when every outcome is native and the source and
element facts permit it. A guard update on either outcome requires
an explicit advance. A source `break` skips the missing-item path
and meets it at `onBreak`. The corresponding implicit leave of
an ordinary loop is the negative test edge, including for `do`.
