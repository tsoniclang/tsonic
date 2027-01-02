# 5a. Executor boundary

Use the closed [writer contract](../../../shared/design/hld/writers.md).
A checked callback can have both an executor convention and a bounded
region. Each convention has its own field and lifetime.

## 1. Closed calls

Use the type in `selection.facts.driver.executor`. Reserve a hidden parameter
only under the following decision. Keep the receiver and every written
argument at its original source position. Do not shift a declaration
index or user argument name. Use one convention at both ends of each
binding, including calls with no source inputs.

| Position | Shared decision |
| --- | --- |
| Instance or closure body | `Signature.implicit` with the selected Executor entry |
| Indirect or forwarded callable | `selection.facts.needsExecutorValue(type)` |
| Interface slot | `selection.facts.needsExecutorRequirement(id)` |
| Release, including a failed end | `selection.facts.needsExecutorRelease(type)` |
| Generated external adapter and calls to it | `selection.facts.needsExecutorExternal(id)` |
| CLR provider or runtime operation | `program.external(id).rules.effects.needsExecutor` |

Preserve the executor through adapters, callbacks, returns, suspension and
cleanup. An adapter for a body with less demand can ignore an unneeded
hidden input. Thread affinity and starting a task are separate facts.
Selection has closed all suppliers and ends. Never recompute their demand.

Resolve the driver's declared CLR class once. Pass a reference to that
class through hidden calls, without acquiring its disposal duty. The
source owner still owns close. A generated adapter takes its hidden input
first. An inspected provider declaring caller entry receives it **last**,
after all written parameters. Count it in the CLR signature only.

### Release

Pass the executor by value to a demanded hook, generated policy or
work traversal. Keep it on the traversal stack only. A demanded Step
reads it there. A missing executor is an error. Other traversals use the
plain stack and the same Step signature. Generic owners take the release
policy by value for the operation. Its readonly struct carries the selected
executor or is empty. Moving a value never moves a caller executor with it.
A generic struct has one End for all applications. [Generic classes](01c-generic-classes.md#the-end-of-a-generic-struct)
shows how it takes the executor if one of them needs it.

A function value or an implementation that ends as a single local, a saved
callee or an outstanding offer runs its demanded release as work with the
executor of the current body. Its own end operation has no executor and
serves only the types without that demand.

### Library entry

AdmitRoot takes the executor if the frame body or its stop action needs
it. Give it to each only on its own selected demand. Wake is independent.
A CLR entry takes the selected executor first when its body needs it or
when publishing the result needs it for admission. This includes a task
that completed immediately. Forward it unchanged to each consumer that
needs it. The caller owns entry, draining and close. Library publication
never starts a loop.

## 2. Callback entry

Use `rules.input(i).executor` for an actual input including the receiver
and `rules.parameter(i)` for a declaration parameter. For ordinary entry
retain the caller executor when required. For receiver entry the actual
receiver is the executor of the once-only callback. The provider passes
that reference to the delegate as its first argument. Keep this separate
from an ordinary delegate that closes over the caller. Both use the
same selected dispatch, omitting an unused input there.

When no launch wrapper is supplied at a fresh input, pass the
job itself. With `launch` emit the selected ordinary call at the point of
argument preparation. Read `Invocation.target` and `Invocation.suppliers`.
The selected plain body returns the transferred job. The fresh body
returns a once-only closure that moves it into launch. Selection used
the original suppliers, including calls and ends. Never demand the
other body for this site. Do not run the job or capture the submitting
executor while preparing a fresh callback.

A fresh job runs once, on another thread, and its body takes the
callable. Print it as a class of its own that holds the callable and has
one method: `Job7(Function<Unit> value) { void Invoke() => value.Invoke(); }`. The
owner of an ordinary callback checks the thread that created it, counts
its calls and ends its callable when the provider removes it. None of
these exists for a job.

Keep the returned owner unchanged. Failure in a later input and submission
rejection retire it once on their respective routes. On acceptance the
receiver owns completion. A worker gets its own executor only through
launch. A callback with no such work can run without one.
The immediate scope body runs on the caller and takes its selected inputs.
Plain jobs pass no executor. If other suppliers widen a job signature,
emit an overload without the hidden parameter using only the arms
that need no executor. Use the same dispatch keys and receiver policy.
An argumentless CLR delegate needs no executor for argument conversion.
Shared selection rejects a demanded job with no worker entry or an
unresolved supplier. Never substitute a null executor.

For a bounded receiver submission, use the selected
`Invocation.scopedWorker` at that call site. Pass its static method as
the last managed adapter input when present. Keep it out of the CLR
provider signature. A single adapter can receive both kinds of job.
On the dedicated worker, move the binding into that method for an
independent executor. The method owns cleanup even on failure. Without
that method, dispatch the job directly and end the binding after it
returns or fails. Rejection before entry ends the original binding.
No worker captures the submitting executor.

## 3. Slots

An ordinary selected package call supplies a slot. Preserve each closed
source identity even when two types share a CLR representation. Aliases
of one type refer to the same process root. Keep the root live across
application return. An initialization failure must leave it available
for retry. End every passed factory once. Check same-thread recursion,
two aliases, unrelated types and a failed creator with competing callers.
Verify thread and executor slots separately, with reverse retirement at
the end of the respective lifetime and no retirement of a process root.

## 4. Failure delivery

Use the reached host and claim identities of [part 11](11-machine.md#4-driver-and-reader).
Offer a native failure once. Preserve its payload on transfer and rethrow.
Report an uncaught task failure on its executor. The selected package
chooses a listener, accepts or rejects the report and controls further
admission. Exercise accepted, unhandled and replacement failures, a
reentrant listener, a pending question and a sibling task admitted after
acceptance. Verify final status and stderr.

## Consuming worker entry

Use one owned binding for the callable and its evaluated captures.
A taking call consumes it even when the worker body fails. A failed
submission follows the transfer acceptance recorded on the call.
Preserve the one claim across wrapper creation and dispatch. At a
bounded join the borrowed locations remain live until all workers
finish on every path. Check two failed workers and a failed scope body.
Observe all joins and the first failed worker in registration order.
Check scoped jobs together with a plain job of the same type. Read an
executor slot directly, through a helper, and in a nested scoped job.
Each worker must see its own initial value. Check that the submitting
executor still sees its original value after every join.

## Bounded native inputs

Use [resource limits](../../../../docs/guide/frontend.md#limits).
Read `rules.input(i).bound` on actual inputs and `rules.parameter(i).bound`
at declaration parameters. A Fresh bound introduces one region for this
invocation. A Receiver bound hands the owned job to the receiver of this
region. The managed callback types in `runtime/sharing/Bounded.cs` hold
the immediate claim. Never store a byref in a heap delegate or extend a
loan to static lifetime. Keep the original backing and coordinates in
the managed environment until join. A bounded adapter requires the exact
method and owner, including the resolved instance receiver.

### Forwarded jobs

Use `Invocation.suppliers` in `Call.inputs` order, excluding the
separate receiver. An empty set excludes arrivals. Null is unresolved
and cannot justify a bounded worker specialization. A required boundary
without a resolved contract fails linkage at its call. Each supplied
`invocation` selects the exact body in that domain. Keep `callExecutor`
and `endExecutor` separate. Do not follow assignments, captures or
returned closures to find worker targets.

Include every supplied target in the dispatch for the checked input
type. Exclude its closure from stack-only specialization, including
when the worker is forwarded by a parameter, a capture or a widening.
The ordinary binding already carries the evaluated environment and
selects the actual target at invocation. Do not synthesize a closure,
replay its captures or add a second dispatch at the forwarding site.
