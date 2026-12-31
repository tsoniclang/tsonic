# 3a. Departures and release cases

[The projection](../../../shared/design/lld/program/targets/control/cleanup.ts)
is the sole authority for work. [Part 3](03-loans-and-releases.md)
chooses locations. [Part 5](05-tasks-and-threads.md) supplies the active
waiting and closing context.

## Three scope cases

Look up `cleanup.regions[scope.position]` once on entering a sequence.
These cases are exhaustive. An entry into a replacement or residual plan
is independent of the region of the surrounding scope.

| Scope answer | Entry answer | Native form |
| --- | --- | --- |
| null | No local region | No scope-end code. Apply any projected entry changes and follow the supplied destination. Keep authored protection and local replacements. |
| `Region.form` is `Ordered` | `NoWork` or `OrderedStart(index)` | NoWork skips this entry's ends only. Otherwise `writeOrdered` starts at index and follows the supplied list through the last end. |
| `Region.form` is `GeneralRef` | `NoWork` or `StepRef(plan, position)` | NoWork still follows success. Otherwise `writeGeneral` addresses that exact projected plan. Emit each reachable guard and action once. |

Initialize `Region.initial` at `Sequence.enter`, including each new loop visit.
A scope without a sequence initializes once on fresh routine entry.
On resumption keep the existing values.
Never infer simplicity from the number of actions, sort by declaration
order or compare suffixes. `StepRef.plan` indexes `cleanup.generals`
even for a replacement within an otherwise empty or ordered scope.
A `General.steps` entry describes projected cleanup only. No file in
the target can read the verification steps.

## Leaving and entering

1. At a reached point read the event in the owning row.
   Select the exact `Outcomes` for the current
   waiting and closing context. Null signals do not apply. An impossible
   outcome emits no edge. A local outcome continues locally. On `Path`
   pass its transfer to `depart`. Preserve the pending reason, payload,
   mode, crossed scopes, arrival and ordered continuation.
2. For a failed path read `Entry.failure`. `PassOn` uses CLR propagation.
   `EnterCleanup` starts at its specified scope and entry with the same
   pending transfer. `Handler` uses the supplied local departure. Catch
   only language `Fault` in source handlers. An owner-close signal bypasses
   those catches. Preserve the distinction between a failed child, failed
   invocation, failed cleanup and a failure inside a handler.
3. `enterCleanup` looks up the selected entry by owner and position.
   Snapshot `Entry.sample` before `Entry.changes`. The projected first
   entry owns every transfer write, even for `NoWork`. Apply them
   once at that entry. Evaluate `Change.unless` against the pre-change
   flags for that group. Skip just that write when true. Sample anew
   on the next entry. A guard tests its saved value throughout this work.
4. Dispatch by `Entry.start`. At successful completion continue to
   `Entry.success` with the current pending transfer. Another key
   starts the indicated entry. Only `Arrive` calls `arrive`. A local
   successor, `CatchAt`, `FinalizeAt` and `Finish` have distinct meanings.
   Never repeat the call handoff or a store installation on arrival.
5. Write the completion of `onContinue` directly after the body of a
   round, in a loop and in a traversal and before any step. An item
   which the body does not consume ends there.

## Ordered work

Use `using` exactly when acquisition creates the complete resource,
the managed disposal operation implements the selected end including
failure and executor behavior, disposal order and lexical extent agree,
and neither mutable access, movement, reassignment, partial occupancy,
guard changes nor an early end requires another form. Keep a disposable
struct concrete. A mutable owning struct with a mutating disposal
member uses explicit cleanup on its writable home under the
[receiver rule](LLD.md#owning-structs-and-clr-receivers). Do not create a wrapper merely to enable `using`.

Otherwise use a lexical `try/finally` where CLR unwinding matches the
supplied destinations. Start protection after successful acquisition.
Share the same finalizer across every throwing expression and normal
exit with that duty. A shorter suffix can start in the enclosing region
or use a typed acquisition flag where native nesting cannot express
the entry. Never wrap each use in its own copy of the scope ends.

Check both successors of a protected interval. Once the writer leaves
an end to CLR unwinding, later ends on that exit must also unwind in
enclosing protected scopes. If either success or failure continues
with explicit work, emit the interval at the departure in the supplied
order. Explicit work includes sampling or changing guards and selecting
a pending context for a native finalizer. In particular, a throwing end
must select the failure context even when no other end precedes entry
to that finalizer. A selector written for success cannot stand for failure.
For example, when a finalizer throws, its local must end before
the displaced return value even if the local's own end cannot fail.

For each `OrderedEnd` test its sampled condition if present. A false
condition skips both `before` and the end. A true condition applies
`before` once, then calls `writeEnd` at the supplied site. Place
infallible consecutive ends together. Protect remaining required work
from each fallible end with a nested finally. For a long sequence use a
single typed pending fault and sequential guarded calls so both source
growth and nesting stay bounded. Continue after failure. Only the last
escaping failure takes `Entry.onFailure` after the suffix. When native
unwinding already implements that departure, no catch or fault local
is needed. A differing destination uses the supplied pending transfer
outside the finally. Never branch out of a CLR finally.

## General work

A native finalizer covers only the plan whose ends it implements. A
replacement in the same lexical scope may have its own general plan.
Execute that plan at the store, including the installation and the
completion of the new value, before any later read. Apply the same
identity check when deciding whether an outer plan still has explicit
work after a protected end.

At `Guarded` branch on the sampled guard. At `Action` apply `before`
once and execute `work` at `site`. Success follows `success`, a failed
end takes its own `failure` departure including residual work. A null
ordinary successor on an action or either guard arm completes this
entry at `Entry.success`. Write a guard as `if` and `else`. Both arms end
at `Guarded.join`, whose steps follow once after the `if`. Never jump
into a protected region,
across a declaration needed by its target or out of a finally. Use a
local dispatch outside the protected block for incompatible transfers.

| Work | C# effect |
| --- | --- |
| `EndValue` | End the exact held location using the selected hook, type policy or external. Consume the duty before any reentry. |
| `EndRange` | Read bounds recorded at the shortening point. Publish the new count first. End old count minus one down through the new count, continuing after failure. |
| `EndOffer` | Withdraw and end the indicated offer once, only while still held. |
| `ReleaseStorage` | Release the requested physical storage at that binding, independently of a semantic hook. |
| `Install` | Resolve the named entry's `install`. Write the saved source to its original destination and execute the `at` event once. |

Evaluate a replacement before the old end. The selected private save
of the entire owned right operand can already be that evaluated value.
Use its local directly in all installation paths when the operand still
denotes exactly that slot and no remaining projection, take, conversion,
storage indirection or alias can affect what it supplies. Keep a separate
snapshot for an expression that still has work to do. A compound update
saves the previous value for computation, not its result for installation.

When the supplied branches after an old end share that installation,
use `try { old.close(); } finally { place = next; }`. This is a rendering
of the named replacement plan. If a branch has additional work, follow
its actual successor. The encompassing scope keeps its own form.

## Protected transfers

Use CLR return, break, continue, rethrow and finally whenever they
execute the given arrival and continuation. Every source finalizer is
a native CLR `try/finally`. A pending return displaced by a failed end
may itself have a duty. A source finalizer cannot return, break or
continue out of it, including on unreachable code. A yield in a
finalizer is refused unless it belongs to another function, even on
unreachable code. An error or throwing call in the finalizer replaces
the pending return, break or continue and ends a displaced return owner at its residual entry. A
locally handled error preserves the outer transfer. An await in a
finalizer uses the ordinary CLR suspension under CLOSE01. When the
selected residual work after the finalizer differs by incoming reason,
save the typed result or fault and only the necessary reason
distinctions. Keep the pending transfer and the native finally with
the CLR, select the native waiting context at the event and run its
residual work once. Consult the matching `Context.waiting` entry and
`closing` stack for inner exits. An escaping error executes its exact
loss and residual work before delivery. Preserve the original exception
and site when forwarding an unchanged failure. No result, error or
transfer is boxed to carry it through this selection.

For a pending owner that a finalizer may displace, declare the typed
home once at routine entry as a conditional local. Its scope covers
sibling and nested protected statements. The return that enters the
finalizer requests this storage and installs the owner on its path.
There is no second reservation pass over the finalizer's inputs.
A direct return uses its own local for any failing end, even if
another path carries the same binding through a finalizer.

An inferred result includes only values that can reach the caller.
For example, in a function that catches the error from
`try { return mark(); } finally { throw new Error("x"); }` and returns
an integer, `mark()` may produce text. When the leave has no
`Outcomes.delivered`, evaluate the operand in its own type and keep
its pending owner through cleanup. If the checked departure installs an
owned payload, deliver the operand into that binding's type. For example,
an arm installed in a pending union needs its tag even if the finalizer
always throws. The caller's inferred result supplies no conversion here. A void method can use an empty return. If the pending
operand cannot serve as a native return, branch out of the protected
scopes to one unreachable end of the routine. CLR runs the intervening
finalizers on the way out. Their failure prevents arrival. Do not raise
an exception at the return site, which could enter a local handler.
