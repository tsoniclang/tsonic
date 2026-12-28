# 5. Tasks, sequences and threads

[Forms in C#](../lowering.md) selects the representation. This part defines its obligations.

## 1. Files

Use .NET 11 runtime async, as in [the trial](https://github.com/tsoniclang/tsonic-csharp/blob/ceb9e2594b5fdc7941916e919cee83bf6cc019dd/docs/design/measurements.md#13-tasks).
A thread needing dispatch has one dispatcher. Use an awaitable at a pending
operation, ownership of the outcome and a way to close. The C# compiler and
runtime keep execution state, exception regions and continuations. No
source-to-source coroutine pass over task bodies. Recheck suspension,
thread and cleanup behavior when changing the SDK.

`emit/control/suspend.ts` consumes the verified starts and frames.
`emit/module.ts` constructs routines. `printer/async.ts` places the
selected stable slots and wrapper. `printer/statement.ts` writes a wait
before acquiring any ref for its result.

| Folder | Files |
| --- | --- |
| `src/runtime/async/` | `Loop.cs` owns the dispatch thread, ready work and error hooks, `Events.cs` posts foreign notifications, `Wait.cs` supplies the awaiter, `Closed.cs` carries interruption, `Task.cs` carries ownership, `Outcome.cs` holds a result or failure, `Background.cs` owns detached calls, `Native.cs` observes external tasks, `Imports.cs` converts their answers, `Host.cs` exposes the managed dispatcher scope, `Publication.cs` converts task results on the dispatcher, `Sequence.cs` owns a synchronous cursor, `AsyncSequence.cs` exchanges requests and yields. |
| `src/runtime/sharing/` | Shared.cs holds shared and weak references. Count.cs handles visible lifetime transitions. Mutex.cs implements lock and guard, Entry.cs worker lifetime and Uncaught.cs error reporting. |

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

Use CLR async for a body that may wait. Use part 24, Tasks and sequences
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
For `await f(n)` use part 24 §6 once per program. Pass the checked
body and Await id to `ready(program, bodies).at(body, wait)`. Its call
id and callee are the sole completion proof. A missing answer keeps the
wait. The .NET runner resumes an already completed child inline, including
each nested wait when requiresInlineResume is true. Preserve an outer
scheduling turn whenever the runner can yield there. Keep the original
wait for any intervening CLR action, retained transfer, live close arm
or incompatible callee ABI. For a direct result, the call occupies its
original evaluation position and a failure enters the wait's failure path.
Keep the Job entry for any call used as a task. A CLR implementation
without the direct result entry must use that Job entry everywhere.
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

## 5. The loop of a thread

On the owner thread use the loop's own continuation registration for each
wait that may suspend. A native continuation that can run anywhere only
posts readiness. Record waiting before enabling notifications. Recheck a
racing completion under the same transition. Give each registration a
distinct identity or generation. Discard a stale wake without touching a
new operation. Queue a chain of ready continuations locally to avoid a CLR
stack proportional to a chain of tasks. No prescribed FIFO order between
independent tasks. Never depend on an arbitrary caller's synchronization
context to preserve affinity.

Every application enters through `Loop.MainProgram`, even for synchronous
`main`. For each library entry use part 24, Call dependencies. Take the
union of `startsTask` and `uses(constants, externals)`. Select only linked
C# source operations whose checked thread rule requires the program thread.
Only `Host.Run` establishes that thread for a library.
Source operations with `thread: "any"`, assembly members and static constants
add no demand. Include indirect calls and outward ends through these answers.

`Background` transfers the task. Register it before a ready callback can
remove it. Keep the registration through disposal of its result. Use
part 0, Results, Background and entry for either failure, including after
main. A local task stays with its checked release or transfer.

Implement part 0, Scheduling and lifetime on the owning thread. Invoke
the entry once and await a task result even from synchronous main.
Drain after success or an accepted failure. At the first unaccepted
failure close a waiting entry and remaining work. End handlers and apply
that same mode to any new work. Keep services live through the last end.
For `main(){observe()}` provide the dispatcher even without a source wait.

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
Choose ready work, wait or end admission under the queue lock. Call
application and provider code outside it. An unreferenced registration
cannot keep the pump alive. Finish the part 0 drain, including handler
ends, before sealing admission. Cancel the host end token, close remaining
native registrations and consume internal disposal notifications. Ignore
late posts without retaining them. Native duties stay with
the provider until delivery or cancellation as specified in
[part 6](06-libraries.md#6-facts).

## 6. Closing

Use the `Closed` signal only to reach the checked close in part 3. The release of an owner
is a language event. Garbage collection and an eventual cancellation request
cannot implement it.

Use part 0, The complete way out and Where targets may differ.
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
Use the actual cursor state for progress as in part 24 §3, State.
A request transfers the unopened parameters once.

A move transfers the cursor holding the actual registration. For
`const s=produce(x)`, `s.Close();` ends a held input even before Request.
Read the current frame on close. There is no static cursor progress test.

Prefer a synchronous CLR iterator for `yield x` when `yield return x;`,
request and disposal implement every verified outcome. The [probe](https://github.com/tsoniclang/tsonic-csharp/blob/ceb9e2594b5fdc7941916e919cee83bf6cc019dd/docs/design/measurements.md#14-synchronous-producer-choice)
measured a runtime async wait per item at 11.54 times native cost.
A yield inside a catch, finally or try with catch cannot use that form.
Inspect the regions that would actually be emitted. In a try with only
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

## 10. Threads

The language starts no thread directly. A described native operation can
start a .NET `Thread` with a verified transferable input. Give each such
entry its own dispatcher. Transfer ownership at the declared boundary and
propagate join results only where their type and contract allow. Thread
identity uses the live thread, independent of managed task ids. Never infer
`Sendable` or `Shareable` from reference layout.

* Use the selected program's `hasDuty` for the shared or mutex type,
  including weak visibility and selected hidden deliveries. Include
  platform disposal and outstanding guards via the published owned
  edges. Only those forms require a logical count. A plain value payload
  uses one object for stable identity. A copied weak descriptor just
  copies its managed header reference. An atomic cell needs no count.
* Represent a plain shared payload by a managed reference. A reachable
  weak observer, finish, disposal or other observable last-owner duty
  requires a logical strong count. Select that form for every flow of
  the same ownership group, including exported and hidden deliveries.
  A weak value holds the same managed header. No weak count is needed.
  Upgrade conditionally increments a positive count. Zero is final
  before cleanup begins. Clear the payload after the final end even on
  failure. Never use GC reachability to decide upgrade. Check overflow.
* Use the selected crossing and exposure facts. A thread-local count
  uses ordinary increments. Across threads use a compare-exchange loop
  for acquisition, interlocked release and safe publication. A transfer
  never increments a count. A GC reference grants no thread right.
* Each atomic creation allocates one platform StrongBox of int for
  Boolean and integers through 32 bits, or long for 64 bits. The
  single-field ValueTuple around that reference is the value passed
  through struct-constrained storage such as Shared. No second allocation,
  counter or runtime wrapper. Copies of a handle refer to the same word.
  Store Boolean as zero or one. Use signed or unsigned widening for
  narrow integers and unchecked numeric conversion for equal-width
  unsigned bits. Reverse the conversion on the observed word.
* Select a typed atomic operation from the built-in before printing.
  Use SharedOwners.reached for the closed cell type. Only an unexposed
  load or store may access the field directly. For exposed cells use
  Interlocked.CompareExchange with zero comparand and zero replacement
  for a load and Interlocked.Exchange for a store. Use the same word
  for every access. Never reinterpret a field or split a concurrent update.
* For compareExchange evaluate the receiver, expected and desired once
  in that order, on a mismatch too. Call Interlocked.CompareExchange
  with the word by ref and named arguments comparand then value.
  The operation returns the old word and writes only on equality.
  It is strong and sequentially consistent, including for local cells.
  A failed argument leaves the operation unperformed. No operation
  suspends, retains an argument or raises a language fault.
  Test success, mismatch, equal replacement, operand failure, shared
  identity, Boolean and the top unsigned bit under checked arithmetic.
* An exposed mutex has a managed Lock and a typed payload in its cell.
  An unexposed one checks the owner locally. Check reentry before
  entering and record ownership only after success. A guard holds the
  cell, vacates itself before exit and unlocks exactly once. Clear
  ownership before leaving the lock. Follow part 0 synchronization.

## 11. An entry that waits

Use the single answer from §5 to publish `Host.Run(Func<Task>)` if any
export needs it, check `Loop.Current` before each such entry and refuse
its C export. At entry the current SynchronizationContext must be this
library's live thread-static loop. Even a replacement inside the scope
fails before any effect and names `Host.Run`. Pure siblings need no scope. Invoke once,
pump on that thread, propagate failure and release in finally. Reject
nested pumps and exclude incompatible callbacks under LINK10.

An application returns Environment.ExitCode on success. Use part 0, Results
for uncaught program errors. Worker providers own parent-channel termination.

### Program lifetime notifications

For explicit provider hooks allow one installation per loop. At normal
idle invoke beforeExit, repeating after new admitted work. Include its
handler in the drain above. Skip it on shutdown or direct exit.
Offer uncaught errors to the installed listener. Preserve the part 0
report and status if unhandled, including a failing handler. A late
failure after close has no waiting caller. Invoke exit once synchronously.
Direct exit terminates immediately. Seal admission before shutdown.

## 12. Tests

[Part 8](08-tests.md#10-combinations-and-lifetimes) covers suspensions, early close and delivery.

## 13. Operations selected by checked runtime keys

Use [part 6 §16](06-bindings.md#16-runtime-operations). All tasks use
the current Loop, its Events queue and the existing Flow ownership rules.
An invocation captures the owning executor. No global work queue or
second scheduler. Release captured values in the reverse of acquisition
on every exit including registration failure.

* task.suspend gives register a revocable resume function. The first
  resume posts one delivery on the owner. It never runs the continuation
  inline. A failed registration wins over queued delivery. Invoke detach
  exactly once before delivery or on close. Ignore stale resumes.
  Preserve registration and cleanup failures under the normal rules.
* task.background transfers the same Flow into the existing background
  listener. A returned stop function targets just that live work. Calling
  it closes once. Discarding it does nothing. Completed failures go to
  Loop.Reject. task.uncaught and task.microtask use this listener and the
  existing owner queue respectively.
* task.spawn moves the input and operation into one worker. Deliver the
  answer to one dispatcher recipient. Closing the wait revokes delivery
  without waiting for the worker. End a late output once with its policy.
* loop.slot stores an owned shared value per closed nominal type in
  the current Loop. Guard creation, undo a failed creation, give each
  caller a copy and release all installed values in reverse order on
  executor retirement. Reject recursive initialization of the same key.
  loop.idle reads accumulated dispatcher wait nanoseconds.
* process.slot has one static cell per checked closed payload type in
  the generated program. Aliases use the same field even across sites.
  Distinct types sharing a CLR representation keep distinct fields.
  Serialize creation with a per-cell reentrant monitor. A recursive
  entrant sees creation in progress and fails. On failure undo the
  attempt before leaving the monitor. On success publish the fully
  formed Shared value, copy it for each caller and keep one strong
  process owner across executor shutdown. End the caller's factory
  once even on the fast path. Check contention, retry, recursion,
  aliases, two types and calls from independent executors.
* timer.start registers one delay, including a later turn for zero.
  The reference flag controls loop lifetime. Closing revokes the alarm.
  io.ready retains one verified endpoint for one direction until
  delivery or close. io.reference controls current and later waits on
  that resource. Endpoint retirement invalidates the registration.
* diagnostics.stack reads Environment.StackTrace without interpretation.

Exercise synchronous and late resume, registration and detach failure,
early close, abandoned and repeated stop, successful and failed workers,
late answers, slot isolation and retry, timer reference and revocation,
and endpoint retirement. Open bindings require the shared checked keys.

### Readiness references

Keep the reference flag in the endpoint identity. Set it on the
executor. A waiting registration consults that identity at the point
where the dispatcher decides whether pending background work keeps
the loop alive. A timer has an immutable flag. A normal suspension
always counts. Changing the flag alone never consumes readiness,
unregisters an interest or changes a foreground wait. Use the same
registration admission, retirement and late answer rules in all cases.

### The executor wait (shared part 9 §6)

Each Events owns one ordered set of live timer registrations. Use
absolute monotonic ticks from Stopwatch, rounded up from milliseconds,
with registration order for ties. Zero still queues a later turn.
Remove a cancelled timer immediately. On each turn take all due
tickets before the next sleep. Round the remaining duration up to
milliseconds and bound each sleep by Int32.MaxValue. Recompute from
the same deadline after each wake or interruption. This includes
UInt32.MaxValue as a finite delay. Never allocate a Timer per task.

Without descriptor interests the executor may sleep on its queue
monitor until work or the first deadline. For descriptor waits use the
installed wait provider selected by the shared command. Hold a single
nonblocking close-on-exec wake pair for that executor. Register the
reader in the provider. Publish work under the queue lock before
signalling a sleeping executor. Coalesce pending wakes. Drop the lock
for the wait only after marking the executor asleep. The provider
drains the reader. Reset the mark and recheck the queue under lock. Never
run a user callback under the lock.

Keep a registration for each direction and lease. An immutable ticket
identifies one generation even on reuse of a slot or descriptor. Capture
the whole returned batch against the original snapshot before queuing
reports. Ignore revoked tickets. Retire each interest on the executor
before disposing its lease. A ready, hung up or failed descriptor
allows a retry of the operation. Never read application data here.
Poll may project these persistent registrations into a temporary batch.
At shutdown close admission, detach pending tasks and finish posted
callbacks even on failure. Close the wake pair last. No worker per
endpoint, periodic readiness probes or discovery by package spelling.

Check timer order, zero and maximum delays, early cancellation, worker
posts racing sleep, both directions, reuse, a full wake pipe and a
simultaneous deadline. Check files, pipes, watches, children and sockets,
including preservation of the first byte on retry.

### Realizing the wait ([ownership review](05a-executor-boundary.md))

Request plan.executor for the installed compiler. Only a reachable
io.ready requires the wait roots. Use plan.wait's set type and exact
open, change, sleep, wake and close instance identities. Use ordinary
selected calls with read arguments. Retain the owned set on the
executor from first use through close and consume the returned token
list before ending its storage. Never bind by function name. Report
missing selection before emission. Include the descriptor part of
Events only with io.ready.

A registration owns one lease. The executor groups tickets by fd and
direction. Give each live group a fresh nonzero UInt64 on membership
change. Submit the two directions together. Zero removes a direction.
The installed provider owns the OS interest table and the wake pair.
Only wake may run on another thread. A full pair already signals.
Failure to signal a sleeping executor is fatal. Check readiness with
zero timeout once per ordinary ready batch. Sleep otherwise until the
first deadline. An interrupted sleep returns to the deadline check.
Zero in the answer denotes a drained wake. Ignore retired generations
and duplicate tokens. Remove each reported group before queuing its
tickets. The whole answer precedes any resumption.

On exhaustion or failed change or sleep, retire the set before
releasing any affected lease. Deliver failure to pending tickets and
reopen lazily. Close and lease admission serialize on the endpoint.
Transfer revocation callbacks out of the lock before calling them.
The first of readiness, revocation and cancellation wins. The executor
alone detaches a registration, then releases its lease. A stale report
can neither post twice nor touch a subsequent lease.
