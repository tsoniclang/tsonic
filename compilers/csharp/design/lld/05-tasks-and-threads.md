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

`emit/control/suspend.ts` consumes the verified starts and frames.
`emit/module.ts` constructs routines. `printer/runtime/async.ts` places the
selected stable slots and wrapper. `printer/statement.ts` writes a wait
before acquiring any ref for its result.

| Folder | Files |
| --- | --- |
| `runtime/async/` | `Wait.cs` supplies the awaiter, `Closed.cs` the close signal, `Task.cs` the task owner and `Outcome.cs` the result. `Background.cs` hands roots to the selected driver, `Registration.cs` owns the stop right, `Native.cs` observes foreign tasks, `Imports.cs` and `Publication.cs` convert answers. `Sequence.cs` and `AsyncSequence.cs` own cursor state. |
| `runtime/sharing/` | `Bounded.cs` carries managed callback claims for region-scoped inputs. |

## 2. The frame

At Suspend use `frame(start)` on Paused. Use `live(operation)` only to
size storage across contexts. Restore this frame's supports, indices,
progress, occupancy, projected flags and order bits. Retain the
outstanding child, unread value and the actual bound links of part 3,
including each surviving pending result or error. For `try{return make()}
finally{await step()}`, `frame.r=Make();` holds the result only on
success. A ready or resumed success restores that particular transfer.
A failed step or close follows its own route, including any Lose. Never
wait again during close. Use part 3 for stable addresses. A local used only in
one synchronous segment need not occupy a frame slot. The CLR owns
continuation storage. Do not embed a callee's frame in its caller.
No pointer into a moving object, stack byref, fixed block, Span or
unsafe method context crosses a suspension.

| Source operation | Native event | Unique checked transfer |
|---|---|---|
| `await f()` | `var x=await F();` or fault | Value selects completed. Error selects failed. |
| First request or `yield n` | `MoveNext()` requests progress | Request selects completed. |
| `for await(const n of xs)` | `await request.NextAsync()` | An item selects Value and completed. Exhaustion selects Exhausted and ended. An exception selects Error and failed. |
| Owner closes a paused body | `Close(frame)` | Enter Frame.close **before** ending any outstanding work. |

The generated method receives ordinary inputs. Its wrapper builds the
closed `Execution<T, Policy>`, installs the slots and attaches the managed
completion. A Job holds the execution by managed reference. Transfer
it once to the sole waiter, releaser or dispatcher. Unit represents void.
Use CLR locals for values confined to a segment. A live origin that
needs a location across suspension becomes a typed field. Captures use
their actual managed environments. For `join(box, await tick())` keep
box and the evaluated projection through completion and close. In
`if (p) add(n,await move(t))` the same cell serves both paths. Store
the exception and its text on the execution through their last use.
Never retain an interior byref between segments.

## 3. Tasks

Use CLR async for a body that may wait. Use the task and sequence queries
for any direct end requiring a unique maker and frame body. Without that
proof dispatch through the job. A public task owns its outcome.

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

Use FrameDelivery for a parked operation. Consume exactly one registration and apply that start's changes once.
Use the original edge directly if ready. Never run Suspend merely to
read its delivery table. Only Produce with waits can suspend at Advance.
For `await f(n)` use the writer interface once per program. Pass the checked
body and Await id to `ready(program, bodies).at(body, wait)`. Its call
id and callee are the sole completion proof. A missing answer keeps the
wait. The .NET runner resumes an already completed child inline, including
each nested wait when requiresInlineResume is true. Preserve an outer
scheduling turn whenever the runner can yield there. Keep the original
wait for any intervening CLR action, retained transfer, live close arm
or incompatible callee ABI. For a direct result, the call occupies its
original evaluation position and a failure enters the wait's failure path.
A direct pair whose producer writes the very temporary consumed by
Await has no Job local or storage end. Remove that home only after
propagation through callers, preserving all other ends in their original
order. If it was the last home, emit the body without a storage finally.
For `const n = await seed()` the direct call sets n's result slot.
Keep separate transfers between a call and its wait on the Job path.
Keep the Job entry for any call used as a task. A CLR implementation
without the direct result entry must use that Job entry everywhere.
Compute frame locations for task bodies only after completion selection
has propagated through the callers. An immediate task uses its ordinary
synchronous inputs through both the Job entry and the direct entry.
For `async function set(x: mut<int32>): Task<void> { x = 31; }` both
entries accept the caller's actual ref. No frame exists to require a
managed loan. A separately proven retained use still needs its stable
place under part 3 §3. Keep producer frame selection before deciding
whether a CLR iterator can carry its locations. Check updates through a
public ref before consuming the returned task and a suspending control.
For any wait inside a traversal store each live source and its progress
in the frame. Save current positions separately with LivePlace.indices,
their paths and backing for both continuation and disposal. Restore outer
before inner. In `for(const x of xs){try{await f()}finally{use(x)}}`
reproject `xs[at]` for the finalizer even on close. Using next would
read the wrong element. Use the same frame rule for each checked
crossing, including a named local, temporary or reassigned view.
For both `const p=new P(1); use(p,await f())` and the inline construction
keep `state.p=MakeP(1);` and the child. Save the actual incoming path
and parent rights through their last use on success, failure and close.
Part 9 §5 proves support and exclusion. Never grant a crossing here.

## 5. Continuations of a thread

Pass the selected caller executor through waits and cleanup. Call the
selected [frame](../../../shared/design/hld/writers.md#pending-frames)
once per independent root. Launch holds the main claim. Background has
no independent claim. A task or asynchronous sequence delivered to a
library caller has its own root. Keep child awaiters and continuations
on that root. Publish the waiting state before enabling a notification.

For a checked call marked by `selection.index.retainsTask`, attach one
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
pass the final owned failure and `true` to `selection.driver.report` as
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

For a paused activation enter `Frame.close` in its active context.
A private Closed signal may wake the C# continuation for that path.
Never throw it into a user handler or first cancel a chain of children.
The first action itself owns the following work.

| Point | First work on closed |
| --- | --- |
| Start | Use the initial route for held inputs. No body statement or extra disposal. |
| Await | RunEnd on Frame.outstanding. End the held task including any unread result. |
| Advance with waiting Produce | RunEnd on Frame.outstanding. Consume the request with its producer and any unread answer. |
| Yield with an item duty | RunEnd with IfReady on Frame.ready. Test and clear its occupancy before ending the item. |
| Yield without that duty | No item RunEnd. Follow the published route and recover only untransferred physical storage. |

No other Advance can close there. The operand slot id for outstanding
indexes the wait's holding. Its body slot is vacant. The ready id at
Yield survives handoff, with a temporary home for a constant. Claim and
disposal use the **same** occupancy. No extra flag change. Neither home
duplicates a slot in Frame.live.

For `try{await child()}finally{audit()}` an illustrative CLR close cut is
`try { End(ref frame.Outstanding); } catch (Fault e) { error=e; goto failedEnd; }`.
Consume before calling End. A child closes through its own frame. If
ending work or an unread result fails, enter FailedEnd of **that action**
with closing still active. Never enter Await.failed or Advance.failed.
Run the precise suffix, including Audit on either route in the example.
A surrounding source catch cannot intercept this failure. Use the
checked Handler for errors caught locally inside a finalizer. Use
arrival for the end of closing. A new pause while closing is impossible.

An open requester of a producer being closed receives Exhausted even
when Closer receives a failure. An ended producer has no further work.
On early iteration exit a close fault supersedes an escaping body fault
on C#. A later failed end can replace it. Deliver the final optional
error to the closer. No queued second request or awaited disposal.

### Loop transfers during close

Follow arrival on the actual transfer. For `while(true){try{yield 1}
finally{break}} fail()` an exit to `after: Fail();` may resume ordinary
handling. A break within the finalizer's own inner loop can retain the
outer close. A failed end before that jump still has the original close.
Do not infer a close bit by scanning loops or catching every exception.

## 7. Sequences

The cursor owns a managed registration whose source is present until
transfer or close. Projecting a cursor embedded in a value can copy the
descriptor. All such copies see the same registration. Build the public
enumerator before detaching the source. If construction fails the
original cursor still owns close. Otherwise only the public enumerator
closes it. Detach before a possibly failing close.

Before first request use the `Start.closed` route, including on failure.
`it.Dispose()` ends pending inputs exactly once without starting the body.
Use the actual cursor state for progress as in the storage facts.
A request transfers the unopened parameters once.

A move transfers the cursor holding the actual registration. For
`const s=produce(x)`, `s.Close();` ends a held input even before Request.
Read the current frame on close. There is no static cursor progress test.

Prefer a synchronous CLR iterator for `yield x` when `yield return x;`,
request and disposal implement every verified outcome. The [probe](../measurements.md#16-synchronous-producer-choice)
measured a runtime async wait per item at 11.54 times native cost.
A yield inside a catch, finally or try with catch cannot use that form.
Inspect the regions that would actually be emitted, including the catch
that isolates a replacing cleanup from outer filters. In a try with only
finally, disposal must execute exactly the checked closed route, including
any failed end, pending result and bypass of surrounding handlers. If
ordinary disposal cannot implement that route, use the same gated producer
as for async sequences and drive each request synchronously. This changes
how execution is parked. It changes no action or destination.

When every start and yield has no work or flag changes on close and
disposal already implements its destination, an iterator with
plain inputs and locals can use a static CLR iterator method directly.
Require at least one yield, no captured environment, protected region,
owned storage, nested advance or suspension other than yield. Permit
local references only when their entire scope excludes every yield.
The SDK iterator retains its parameters and live values. No separately
allocated slot block or interruption flag is needed. An unopened
iterator can be disposed without running its body.

Emit consumption from the Advance row in [part 4](04-functions.md#9-loops-over-values)
for every producer. A synchronous CLR enumerator implements Request by
MoveNext and reads Current only on success. For synchronous Produce
ask the cursor for its CLR reader at this request. When present inline
its Step in one try. Commit success after Current has delivered the
item. On exhaustion or failure the finally ends the cursor, which
detaches the handle before disposing the enumerator. Use the same
Step for a provider's reader. Other producers keep the request and
reply of their frame. Never retain a reader over a wait or an item
body, or infer a producer from a call site. For async producers one
cursor registration pairs each request with a reply. Transfer a ready
item once. A pending Advance owns the producer in its outstanding home.
Never infer a loop by tracing a call result to a cursor.

For a consuming round in part 4 use a `Func<T,bool>`. A cursor that
already started keeps requesting from its current position, including
one returned by a provider. Test the actual reader. Never restart.
Only a fresh generated synchronous iterator can take the consumer
directly. Use its one native iterator body. With no consumer issue
ordinary yields. With a consumer deliver each owned item once.

For `yield* left(); yield* right();` under relay, drive each child
with that very consumer. True continues. On false keep the iterator
parked at the offer until the consumer ends it. Use MoveNext's true
result for this stop and ignore Current, since the item was already
taken. Park each forwarding iterator at its named Yield without
offering again. Dispose then executes the checked close inside out.
A failure during a request follows that Advance's failed edge. Clear
the handle on failure or exhaustion. Keep ordinary requests for a
producer without a direct consumer, including a gated producer.

At a CLR exit return one single-use enumerable of copied public items.
Transfer the producer to the enumerable and clear the handle target, so
ordinary result cleanup can still free the handle in a nested value.
Exhaustion, early disposal, conversion failure and host exit close once.
A pending asynchronous read uses the producer’s existing listener and
returns to the dispatcher. Cancellation from another thread only posts
to that dispatcher. Close an unopened producer by its normal close edge.

## 8. Async sequences

Begin the request on the owning thread. Read an available answer
directly, without an Advance gate, a listener or a suspension. Only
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
At each waiting Produce ask the actual cursor for that native iterator.
When present, test the move once in the request. Read a completed
ValueTask directly, without storing it in the producer and checking
availability again. Only an unfinished move needs that slot and the
Advance gate. On failure or exhaustion remove the handle. Share the
move and result operations with the published reader. Other producers
use their existing request interface. Never retain the reader in the
consumer across a suspension.
On close between moves set Interrupted before synchronous disposal.
Disposal executes the Yield close through the enclosing finally.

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
producer in Frame.live. That owner is separate from any new outstanding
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
including a replacement during shutdown, write one `Error: <text>` line
to standard error and return 1. Route a detached task failure to the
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

## Requests, outcomes and frame cases

| in the checked program | you write | usual form | when | lower form | reason |
|---|---|---|---|---|---|
| Start | `function* f(){yield n;}` | lazy iterator | no owned pre-start end | cursor holding inputs before first request | closing before first yield must release inputs without entering f |
| Background | detached task | hand off the prepared task | selected executor | carry the task through delivery | the result still has one owner |
| Await | `await later(n)` | `await Later(n)` | same resume/close contract | typed job awaiter | waiting may take the job and deliver a checked failure |
| Yield | `yield n` | `yield return n;` | same ownership and close | suspending cursor | C# forbids yield in try with catch |
| Advance | `for(const x of xs)` | `foreach(var x in xs)` | matching cursor | checked next with separate failure and exhaustion | a failing producer cannot look empty |
| Element | `for(const x of xs)` | `foreach(var x in xs)` | by value | ref to array element | a lent row is not a copied row |
| Scalar | `for(const c of s)` | `foreach(var c in s.EnumerateRunes())` | matching scalar rules | typed decoder | a supplementary character spans two UTF-16 units |
| Produce | `for(const n of gen())` | `foreach(var n in Gen())` | matching close | restore source before item | delivery failure must release the correct owner |

| member | example | checked distinction | C# form or constraint |
|---|---|---|---|
| Task | `async function f(): Task<void> {}` | Inner result and execution errors | Use Task for matching semantics, otherwise the checked job protocol of part 5. |
| Sequence | `function* f(): Sequence<int32> { yield 1 }` | Start before first request | Use IEnumerable for matching close or the part 5 cursor. |
| AsyncSequence | `async function* f(): AsyncSequence<int32> { yield 1 }` | Request and wait | Use IAsyncEnumerable for matching close or the part 5 async cursor. |
| FrameSignal.Value | `await t` | Successful delivery | Transfer exactly one delivered value into the frame. |
| FrameSignal.Error | `await t` | Error delivery | Dispatch the delivered fault before any value use. |
| FrameSignal.Request | `yield x` | Next request | Resume the producer only on a new request. |
| FrameSignal.Exhausted | `for await (const v of s) f(v)` | End delivery | Branch to exhaustion without constructing an item. |
