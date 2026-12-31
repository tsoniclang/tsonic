# 5. Tasks, sequences and threads

[Part 5a](05a-executor-boundary.md) defines the executor argument and callback boundaries.

## 1. Files

The shared language names the built-in computation `Task<T>`. Use that
name for an asynchronous result and for a synchronous return of a task.
A nested `Task<Task<T>>` requires two distinct joins. The C# target
consumes the selected type and introduces no source alias. A user type
keeps its own declaration and identity.

Use .NET 11 runtime async, as in [the trial](../measurements.md#13-tasks).
Use an awaitable at a pending
operation, ownership of the outcome and a way to close. The C# compiler and
runtime keep execution state, exception regions and continuations. No
source-to-source coroutine pass over task bodies. Recheck suspension,
thread and cleanup behavior when changing the SDK.

`emit/suspension/resume` and `emit/suspension/close` consume selected
suspensions. `emit/body.writeBody` constructs the native routine.
`printer/runtime/async` prints the selected CLR form. Do not acquire a
byref for a result until its wait has returned.

| Folder | Files |
| --- | --- |
| `runtime/async/` | `Wait.cs` supplies the awaiter, `Closed.cs` the close signal, `Task.cs` the task owner and `Outcome.cs` the result. `Background.cs` hands roots to the selected driver, `Registration.cs` owns the stop right, `Native.cs` observes foreign tasks, `Imports.cs` and `Publication.cs` convert answers. `Sequence.cs` and `AsyncSequence.cs` own cursor state. |
| `runtime/sharing/` | `Bounded.cs` carries managed callback claims for region-scoped inputs. |

## 2. The frame

`suspension/resume.execution` records `Direct`, `ReadyTask`, `AsyncTask`,
`IteratorBody` or `GatedBody` on the routine. The compiler's `Frame`
is a temporary writer object. It is never a reason
to allocate a runtime frame. Use the first applicable row of this closed
list for each `SelectedBody.form`.

| Form and selected facts | Persistent execution state |
| --- | --- |
| `Ordinary` or `ConstructorBody` | None for control. A synchronous function returning a job transfers that job. A capture or escaping location can separately need managed backing. |
| `Task` with no reached wait or with every reached wait proved immediate | No suspended activation. Return a ready owned outcome, preserving a failure before the first wait. |
| Other `Task` | A native async continuation and its one close owner. A local async function needs an execution owner only when a child or request needs a gate. An explicit activation already supplies the owner. |
| `SequenceBody` or `AsyncSequence` | Always retain the lazy request position, including unopened ownership. Select the CLR iterator or gated producer by §§7–8. A producer with no pending asynchronous wait can still owe an unopened close or an offer. |

Only the following items need storage across a real pause. Use the
active `Suspension.cases` entry with its supplied `Resumption.context`.
The CLR state machine can already supply control position, exception
regions and value fields. Never duplicate these in a parallel program
counter or a second frame.

* Keep `live` values, their actual `support`, owners, evaluated selectors,
  active alternatives and live parts. Keep one outstanding child or
  request and the specified held offer when present. Do not keep a
  second owner in the source binding.
* Preserve projected guards, a waiting finalizer's selected waiting
  context and typed payload, and the active closing context.
  Preserve the execution owner and selected executor if needed.
* Retain each crossing address as stable managed backing plus evaluated
  path, never a stack byref, span, pinned pointer or unsafe context.
  A segment-local ref expires before the await or yield. Reacquire only
  on the supplied reborrow permission. A separately surviving owner
  resides in a cell or environment from creation.

Use native continuation fields for ordinary crossing locals. Introduce
explicit managed fields only for a home whose location another consumer
must retain or whose duty a separate close path must access. There is no
state for a binding used only in one synchronous segment. Use a separate
activation for a recursive call, never inline an unbounded frame chain.

## 3. Tasks

Use the selected task owner and its result policy. A public task owns
its outcome. Even a known immediate invocation preserves failure as an
outcome when called as a task.

* Evaluate the target and inputs before entry. An async body starts at the
  call and runs on the calling thread up to an incomplete wait or completion.
  Even an error before the first wait is a failed outcome. A synchronous
  function returning a task can itself throw before producing one.
* A language task has a single transferable owner. Keep its thread,
  continuation at the current wait or owned child, and eventual outcome
  together. Distinguish running, waiting, complete, closing and consumed.
  No continuation runs twice. A move changes the owner without restarting
  the operation. An unawaited failure stays with the value until consumed
  or released. Do not report it as a detached failure merely because the
  task finished early.
* Use a native `Task<T>` or a once-consumed `ValueTask<T>` for the method's
  managed completion. Use the latter only where there is a single observer,
  including the close path. The owner arbitrates observation. Do not use
  `Task.Run`, `Unwrap` or implicit parallel execution. A result that is a
  task, or has a method named `then`, passes unchanged.

## 4. Await

* `Await` takes its operand. For a complete task consume the success or
  failure immediately. Otherwise register the caller as the sole consumer
  of its child. The caller resumes on its initiating thread. On success
  transfer the value into the result slot once. On failure enter that
  operation's error path. Forget the child's registration on either exit.
  Never block the dispatcher on a task that needs the dispatcher.

Consume exactly one registration per pause. Apply the selected changes once.
Read the waiting child's `Suspension`. Follow `ready` for immediate
delivery and `pending` for the actual pause. Match the supplied case by
context and consume one of its `deliveries` at `resume`. A value uses the
completion route and an error the failed route. Requests resume the
producer. Exhaustion takes `exhausted` without an item. Use the actual
`closed` departure if close wins. A resumption continues after the
completed child, never at the beginning of its containing expression.

For a task wait with shared `Suspension.immediate`, consume the job at
the await point and read its completed result directly. A nested
`requiresInlineResume` proof also resumes there. Keep the original
call, argument order, ownership transfer, failure site and resume work.
The task keeps an early fault until observation. Never block on a pending
job. For example, the CLR read corresponding to a proved await in
`Second` is `First(n).GetAwaiter().GetResult()`. The language job
also checks the owner and consumes its one observation right.

Keep the native awaiter for an unproved wait. No local cleanup in the
caller does not imply that an outstanding child can be abandoned. Its
wake and close rights stay with that chain. An already completed child
needs no gate or registration. A pending child keeps the selected
`cancellable` close opportunity.
A job owns one observation of the CLR task. If the body completes
without parking, keep the completed task, owner thread and release policy
directly. Both early faults and successes follow this rule. The first
pending wait creates the caller's execution, shared by all its subsequent
waits. Keep explicit activations where fields or native registrations
require them. A root may need a flow to drive publication or background
delivery. A direct await or discard of a completed result requires none.
Only shared proves readiness across bodies.

For `f(xs[next()], await step())` a copied value is the value before the
wait. A permitted loan retains the evaluated index and original backing.
A failed step or close uses the parent's selected prefix cleanup. The
callee receives those inputs only on successful delivery and handoff.

## 5. Continuations of a thread

Pass the selected caller executor through waits and cleanup. Call the
selected [frame](../../../shared/design/hld/writers.md#pending-frames)
once per independent root. Launch holds the main claim. Background has
no independent claim. A task or asynchronous sequence delivered to a
library caller has its own root. Keep child awaiters and continuations
on that root. Publish the waiting state before enabling a notification.

For a checked call marked by `Invocation.retainsTask`, attach one
non-independent root to a pending, unregistered execution after the call
succeeds. Its poll leaves the completed value or failure with the job.
Retiring the root clears registration. Moving a job preserves registration.
Detach retires the wake before await, publication, background transfer or
close. If admission fails, close the work and return the failure as the
job's outcome for its owner. A failure during release replaces the admission
failure for both a retained job and a background handoff.

Hand both a background statement and `task.background` to the same
non-independent frame, even on inline completion. The operation returns
the frame's stop right. Dropping the right leaves the work running.
On refused admission the operation fails to its caller. For the statement,
pass the final owned failure and `true` to `selection.facts.driver.report` as
an ordinary call after cleanup. Common reports it as unhandled.

A leaf publishes its result before signalling the root. Only the Send
wake right may cross threads. On the owner, poll the ready chain
iteratively. Return true at completion, false on a local wait and null
on a foreign producer. Recompute this on each poll. Invalidate the
leaf before close, discard late results and let the package retire
the root before its single end. Stop during poll takes effect on return.

A CLR notification from another thread can only indicate readiness.
Delivery resumes on the owning executor. A chain of ready results must
use bounded stack. Never depend on a caller's SynchronizationContext to
establish affinity. Retain managed references to the actual executor,
live task, waits and cleanup until their checked last use.

The selected driver package polls, waits, runs timers and listeners,
accounts for idle work and owns shutdown. It drains admitted work on
success and closes it on failure. A pending observer and its stop belong
to one frame. Do not generate another pump or infer a driver from the
presence of a Task. Exercise a synchronous post at idle, a last-turn
failure and work started by a listener. Require the package to see each
event once and the language frame to finish exactly once.

The generated call supplies the selected executor, poll and end delegates
and the independent flag. Read stop and wake from the checked result
fields. Only the owner can take stop. A foreign notification can invoke
the Send wake binding while live. Retirement prevents new calls and
ends the binding after the last active call.

On poll follow the outstanding child to its pending awaiter. Arm the
leaf and recheck it before parking. Resume ready awaiters on the owner
and walk back through completed children without recursion. A yielded
item completes the current request. Retain the cursor root between
requests and wake it for the next advance or cancellation. Use the
caller's executor throughout. The managed runtime has no ready queue,
idle test, liveness questions or ambient driver of its own.

## 6. Closing

Use the `Closed` signal only to reach the checked close in part 3. The release of an owner
is a language event. Garbage collection and an eventual cancellation request
cannot implement it.

Use the exit plan and allowed target differences.
Serialize arrival, resumption, claim and close on the owning dispatcher.
A posted answer can remain unread. Close can still win until resumption
takes it. Invalidate that registration before dispatching close. A
resumption that has already taken the answer has left this pause.
Neither event can run twice. Under part 9, closing a completed stored
task consumes its execution error or ends its unread success once.
Use `Discard(false)` for this case. Report a failing end to the closer.
Use `Discard(true)` after interrupting a pending frame and report its
close failure. A background completion uses the thread listener.

`closeUnopened` uses `SelectedBody.initial` and its matching case
without running a single statement of the lazy body. `closePaused` uses
the current suspension and the same selected waiting and closing context
as the outstanding request. Stop delivery before touching the child.

| Held state | Action on close |
| --- | --- |
| Unopened inputs | End only the supplied initial duties. No call to MoveNext. |
| Outstanding task | Consume the detached registration, including any unread result. |
| Outstanding traversal request | End that request with the cursor it holds. There is no second cursor in the loop variable. |
| Offer still held | Follow `EndOffer` once. After acceptance the recipient owns the item. |
| No outstanding work or offer | Follow the closed route directly. Keep all remaining projected work. |

Use the closed departure's own residual failure route for a failed end.
Never deliver such a failure as a failed ordinary request. A private
`Closed` signal can resume a CLR continuation to run the indicated
cleanup. A user catch cannot intercept that signal. A local fault caught
inside a finalizer still uses its own handler. Do not suspend again
during close.

An open requester of a producer being closed receives Exhausted even
when Closer receives a failure. An ended producer has no further work.
On early iteration exit a close fault supersedes an escaping body fault
on C#. A later failed end can replace it. Deliver the final optional
error to the closer. No queued second request or awaited disposal.

### Loop transfers during close

Follow arrival on the actual transfer. A return, break or continue
cannot leave a source finalizer, including during close. A yield in a
finalizer is refused unless it belongs to another function. An error or
throwing call in a finalizer replaces a pending return, break, continue
or an earlier close failure. A break or continue in the finalizer's own
inner loop remains local to that loop and retains the outer close. A
failed end before that local jump still has the original close. An
await in a finalizer keeps its ordinary CLR suspension under CLOSE01.
Do not infer a close bit by scanning loops or catching every exception.

## 7. Sequences

The cursor owns a managed registration whose source is present until
transfer or close. Projecting a cursor embedded in a value can copy the
descriptor. All such copies see the same registration. Build the public
enumerator before detaching the source. If construction fails the
original cursor still owns close. Otherwise only the public enumerator
closes it. Detach before a possibly failing close.

Choose one of the following forms. Prefer the first whenever it meets
all conditions. At the public boundary transfer the single close right
to the enumerator. Preserve the same identity when a cursor moves.

1. Use a native `IEnumerator<T>` iterator for synchronous request and
   delivery when every offer is a legal C# yield site, all required
   close work can run synchronously by disposal and no retained CLR
   byref crosses a yield. A yield can occur inside try with only finally.
   A finalizer cannot yield, and C# also refuses a yield in a catch or a
   try with catch. Include the actual generated protection required by
   cleanup. A single-reader internal consumer can use the enumerator
   directly. Use a separate
   unopened guard only if the initial close needs work and that guard
   can transfer its obligations exactly at first request. A held item
   with its own end needs a gate unless acceptance is simultaneous.
2. Otherwise use the gated producer. The first gate holds the initial
   inputs until request or close. Each offer transfers an item only
   at acceptance. A synchronous request drives it synchronously. No
   additional thread, pump, prefetch or eager body execution. Preserve
   the pending error, cancellation and owned offer through each gate.

C# takes a body for an iterator only when it contains a `yield`. A
generator that yields nothing ends with `yield break;`, so its body still
starts at the first request.

`yield*` drives its selected child until exhaustion before continuing.
Early exit closes the active child exactly once. Reuse the ordinary
[release rules](03a-departures.md) for the remaining owners. Do not
flatten nested tasks. Keep ordinary disposal synchronous even if a
failed end replaces an earlier failure.

## 8. Async sequences

Begin the request on the owning thread. Read an available answer
directly, without an request gate, a listener or a suspension. Only
a pending request installs the gate and transfers its cursor to that
gate. A fault or exhaustion consumes the handle on either path.
For `async function* f(){ yield 1; }` use the ordinary CLR iterator
of §7 when no operation can wait. The consumer still uses the async
request interface.

Prefer a generated `async IAsyncEnumerator<T>` for
`async function* f(){ await tick(); yield 1; }`. Require legal yield
sites as in §7, no work on unopened close, plain items without an end
duty and no stable backing that would need release before entry.
Keep the actual wait registrations of §4 on its Flow. One
`MoveNextAsync` owns one ValueTask. Its result is taken once, by the
reader or by close. A posted but unread plain item has no end work.
At each waiting producer request ask the actual cursor for that native iterator.
When present, test the move once in the request. Read a completed
ValueTask directly, without storing it in the producer and checking
availability again. Only an unfinished move needs that slot and the
request gate. On failure or exhaustion remove the handle. Share the
move and result operations with the published reader. Other producers
use their existing request interface. Never retain the reader in the
consumer across a suspension.
On close between moves set Interrupted before synchronous disposal.
Disposal executes the offer close through the enclosing native finally.

During a pending move enter the outstanding wait's close instead.
Resume its continuation with Closed and finish the move before
disposal. Consume the move's close error on that same thread.
No disposal may itself wait. CLR DisposeAsync during a pending
move throws NotSupportedException (trial §13). A foreign
IAsyncEnumerator cannot supply this interruptible wait.

For an owned offer, an active start duty or a protected yield outside
the legal CLR sites, keep the gated async method of §7. Its first gate
waits for a request. Yield hands over the owned item and waits for the
next request or close. The first closed action owns any unread item.

After successful delivery a later body wait may save the restored
producer in Resumption.live. That owner is separate from any new outstanding
work. For `for await(const x of xs){await use(x)}`, closing at Use
first ends that wait, then follows the route for x and xs. Closing at
the request instead finds xs vacant and ends the request alone before
the suffix. A produced Task remains a value.

## 9. Results from outside

* An external waiter observes the native operation once. A foreign thread
  may post a completion token and wake the loop. Only the owner thread
  resumes Tsonic, adapts a thread-bound result or invokes a callback.
  A native operation needs a contract that permits its completion and
  disposal this way. A worker thread cannot hand back an arbitrary Tsonic
  object by wrapping it in `Task<T>`.

For `await tick()` a CLR task may finish on this same loop. Register
the completion notification with TaskScheduler.Default and
ExecuteSynchronously. This allows the completing thread to post the
token without a trip through the pool. Never resume language code
inside the notification. Read a void completion as Unit through the
same observer, without an intermediate task. Read a typed completion
through its Task<T> awaiter. Both forms keep fault and cancellation
delivery on the owner. No registration depends on a captured context.

For an unfinished external operation detach its observer from the body
before requesting cancellation, which is advisory. Leave a small, separate
recipient for disposal. A result posted after detachment cannot refer to
dead task storage. Dispose it once on the task's thread, or elsewhere only
if transferable. An arrival and close compete for this duty under the same
registration. Keep callbacks and native inputs alive until completion or
a confirmed cancellation. If that would require a dead thread, access to
a released loan, or a wait for close, omit the native form. A late failure has no waiting caller. Do not recreate one or change a
completed close. Observe it without a second program delivery.
After the event queue shuts down, a provider must still own a safe
way to dispose of a late result. Disposal on the completing thread
requires a transferable result. Otherwise preserve owner-thread delivery
or refuse that provider at the external use with CSHARP_LINK.
A failed late release goes to the package through an ordinary delivery
that may cross threads. Require that delivery before admitting such a
provider. A scoped worker always joins and has no detached result.

## 10. Threads

A selected ordinary call implements submission and join. Follow the
checked callback effect and the transfer of the prepared environment.
Use the [worker convention](05a-executor-boundary.md#consuming-worker-entry)
for a forwarded job. Keep the callback, its borrowed locations and the
receiver alive through the checked last use. Transfer only the allowed
result. Discarding a pending result and joining it are distinct paths.
End thread slots at thread exit. Only the selected launch closes the
executor that it created. The package owns worker lifetimes, pooling,
detachment, waiting and synchronization.

## 11. Entry

Use [part 11](11-machine.md#4-driver-and-reader). Call the synchronous
start exactly once when selected. With no start, an application enters
its synchronous main directly. A library accepts the caller executor
where required. A managed wrapper must preserve the same closed type,
ownership and entry effects. Never install a second executor.
Return Environment.ExitCode on success. If a Fault escapes main or start,
including a replacement during shutdown, write `Error: <message>` to
standard error. If the fault has a source origin, write a second line
`    at <file>:<line>:<column>` with four leading spaces and one-based
coordinates. Return 1. Use the constant site selected for the throw.
A rethrow retains the original site. A provider exception without a
source origin has only the first line. No CLR trace or runtime stack
collection is involved. Route a detached task failure to the
selected package on its executor. Preserve its original site and
never repeat a rejected claim.
Neither entry creates a second event loop.

## 12. Tests

[Part 8](08-tests.md#10-combinations-and-lifetimes) covers suspensions, early close and delivery.

## 13. Suspension and background transfer

Both `task.suspend` signatures call the one selected `driver.install` body.
Forward the executor when demanded, register, detach, question or null,
and delivery. The package owns the subscription. The waiting frame
retains the continuation, result and returned stop action. The first resume reserves one
delivery. It cannot run the continuation inside registration. Registration
failure invalidates any staged result. Release the callbacks without
requesting detach or invoking a question in that case.

On success revoke before detach. Detach exactly once before delivery
or on close. A duplicate, recursive or late signal cannot reach the old
continuation. Give the driver the optional question to invoke on the
owner. Preserve failure through the checked release routes. A close
during delivery may invalidate another subscription. Recheck the
registration before resuming. Never wait for cancellation in cleanup.

Background moves the prepared task into the selected executor's care.
Observe completion, including result cleanup, once. Hand an unobserved
failure to the selected package through its frame. Foreign work still owns
late disposal under §9. Exercise early resume, failed registration,
reentrant close, competing signals, abandonment, listener failure and
a final failure in cleanup, both with and without a waiting caller.

## Delivery checks

Cover unopened close, close at a suspended request, an unread owned
offer, a completed child, a fault intercepted inside a finalizer,
a displaced return and inline continuation of an already ready child. Assert
the caller's thread, ordered trace, final failure, exactly one transfer
and absence of duplicate disposal. Use the same checks for native and
gated producers, including yield in a protected region.
