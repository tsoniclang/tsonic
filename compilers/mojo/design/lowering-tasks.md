# Executor and native service contracts

[Native providers](lowering.md) define the checked runtime bindings.
[Part 5](hld/05-tasks-and-threads.md) owns the frame and scheduling
contract. The [writer](hld/writer.md) gives the conditions for a saved
activation. [Part 3A](hld/03a-projections.md) owns projection storage.
The contracts below cover the common executor and native endpoints.
Only native data structures have runtime slots. They have no connection
to the proof representation.

## 34. Driving one coroutine from the common executor

### 34.1. Select the private driver

The concurrency, command and writer contracts give the installed compiler a checked
executor plan. Request the executor through the installed Mojo
wrapper. This request includes the broker and the failure factory.
Register the plan with the same provider selection as failure
reports before walking bodies. Check the failure factory by its
own requests. The first provider need not be a failure provider.

Use the shared selection of the five private roots. Only emit an
entry driver when the selected body index contains the plan's run
instance. A configured wrapper alone selects nothing. Keep the
callback and port types from that same plan for the adapter. Apply
normal body selection, dependency order, naming, linking, release
and failure rules. A private root gives no public entry, symbol
alias or native requirement of its own. Generated code uses the
selected instance and type names. It never searches for an export
by spelling. The direct compiler interface without a wrapper has
no installed driver to request.

Check a program with no explicit call to the loop. Its selected
driver and dependencies must reach Mojo even when application
code names none of them. Check the public entry list separately.

### 34.2. The one-turn coroutine at the entry

The first binding is an async main that needs one turn. It has
no inputs, no reached suspension, sequence advance or independent
task and returns void. Use the common driver when it is present.
The generated entry registers one main, then calls the selected
run function. Ordinary calls to the source function retain the
ordinary task result. Keep the existing launch for forms whose
wake and close paths still belong to the native loop. Do not run
both schedulers to advance one task.

Use two private, zero-capture function values of the exact
incoming types in §34.1. In each type take the next local number
after the selected program suppliers, before native dispatch.
There is no object to recover from an address. Invocation and
release use the ordinary function table. The incoming answers
supply the loop and the physical failure channel even when the
source supplied no function of this type.

Resume constructs the checked main frame and steps it once with
the owning loop. Its typed result and storage stay local to the
turn. On normal completion reclaim the void result. Propagate a
body failure through resume. No frame exists before invocation
or survives its return, so end has no captured value to release.
Cancellation before the first turn must not execute main.

Call the selected `run()` without a listener argument. The common
loop owns listener delivery and its result. It propagates the complete
unaccepted report on the ordinary failure exit after shutdown.
Forward that report unchanged to the program's final sink. No extra
callback, copy, second offer or refusal slot exists in the adapter.
Propagate startup failure without reporting completion. On normal
return keep the status from the driver.

Check a successful and a failing main through the installed
wrapper. Check that no source call is needed for the callback
types to receive the owning loop. Check a normal caller of the
same callback type. The common loop alone controls admission,
dispatch and retirement.

### 34.4. The common loop and its idle counter

The concurrency, command and writer contracts supply the broker and executor through the
same wrapper. Register the checked executor at selection. Use the
broker's selected `idle` function for `loop.idle`. It has no source
arguments and returns Int64. Apply ordinary loop and failure passing
to that instance. Read no separate native poll counter. Keep the
identity in the output names alongside the executor plan.

Check a program with no executor operations, one reading only idle
time, a successful and a failing immediate main and an ordinary
callback sharing the resume type. The installed command must still
report only one final failure and must select no private driver for
a synchronous main without executor work.

### 34.5. An entry that waits for a common subscription

Use §34.2 for an immediate main. When the selected program reaches
`task.suspend`, bind the waiting entry to the same checked executor.
Use its private resume and end suppliers. Give their shared routine
one extra Boolean indicating close. Admission still precedes the
first step. Ending an unstarted entry does nothing.

There is one entry per executor. In §22.3 storage reserve one
optional `OwnedPointer` of the concrete entry frame at a private
position. Create the owner on first resume. Move the owner out
before calling the body and put it back only on suspension. Moving
the owner preserves the locations of the fields. No reference into
executor storage crosses a call. In particular a nested slot
initialization may grow the executor's storage. Recover the slot
again for the write.

On a normal end or a throw there is no parked owner. Close of a
parked owner first consumes the outstanding subscription, then sets
the frame's closing flag and steps its checked close continuation.
Pass a failed cancellation through the frame's pending failure.
The continuation owns the remaining ends and their replacement
errors. Neither a failed step nor a second end can run the frame
again. The common loop alone decides when to invoke the suppliers.

Check two waits in one entry, a local across both, normal and
throwing completion, and disposal of an unreferenced pending wait.
Keep the ordinary one-turn entry free of this storage.

### 34.6. A subscription and its delivery

Select `task.suspend` through the checked executor plan of shared
the concurrency, command and writer contracts. Use its current, subscribe, cancel, port and
post instances and the published incoming callback types. Never
look up a library function by spelling. Both source overloads
consume register and detach once. Supply an absent live question
for the two-input form, otherwise transfer the question into the
selected optional type. Subscribe owns registration, readiness,
the live question, detach and its failure, and cancellation. A
throw from subscribe returns no task. A timer is ordinary library
code above this operation.

For a single entry coroutine whose void waits come from this
provider, use a move-only pair of numbers for each delivered task.
One is the cancellation ticket returned by subscribe. The other
identifies its result, which needs a name before subscribe can
take the delivery function. Issue increasing nonzero UInt64 names
within this executor. Stop before reuse. Only the checked delivery
function type needs a field for this number. Ordinary suppliers
store zero. Use a private supplier number after the ordinary ones.
Its only capture is the number. It owns no native address.

Keep completed answers by result number in executor storage.
Presence means delivered, including a successful absent error.
A pending entry has one current wait. Store its result number and
the consumer ticket from current. A delivery puts the owned error
or absence into the table before posting that ticket through the
checked port. Never post for a different result. A completed
unobserved task can be awaited later without a second post.
The common subscription is taken before delivery and cancellation
removes it before calling detach, so no callback can repopulate
a retired answer. None of these records schedules a turn.

Consume the task into the entry's pending position on await.
Save the checked continuation before suspension. On delivery take
the answer once and raise its error at the original await site.
On abandonment discard any stored answer and cancel the matching
ticket. Clear the pending position before any reentrant close.
Use the same disposal for a task dropped before await. Select no
native pending frame for a suspension. Do not substitute this
representation for other task producers or other result types.

Exercise an installed program with two timer waits, synchronous
notification, a failure through delivery, close before completion
and a wait with no live claim. Inspect the checked entries and the
user callback using the same type. Check that an empty entry and
a program without subscriptions acquire none of this machinery.

### 34.7. Worker claims

Bind `worker` through the checked executor manifest of shared
LLD 9. A reached `task.spawn` selects this procedure and `current`.
Once a worker has a result cell and owes the owner a post, call
`worker()` on the owner before returning pending. Make no claim
for a start that failed or a poll that already has a result.
Deliver through the same port and post as other completions.
The common executor counts these claims. Keep no target counter.

Supply the field even in a private provider used by an application
without workers. The immediate one-turn test provider raises on
any worker claim. Check that it links an immediate program without
making one. This fixture cannot check a real worker completion.

### 34.8. Mixed producers and weak-only library layouts

Use this form when the checked subscription provider and a task
body other than the entry both occur. A result type alone cannot
select its producer. The same void handle can come from subscribe,
a local function, a method, or an arrow. Nonvoid children can await
those handles and deliver their own values to void callers. Use the
same form across calls, returns, lists and interfaces. A native
pending operation with its own completion contract still needs its
own adapter.

Keep the checked resume, end and delivery callback types. Reserve a
distinct local supplier for each selected coroutine after the entry
supplier. Its only capture is a nonzero result number from §34.6.
An ordinary callback or the entry carries zero here. Never reuse a
number in the executor. Index each coroutine's parked owners by
this number in a separate typed table. Take the owner before
stepping or closing. Look up the table afresh before parking it.
An obsolete end has no owner. The number cannot address a later
occupant. The common executor owns the only ready queue and all
admission, liveness and retirement decisions.

Use the typed homes from part 5. Choose the selected executor by
Signature.implicit, the specified invocation or the requirement and
release facts. A stable independently admitted activation retains its
owner through its last delivery, including the closed path.

A frame owns at most one awaited handle. Move it into the frame
before testing readiness. Save the checked continuation on absence.
A nested child uses its owner’s root registration. The active
leaf wakes that root after publishing the answer. Poll children
and return through pending parents iteratively. A root saves its
stop and wake rights once. The package already holds the main claim.

Store an owned success value in the table for its exact
result type. Use presence in the answer table for completion as in
§34.6. Take the awaited handle, answer and value once. Deliver a
failure at the original await. Release an unread successful value
with its selected end. On close take the waiting handle and remove
its waiter before calling cancel for a subscription or stop for a
coroutine. Pass a failed cancellation to the checked close path.
A failed body is an answer. A failure while closing is an end
failure. A terminal frame cannot be stepped or closed again.

A weak field can require the physical shared cell even if no strong
owner is ever destroyed in the program. Emit the payload end in
the strong owner only under the same selected release demand as the
payload's own end. A constructor signature alone cannot introduce a
call to an absent release routine. Keep the cell layout identical
for all views of that payload.

Exercise node:dgram, both node:readline modules, node:stream and
its consumers and promises modules, and node:perf_hooks with the
installed libraries. Check emission, native compilation and exit
for all seven together.

#### Adapter contract

Select the common driver when any of `task.suspend`, `task.background`
or `task.spawn` is reached. Start it also for a synchronous main.
For this path `valueType` of each checked `Task<T>` is the move-only
`tsonic_types.SubscriptionTask(answer_key: UInt64, ticket: UInt64,
kind: UInt32)`. Zero kind is a subscription. Other kinds identify
typed result stores. Ticket zero means the result is already stored.
`release(deinit self, mut loop: Loop) raises Failure` consumes the
owner. No caller uses `leave` or accesses a native address.

The following generated operations belong to this adapter.
`background_task(mut loop: Loop, var task: SubscriptionTask)
raises Failure -> UInt64` transfers the handle to one checked
`enter(resume, end, False, False)`. The returned ticket is the
cancellation right. The void end callback supplied to the caller
captures only that number and calls checked `stop(ticket)` on the
owner. Stopping, releasing the callback and completing the task
are three different operations. An ordinary Background transfer
discards the number. A background poll takes the answer or installs
its own waiter. Background end takes and releases any remaining
handle. The common executor reports a failing poll or end.

`enter(resume, end, True, False)` owns the entry. Invoke `run()`
once, after admission. All callbacks, including those from
synchronous main, use this executor. Only the owner takes a native
completion. The native side publishes the typed outcome before
`post(port, ticket)`. No second ready queue, borrowed frame or
invocation of user code on the posting thread. Use the worker
claim of §34.7. Closing removes the wait before cancel. Reject a
missing post path at selection. The old inbox alone cannot wake
the common port.

Writer calls in `emit/adapters/mixed.ts`

- `backgroundTask(link, loop, task): ExpressionId` builds the transfer
  call and returns the cancellation ticket expression.
- `nativeTask(link, loop, result, work, place): ExpressionId`
  takes the closed Task type id, an owned Transfer expression and its
  source location. The result
  expression owns one mixed handle.
- `callbackWithKey(link, type, number, key): ExpressionId` in
  `emit/types/dispatch.ts` supplies the checked callback. The
  additional capture field is `answer_key: UInt64`. The entry uses
  the first number after the ordinary suppliers. The next number
  is reserved for the background stop callback. Other generated
  actions follow. No user callback acquires a stop right.

#### Native completion on the common port

`FinishedJob` requires `Movable`, `Deinitable` and
`finish(deinit self, worker: Bool)`. The existing `Job[W]` and the
generated typed job both satisfy it. `Loop.submit(job)` and
`PoolShare.submit(job)` transfer a finished job into the same pool.
`PoolShare.add(work, sender)` submits the existing job. Keep one
allocation per order. Specialize the allocation, take, drop and free
with the same closed job type. The queue owns that block until a
single take or destruction. Never carry a reference through unlock.

A generated job owns its Transfer input, a shared typed outcome cell,
the checked port and its consumer ticket. Publish the result or
failure under the cell lock before posting outside the lock. This
includes failure to start a worker. The consumer takes the outcome
on the owner or retires the claim on close. Posting after retirement
cannot resume it. When the pool is closed the executor has already
retired the waiters. Dropping a job still in that queue therefore
requires no post and must release its input exactly once. Do not
publish through the old native inbox on this path.

### 34.9. Sequence requests, admission and worker ownership

Distinguish the selected background transfer from the callable
`task.background`. The former has no failure edge. The common frame body offers a failed admission, its replacing end
or a later task failure on the owner executor. Keep the offer out of
the caller's catch. Take the failed
handle once. On success let its consumed release discard any unread
typed result. The callable operation still propagates an admission
failure to its caller and returns a stop right only on success.

At worker entry take the transfer once as in §34.10. Return the
original Failure in the outcome of part 5 §13. Preserve the source
place, attached detail and listener state across publication.

Run the two stream cases, HTTP/2, console, both DNS programs and
filesystem promises with the compiled command and its corresponding
runtime. Include worker refusal, failure, late success after
cancellation and close with work still queued.

### 34.10. Owners across worker failure

The pooled job holds one full `Optional[Transfer_N]`. Its consuming
`finish` takes the work into a local before branching. The worker
runs it once or the refusal path discards it once. Keep the port,
cell, ticket and place on the intact receiver through publication.
The empty optional and those fields end with the job. A job dropped
before entry still owns the full optional and releases its work
without publishing. Neither path copies work or shares the job.

[Part 4](hld/04-functions.md#9-loops-over-values) specifies traversal
exits and source ownership. [Part 5](hld/05-tasks-and-threads.md#8-async-sequences)
distinguishes a task wait from a sequence request.

* **Pool, part 5 §13.** Count active workers and outstanding starts
  together under the pool lock. If a refused start cancels the last
  reservation, detach the entire unclaimed suffix while still holding
  that lock. Reset the live queue before unlocking. Finish every
  detached order as refused in queue order after unlocking. The
  first of two simultaneous refusals may leave the other reservation
  responsible for both orders. A later submitter can start a fresh
  worker independently. Close takes the same queue but discards its
  orders after their waiters retire.

  In runtime/async/pool.mojo a claim takes one order, leaving an empty
  slot. When the empty prefix is at least as long as the live suffix,
  move each remaining order once, in order, into the empty prefix.
  Shorten the list to the live count and reset the head. The source
  and destination ranges are disjoint. Only empty slots are discarded
  under the lock. A claim returns its order to the worker for execution
  after unlock. Each moved or discarded slot costs at most constant
  work per preceding claim on average. List length stays below twice
  the pending count when nonempty. Capacity follows peak demand.

  In the runtime loop case keep two orders pending during a long
  sequence of claims and submissions. Check storage, execution order
  and single retirement of the remaining orders on refusal and close.

Exercise two reservations refused in succession, the changed forms,
thread contracts and the installed modules in the same run.

## 37. Native inputs, storage and scalar operations

Use the checked claims from shared LLD 14 §4 and the lifetime rules
in Mojo part 5 §14. The source marker's `binds` selects a reader export
by explicit import identity. Retain its stable id through command
linking. The reader verifies the ABI against its declaration. The
author supplies its contract only. A fresh read callback takes the
provider token through its documented callback trait. For a receiver
grant pass a dedicated transfer instead of an executor delegate.
Derive the closed transfer once per input binding. On an exclusive
guard grant preserve the guard and its pending end. Use the existing
mutex loan when passing a mutex to the factory. No lock operations
are inferred from module paths or source names.

### Thread storage

Shared LLD 16 assigns `thread.slot` one installation per native thread
and closed payload. One thread key owns a registry, independent of
loop changes. Identify a cell by its checked closed type. Enter an
initializing state before invoking the synchronous factory. Reject
recursion, remove a failed attempt, and permit a retry. Retire an
unused factory on the caller. Retain a share of the installed result
and return a separate claim. Do not hold references into a growable
container across a factory call. Publish in completion order.

Close admission before retiring shares in reverse publication order.
A thread started by the runtime closes its registry before returning.
The main entry does this on normal and exceptional exit. A native
caller uses the key destructor on thread exit. Keep the key valid
through all such calls. The checked contract excludes a failing or
executor-dependent end. Never substitute an executor slot for a
native thread. Check a failed factory followed by retry, recursion,
two executors on one thread, reused workers and independent threads.

### Wide integers and storage

Use shared LLD 1, details 01 §§1–3. Map the two integer domains to
Mojo Int128 and UInt128, including DType selection and the native
reader. Publish the four words most significant first. Form a wide
scalar from two exact unsigned halves and cast at the destination
width. For narrower negative values sign-extend from the declared
width. Floating values, characters, booleans and indices use only
their checked low words. Do not truncate through a machine Int.

Keep signed division and remainder on magnitudes. Check overflow
before narrowing. Preserve the complete width through shifts, checked
power, parse, formatting and conversion. Round once. Require matching
size, alignment and domain for a foreign scalar. A typed bridge uses
all sixteen bytes, low byte first.

Check the extrema, high-only words, signed shifts and exact midpoint rounding.

### Ordered atomic calls

Use shared LLD 9 §7 and the checked orders on the operation. Orders
are static arguments. Emit no runtime argument or selection for
them. Use matching native load, store and fetch-add, and a strong
compare-exchange returning its observed value on either outcome.
Exchange also returns the prior word. Evaluate each operand once.
Keep boolean storage at one byte. A pointer update preserves its
bits without gaining access to the pointee. Use the local form only
after the shared exposure proof. Its ordinary updates have the same
return values and wrapping width. Check the default and every legal
order pair, including mismatch and overflow of the smallest payload.

Mojo 1.3 has no public scalar swap. Implement exchange by a relaxed
read followed by strong compare-exchange with the requested success
order and relaxed failure order. Retry with the word returned on
mismatch. Only the successful update takes effect. Use the public
`Int(pointer)` and `Pointer(unsafe_from_address=...)` pair for one
nonnull native address on the supported 64-bit CPUs. Keep the
original pointer type and origin on return. Do no arithmetic on
that word. This operation neither reads a pointee nor validates it.
Use no hidden lock.

### Native reader bindings

For shared LLD 14 §4, derive a provider's calling convention from
its documented types, including the identities of the public
runtime mutex, guard, callback and transfer traits. Use the same
reader for all explicit native imports. Check the declared type
parameters and every input. Reject ambiguous owners and overloads.
Keep the native link id through import aliases and member selection.

Describe receiver escapes separately from written parameter zero.
Report a fresh callback, receiver handoff or exclusive guard on the
matching written parameter. No ordinary retention, callback or write
facts may stand beside a bound. The exclusive guard and mutex
borrows do not escape. The authored declaration remains a separate
contract. Preserve mandatory reader restrictions. Never infer
thread permission or absence of a safety condition from a signature.

Read Invocation.suppliers by formal position. The receiver is a
separate use. A bound job keeps its ordinary callable representation
until the actual transfer adapter. Shared supplies the selected
invocations, retention and distinct call and end executor requirements.
Keep the receiver, argument and environment stable through the
selected interval. Prepare the adapter before handoff.
