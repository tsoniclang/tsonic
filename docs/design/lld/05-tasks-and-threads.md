# 5. Tasks, sequences and threads

## 1. Files and choice

Use .NET 11 runtime async, as in [the trial](../measurements.md#13-tasks).
A thread has one dispatcher. The target supplies an awaitable at a pending
operation, ownership of the outcome and a way to close. The C# compiler and
runtime keep execution state, exception regions and continuations. No
source-to-source coroutine pass over task bodies. Recheck suspension,
thread and cleanup behavior when changing the SDK.

`emit/control/suspend.ts` consumes suspension operations and selects their
closed edge. `emit/module.ts` constructs each routine. `printer/async.ts`
places its stable slots and emits the entry wrapper. `printer/statement.ts`
emits the wait before acquiring the ref used for the result write.

| Folder | Files |
| --- | --- |
| `src/runtime/async/` | `Loop.cs` owns the dispatch thread and ready work, `Events.cs` posts foreign notifications, `Wait.cs` supplies the awaiter, `Task.cs` carries ownership, `Outcome.cs` holds a result or failure, `Background.cs` owns detached calls, `Native.cs` observes external tasks, `Host.cs` exposes the managed dispatcher scope, `Publication.cs` converts task results on the dispatcher, `Sequence.cs` owns a synchronous cursor, `AsyncSequence.cs` exchanges requests and yields. |
| `src/runtime/sharing/` | `Shared.cs` manages strong and weak counts, `Atomic.cs` implements loads and stores, `Mutex.cs` owns lock and guard, `Entry.cs` starts and ends a worker, `Uncaught.cs` runs the thread's error hook. |

Part 3 owns the `Closed` signal and cleanup paths. The release of an owner
is a language event. Garbage collection and an eventual cancellation request
cannot implement it.

## 2. Starting, waiting and completing

For a closed body with no pending operation, use an ordinary method for
the direct result. Start with bodies without waits. Admit an enclosing
body only when every wait immediately consumes a proven direct call and
the interruption path is empty. Keep unproven cycles, captured environments,
and results requiring release on the ordinary path. The public task entry
still captures completion and failure in a Job. The adjacent call and wait
can instead use the direct result in place, with the same surrounding
failure and cleanup handlers. No task handle crosses that pair.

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
* `Await` takes its operand. For a complete task consume the success or
  failure immediately. Otherwise register the caller as the sole consumer
  of its child. The caller resumes on its initiating thread. On success
  transfer the value into the result slot once. On failure enter that
  operation's error path. Forget the child's registration on either exit.
  Never block the dispatcher on a task that needs the dispatcher.
* An external waiter observes the native operation once. A foreign thread
  may post a completion token and wake the loop. Only the owner thread
  resumes Tsonic, adapts a thread-bound result or invokes a callback.
  A native operation needs a contract that permits its completion and
  disposal this way. A worker thread cannot hand back an arbitrary Tsonic
  object by wrapping it in `Task<T>`.

On the owner thread use the loop's own continuation registration for each
wait that may suspend. A native continuation that can run anywhere only
posts readiness. Record waiting before enabling notifications. Recheck a
racing completion under the same transition. Give each registration a
distinct identity or generation. Discard a stale wake without touching a
new operation. Queue a chain of ready continuations locally to avoid a CLR
stack proportional to a chain of tasks. No prescribed FIFO order between
independent tasks. Never depend on an arbitrary caller's synchronization
context to preserve affinity.

Use `live` and the verified crossings to keep only the required storage.
Use `Fillers.loan` and `Fillers.lent` for temporary and loop loans. Rebuild
from stable roots and saved projections, including the index and the source
loan first. Never re-evaluate the expression. Keep any addressable cell
alive through last cleanup. Store stable pointer-bearing structs or rooted
handles across a wait. Split pointer use into synchronous helpers or local
unsafe blocks ending before `await`. No raw stack byref, fixed statement,
`Span<T>` or unsafe method context across suspension. `Frames` is needed
only for a placement decision that the backend actually makes. The CLR
chooses storage for native async calls.

The generated method receives ordinary inputs. Its wrapper builds the
closed `Execution<T, Policy>`, installs the slots and attaches the managed
completion. A native `Job<T, Policy>` owns a single GCHandle to that
execution. A take empties the source. Detaching converts the root to a
managed reference and frees the handle before handing the execution to
the sole waiter, releaser or dispatcher. `Unit` represents a void outcome.
The first implementation gives all addressable slots one stable native
block and reprojects each use. A pending exception remains on the execution
object. Language error slots hold the same native text as in synchronous code. The block ends after the final cleanup. Use narrower placement
once the shared crossing information and measurement justify it.

Save the closing state at entry to each source handler's protected body.
A new interruption bypasses it. A handler entered inside closing cleanup
still catches that cleanup's local failures. The pending signal can carry
the final error through nested task waits. Close walks the chain before
resuming it inside out. An already ready child contributes any failure
of releasing its result, while a child closed by that walk also contributes
a failure of its unwind. Stale deliveries check the active registration.

## 3. Immediate close

End an ordinary task owner synchronously on its own thread. If complete,
release an unconsumed result once and observe a stored failure without
delivering it to a nonexistent awaiter. An error of the release itself
follows the release edge. For a waiting body use the following protocol.

1. Detach the normal recipient. Mark the outstanding chain closing.
   Reach the innermost pending wait, including an advance of a producer.
   Invalidate queued resumes of that wait. If completion already handed
   over an unread value, the closing path owns and releases it.
2. Resume the wait on its thread with the private `Closed` exception.
   An ordinary catch around the suspension filters it out. Run the
   `closed` edge after the take, with all enclosing finalizers and lists.
   Resume the caller with the same closing intent. Drain just this closing
   chain before continuing the owner. Do not run unrelated work.
3. A cleanup error replaces the pending error in the signal. Continue
   unwinding. Local handlers inside a finalizer still handle ordinary
   local errors. A failure escaping that finalizer remains closing through
   the surrounding handlers. A return or jump from it also retains closing
   until its verified destination, including the loop boundary of shared
   part 9. A new suspension on the closing path is excluded by CLOSE01.
4. At the owner discard the private signal. If a release or finalizer
   failed, give its last outstanding error to the owner at the release site.
   Handle nested owners in list order. No task adopts another thread to
   finish this work.

For an unfinished external operation detach its observer from the body
before requesting cancellation, which is advisory. Leave a small, separate
recipient for disposal. A result posted after detachment cannot refer to
dead task storage. Dispose it once on the task's thread, or elsewhere only
if transferable. An arrival and close compete for this duty under the same
registration. Keep callbacks and native inputs alive until completion or
a confirmed cancellation. If that would require a dead thread, access to
a released loan, or a wait for close, omit the native form. A failure after
detachment cannot be thrown into the former caller. An unhandled failure
of late cleanup goes to the owning thread's uncaught path.
The current Native<T> recipient can deliver after the event queue shuts
down. Require a disposal action safe on the completing thread, independent
of all activation slots, even when cancellation normally succeeds.

## 4. Sequences

`Start` takes ownership of the inputs and parks before the first statement.
A cursor owns the unopened parameters. Close before the first request runs
the start list without entering the body. On first request transfer them
once to the producer. No second enumeration.

For a synchronous sequence select a native C# iterator by default.
[The producer probe](../measurements.md#14-synchronous-producer-choice)
measured a runtime-async suspension per element at 11.54 times the
native cost. `Iterator<T>` retains unopened inputs. On close before the
first request, enter only the implicit `Start` operation in closing mode,
run the verified start list and exit before the first source statement.
On close at a yield, disposal runs its `closed` edge and enclosing cleanup.
A native iterator cannot yield in a catch, a finally or the protected
body of a try with catch. Inspect the emitted protection regions including
target-generated handlers. Use the runtime-async producer for those bodies
and resume it synchronously at each request. A plain try with finally
around a yielding body remains eligible for native iteration.

When every start and yield has an empty close edge, an iterator with
plain inputs and locals can use a static CLR iterator method directly.
Require at least one yield, no captured environment, protected region,
owned storage, nested advance or suspension other than yield. Permit
local references only when their entire scope excludes every yield.
The SDK iterator retains its parameters and live values. No separately
allocated slot block or interruption flag is needed. An unopened
iterator can be disposed without running its body.

A synchronous local loop may take the CLR iterator directly when the
call result moves immediately to its sole loop cursor. Both slots must
be local, uncaptured and unused elsewhere except for plain disposal.
Evaluate the arguments once at the original call. Advance with MoveNext
and read Current only on success. Keep the same release edges and storage
finally. Clear the local before disposal so a later edge cannot close it
twice. Passing a sequence to another consumer or suspending the caller
retains the cursor adapter.

All other producers use one cursor. A typed handle keeps the source live.
A synchronous step transfers the item in place and drops the handle
on failure or exhaustion. The native enumerator reads Current only on
success. An asynchronous step separates request from receipt. Only the producer knows its implementation. The item is
transferred with the cursor on success. End and failure consume the
cursor. A pending async advance temporarily owns the producer. An item
waiting for delivery is released before closing its producer.

At a CLR exit return one single-use enumerable of copied public items.
Transfer the producer to the enumerable and clear the handle target, so
ordinary result cleanup can still free the handle in a nested value.
Exhaustion, early disposal, conversion failure and host exit close once.
A pending asynchronous read uses the producer’s existing listener and
returns to the dispatcher. Cancellation from another thread only posts
to that dispatcher. Close an unopened producer by its normal close edge.

For an async sequence use a native async method. Its first gate waits
for a request. `Yield` hands over the current owned item and waits for the
next request or close. A producer can wait inside an `Advance`. It must
be possible to interrupt that wait immediately. A foreign
`IAsyncEnumerable<T>` has no such contract. See trial section 13 on
disposing while a move is pending.

A synchronous `Advance` has exclusive use of the sequence slot and steps
it in place. Only an asynchronous step takes the cursor across the wait
and restores it before entering the body. Item ownership belongs to this
iteration. On end consume the cursor and run the supplied end block,
including its leave. On failure consume the cursor and throw on the
step's edge. Break, return and a failing loop body close the remaining
producer before leaving the region. On close during a waiting step, close
the producer first, then the waiting owner. The result of an async step
can itself be a task.

## 5. Background and lifetime

`Background` consumes the task and adds no suspension. The thread owns
it through completion, even if already ready. Register it before any
completion callback can decrement the live count. Release its result once
in the completion path. A failed outcome or result release is uncaught on
this thread, outside handlers around the original call statement. Handle
it through the installed hook or the ordinary uncaught report. A background
task may start more work before its count is removed.

The shared operation is decisive. `save()` as a statement starts background
work. A conditional does so only in the chosen call arm. A binding owns
its task. A bare read does nothing. `move(t)` alone releases the task.
No implicit detach for a sequence, a field, an argument or an expression
whose call failed before producing a task.

The application calls the selected entry once. Inspect the declared result
of the signature, including a synchronous `main` returning `Task<void>`.
Own and await that result. After success keep the dispatcher alive through
all background tasks, including newly registered ones. A timer or listener
alone has no such ownership. Wait when there is outstanding work that can
answer. Report a stuck main only on proof that there is no such work,
external registration or possible result. No time limit. An explicit
process exit is immediate.

On entry failure retain it for reporting, close outstanding background
tasks on the thread and account for cleanup errors separately. An unhandled
program error has a line `Error: <text>` on standard error and exit status 1.
A foreign exception may retain its platform name. Worker entry and return
own the same kind of loop. A native exported call that needs to resume
requires an installed, live owner dispatcher on its calling thread. Fail
before entry if absent. Provide `Host.Run(Func<Task>)` in the generated library's public namespace.
It creates a dispatcher for the dynamic call, invokes the delegate once,
pumps on that thread until the task and background work finish, releases
it in a `finally` and propagates a failure to the host. Reuse a live
scope for calls from the program. Reject nested attempts to pump it.
An exported `Task` follows that scope. A synchronous host cannot block the
scope and still expect a continuation. A callback on a thread without
the required execution contract stays excluded under LINK10.

## 6. Threads, shared owners and locks

The language starts no thread directly. A described native operation can
start a .NET `Thread` with a verified transferable input. Give each such
entry its own dispatcher. Transfer ownership at the declared boundary and
propagate join results only where their type and contract allow. Thread
identity uses the live thread, independent of managed task ids. Never infer
`Sendable` or `Shareable` from reference layout.

* `Shared<T>` owns a stable payload and a strong count. A separate weak
  count includes one implicit claim while strong owners exist. Copy adds
  a claim. Move transfers it. `weak` increments weak only. `upgrade`
  acquires a strong count only while positive. Under contention use a
  compare-exchange loop. The transition to zero prevents resurrection,
  releases the payload once, then removes the implicit weak claim even on
  failure. Free the header after the final weak claim. Guard against count
  overflow. No cycle collection guarantee.
* Use `SharedOwners.cross` for a payload and `reached` for atomic and mutex
  types. Plain counters and ordinary fields suffice only with proof of
  confinement. Otherwise use `Interlocked` with safe publication and
  acquire on successful upgrade and last release. A mutex guards the
  same payload address for the life of its owner.
* For `Atomic<T>` use sequentially consistent exchanges and reads of the
  permitted widths, widening a smaller representation internally as
  necessary. No torn values or access through an unrelated plain view.
* Store counts and the unmanaged payload in a native block. Its release
  policy runs at the final strong release. For a crossing mutex store
  a typed GCHandle<Lock> inside the protected cell and dispose it even
  on failure. Confined cells allocate no lock. A guard carries the cell
  address under the verified loan and clears its address on transfer.
* For `Mutex<T>` use the native lock with an owner check. Reject reentry
  by the holding thread as a language error before acquiring recursively.
  LOCK02 has already excluded certain cases. Register the guard only
  after acquisition. Clear ownership before unlocking at the guard's
  release, including on a failing exit. A confined mutex still checks
  reentry. No promise of fairness or deadlock detection.

### Loop transfers during close

A suspended routine records the close state on loop entry. A break or
continue in a finalizer can replace the close. At the destination restore
the state of the target loop before executing the step or the statement
after the loop. A loop entered within cleanup thus remains in cleanup.
An enclosing handler can catch an ordinary failure after a transfer has
replaced the close. The close itself continues to bypass source handlers.

### CLR continuations and provider shutdown

Each Loop is the SynchronizationContext of its program thread. Save the
previous context on entry and restore it in a finally, including after
failed cleanup. CreateCopy returns this dispatcher. Post queues work,
including local posts. Send executes on the owning thread only. A foreign
Send throws NotSupportedException instead of blocking either thread.

OperationStarted and OperationCompleted count explicit host operations.
A timer, listener or other source that can wake an awaiting entry only
posts to the context. Never count the source as a background task.
While the entry awaits a result, wait for a post even when no host
operation is counted. At idle take the number of actions already posted
under the queue lock. Deliver those actions, including queued failures.
A repeating timer cannot extend that batch by reposting. Resume the normal
pump when an action starts owned work. A synchronous post by the beforeExit
hook opens another batch.
Under the event queue lock the dispatcher either takes a ready action,
waits for referenced work, or ends admission. This closes the race between
an empty queue and a last completion. Never hold the lock while calling
application or provider code. An unreferenced registration does not keep
the loop running. The owner cancels its end token at shutdown, closes
remaining operations and drains internal disposal notifications. External
posts after admission ends retain no references. Native duties stay with
the provider until delivery or cancellation as specified in
[part 6](06-libraries.md#5-facts-loans-and-callbacks).

A hosted entry that completes normally returns Environment.ExitCode after
the loop ends, matching an ordinary void Main. An uncaught program failure
exits with status 1. Worker providers own parent-channel termination.

### Program lifetime notifications

One installation per live loop supplies beforeExit, exit, uncaught
exception and unhandled rejection functions. Reject a second installation.
On idle, call beforeExit and drain any admitted work. Repeat only if work
ran. Seal the queue under its lock at final idle. Skip beforeExit after
an uncaught exception or direct exit. Offer an abandoned task failure
first to the rejection handler and then, if declined, to the exception
handler. An unhandled error gives status 1.
Write `Error: ` followed by the message to standard error for both source
faults and exceptions from posted native callbacks. A failing handler gives 7.
Invoke exit once synchronously before cancellation. Queued provider
posts cannot execute after cancellation. Direct exit calls exit once
and terminates immediately, including when called recursively.

A reachable supplier operation requiring the program thread also requires
the dispatcher in a synchronous entry. A native observer can register work
without any task being created in source. Use the shared independence fact
to select the dispatcher and drain the work as for an asynchronous entry.
