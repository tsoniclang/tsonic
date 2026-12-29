# Waits, the executor and host operations in Mojo

Continued from [lowering a checked program](lowering.md).

## 33. Loans across waits

### 33.1. A projection made in this body

A suspended frame may move. An address into its old fields cannot be a
frame field. Keep the owner and the selected position. Rebuild the
reference in the current frame where the program reads or changes the
place, including in cleanup. This is the same place naming operation
as for a short loan. A scalar read already represented by its value
needs no address.

Use the writer interface. At a possible suspension the live
support gives the granting operation. For a direct borrow of a whole
owner, a field or an element, use that borrow's checked place. Follow
the unique initialization through the temporary to the named loan.
A copy of the right gives no permission to choose a different grant.
Only omit a binding when its one producer supplies this exact path.
The owner and each saved selector remain live by the frame answer
at that suspension. Keep those variables in storage even when the
loan itself has no storage.

Keep index evaluation and the checked bound at their original points.
Use the saved index on every path out of the wait. A mutable source
variable is never a substitute for that saved value. Use the same
rule for a temporary argument and a local. A call result requires the
selection made inside that call and is outside this direct case.

Check a field, an element chosen by a call with an observable effect,
a change through a loan and a failing bound before the wait. Inspect
the frame fields as well as the result after a pending turn.

### 33.2. A function returning an element of one input

For a direct call granting a loan across a wait, inspect the support
of the actual return operand in the called instance. When every
reachable return grants one element of the same collection input,
the only runtime choice is the position. Use a form of that function
returning the saved UInt32 index instead of the element address. Each
return uses its own checked selector. Calls with other requirements
retain the ordinary form. Share the form selection, naming and
ordinary-call accounting of the element routines. Never specialize
an external or an indirect function by inspecting a sample caller.

At the crossing call, pair the selected input with its actual argument
by position. Require the grant to supply that same backing. The direct
case here has one whole frame-owned collection and one initialization
of the returned loan. Use its field to store the position. The call
runs once with every original argument. It can still fail. Only a
successful return installs the position. All uses of the loan address
the element in the current backing. Keep the one bound in the producer,
including its original failure path. Neither side needs pointer
arithmetic. A saved position cannot stand for a choice of owners.

Check a selector with a side effect, several return sites, ordinary
and suspending users of the same function, a wait that really yields,
and an out-of-bounds failure. Check the field type and the location
of the bound in addition to the runtime values.

### 33.3. Forwarding an element position

At a return whose grant is another direct call, compose the callee's
selected input with that call's actual argument. Match the latter
to the return's backing in the forwarding body. An input may change
its parameter number at every hop. The number never crosses the
call as a slot identifier. The index is the runtime value.

When the call's temporary goes directly to the returned loan, pass
on the UInt32 produced by the matching position form. Preserve all
argument effects, failure edges and return cleanup. Use this form
only along the selected return path. Other calls made by the
forwarder keep their own results. The ordinary form of the same
function still returns its ordinary reference. Share each needed
form across callers. Follow only established chains ending at
element grants. Reentering a body while tracing the chain supplies
no evidence for a choice of origin.

Check reordered arguments and a changed index at a forwarding hop,
an independent synchronous call, the actual element after a wait
and the failure of the producing bound. No second call or conversion
from an address can supply the position.

### 33.4. Choosing a backing and a path

A result supported by either of two inputs cannot use the first
support as its owner. Apply the writer interface at both ends of the
call. Give each distinct path from an input a small tag in the
position form. A path starts at a parameter and names the fields,
union arms and at most one selected element in order. Two paths
that differ only in the evaluated index share a tag. One path
without an element needs no index. A whole input is the empty path.

A return emits its own tag. For paths without indices use UInt32.
Keep the single path with an index as UInt32 too. Where both a tag
and an index are needed the UInt64 position holds the tag in the
high 32 bits and the index in the low 32 bits. The two values fit
by construction. No address contributes a bit. The position form
of a forwarder can pass the result unchanged when the same ordered
paths map through its actual arguments. Parameter numbers are
translated at each call. A tag does not name a local slot.

In the waiting caller require a single initializing call and match
each path's actual input to a live support with that grant and
holder. Require its backing to be a whole owned slot. Keep all
required backings. At a use, choose the path with the saved tag
before accessing any element or arm. An unchosen array may be
empty. A conditional reference uses the current frame's origin
and is consumed at that use. Never put it in a field. The original
producer still owns evaluation, failure and cleanup.

Check both choices after a real wait, including an empty unchosen
input, two fields of one owner, a forwarding call that swaps the
owners and ordinary calls to the same function. Check the saved
field and the absence of stored addresses as well as the values.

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

### 34.3. A returned owner while the broker ends its guard

Returning the wake capability in `arm` first ends a guard and then
releases the broker owner. The first action cannot fail. A later
one may fail and discard the return value. The shared projection's
failure fact describes one action. It cannot answer for the tail.

At slot planning read the projected `Lose` actions, the actions
that discard a pending result. When one needs an owned value,
give that result a home before deciding which returns can stay
as expressions. The write evaluates it once. A successful exit
transfers it. A failing cleanup releases that same occupant.
Preserve the existing evaluation and transfer order for returns
with no remaining disposal. No second failure analysis or scan of
the possible tails is needed.

Check a nonfailing inner cleanup followed by a failing outer one
on return, including exactly one discard and the successful path.
Exercise the broker's own return in the installed application.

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

A call builds a concrete frame in an `OwnedPointer`, moves the
inputs into its fields and steps immediately. Use this fixed place for an independently admitted root. A nested child can use typed parent storage. No
caller address survives in the admission record. Apply the same
placement decision when deriving origins, declaring the maker and
passing its arguments. Sequence request storage is unchanged.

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

The checked point chooses the wait. A task body may contain both
`Await` and `Advance`. Only `Await` owns the handle in `awaited`.
For `Advance` retain the checked sequence request and test its
answer in the producer head. A ready item or end continues directly
through `arrived`. Do not read an empty task slot at an advance,
on a wake, or during cancellation. A suspended sequence request
cannot be resumed by a task ticket without its own producer adapter.

Distinguish the core `Background` transfer from the callable
`task.background`. The former has no failure edge. The common frame body offers a failed admission, its replacing end
or a later task failure on the owner executor. Keep the offer out of
the caller's catch. Take the failed
handle once. On success let its consumed release discard any unread
typed result. The callable operation still propagates an admission
failure to its caller and returns a stop right only on success.

At worker entry take the transfer once as in §34.10. Return the
original Failure in the outcome of LLD 5 §13. Preserve the source
place, attached detail and listener state across publication.

Run the two stream cases, HTTP/2, console, both DNS programs and
filesystem promises with the compiled command and its corresponding
runtime. Include worker refusal, failure, late success after
cancellation and close with work still queued.

### 34.10. Owners across worker failure and traversal exits

The pooled job holds one full `Optional[Transfer_N]`. Its consuming
`finish` takes the work into a local before branching. The worker
runs it once or the refusal path discards it once. Keep the port,
cell, ticket and place on the intact receiver through publication.
The empty optional and those fields end with the job. A job dropped
before entry still owns the full optional and releases its work
without publishing. Neither path copies work or shares the job.

An element traversal can leave its loop by a handler that consumes
the list, or keep borrowing it through another iteration. If the
source owns a list with manual cleanup, use the existing `Space`
for that source. Fill it at initialization, borrow from it for
iteration and take it only on the selected release path. A later
throw then leaves the empty storage. The checked release actions
still decide the order and which failure escapes. A borrowed list
or a list with automatic destruction needs no such storage.

Exercise both paths with console, filesystem promises, both DNS
programs, HTTP/2 and the four worker programs of §34.9.

### 34.11. The source and the item of an element traversal

The loop keeps a loan even for a list that a call just returned.
To apply §34.10, follow that loan through its unique assignment
with `Fillers.lent`. For a loan of a whole temporary put the
owned temporary in `Space` when its release is planned. Never
transfer the obligation to the loan or end a caller's list.

Mojo's `List` iterator requires a copyable element. Use the
native loop only when the program permits copying the element
and the existing exit and suspension conditions hold. Otherwise
use the checked index and the original element access, including
for an immutable loan. Never add a copy operation to a ticket.

Run console and the HTTP/2 server, including their common executor.
For worker refusal, allow native startup to finish before limiting
thread creation in the example. Require the worker's failure text
in the caller. A failure during native startup proves nothing about
the refusal path.

## 35. Mixed functions and tasks (16)

### 35.1. Function alternatives without captures

A function value with only local suppliers and no captures stores
only its existing dispatch number. A function declaration, an
imported routine taken as a constant and a capture-free arrow all
qualify. A direct call still follows §4. Do not allocate a place,
supply a placeholder address or introduce an origin for the tag.
A value copied or moved into a list or another record has the same
representation. No separate lifetime or generation exists for a
number carried in the value itself.

Compute the need for an environment with the other closure storage
facts. Count every selected creation with captures, even when the
environment stays local. Use the shared outside answers for incoming
function values. If either kind can supply the type, preserve room
for the environment for every alternative of that type. An
interface uses its receiver layout, independently of this rule.
Spread origin requirements from the actual fields, including the
fields of containing types. Use the same answer at declaration,
construction and call. Do not change release duties.

Check a returned function, a choice between local suppliers through
a record, and a function type with both a captured and an empty
alternative. Inspect the generated types and run the chosen calls.

## 36. Checked forms in the host writer

These rows refer to the decisions of core. The left column describes
the writer at `7a0cbdf`. A fact belongs to the closed program, before
the printer sees it. Never infer access rights from the spelling of
an emitted name. No change here adds a native operation.

| Row and present limit | Mojo to write and the condition for it |
|---|---|
| 2. Only scalars select a native union. | Extend `Variant` to copyable alternatives that need no manual end. Select by the closed Mojo type. Preserve nominal wrappers for coincident index types. A value with a selected owner to transfer still needs §30. The native variant has no consuming `take` for such an owner. Do not turn that move into a copy. |
| 6. Constructors are methods but ordinary receiver calls still use a module name. | Define a direct synchronous receiver method in the object's own struct. Bind the first input to `self` with the original access, then pass the other inputs in order. Keep the source name in that scope. Exclude published functions, specializations, callbacks, hooks and receiver types whose native declaration belongs elsewhere. Do not emit a second forwarding function. |
| 7. A loan with an identity beyond a local expression can still lose its origin. | Keep a local reference as `ref`, including a direct receiver. For a projection needed after suspension keep the owner and path of row 24. A saved path is a value and contributes no origin parameter. An unproven returned origin cannot be replaced with a guessed input. |
| 8. A direct change of two elements excludes every method. | Apply §14 to the ordinary synchronous method too. Keep the receiver and pass the collection once with the two checked positions. Exclude receiver aliases and preserve the normal entry for any ordinary call. |
| 9. Interface delivery only gives a typed receiver to a closed set of local reads. | Use the receiver's actual pointer or span and origin for local views. Keep a typed field per delivery and the existing tag for alternatives. A mutable method needs an exclusive source for its entire call. A pointer to a loan cannot implement owning transfer or an incoming native object's destruction. |
| 10. Host recursive groups can still select word storage. | Keep the tag and typed optionals of §30. A recursive field uses `OwnedPointer`. A group containing different owning operations needs to preserve their order on one pending work list. Never inline through a cycle. A device value cannot import a host allocation or destructor. |
| 13. Only payloads with a standalone destructor get the ordinary shared owner. | Keep `ArcPointer[T]` and its native weak handle for payloads with a complete nonthrowing native end. Select strong and weak representations from the payload alone. A planned aggregate follows row 14 even when only a weak handle is used. |
| 14. The typed last-owner cell is restricted to local structs. | Admit acyclic containers with an existing complete release operation. The last claim takes the entire optional payload before invoking that operation, with the current loop if required. The weak observer sees zero even on failure. An edge back into this release group must be scheduled, never a recursive call to release. |
| 15. Some whole slots and field unpacking still use raw storage. | Use `Optional[T]` for a whole saved position that can be vacant. Initialize once, project only while present and take or clear at the checked end. Keep native field moves for a complete decomposition with ordinary destruction. A partially moved aggregate is not a full optional. Its remaining fields still follow the checked plan. |
| 16. The old progress sheet predates mixed tasks. | Use the typed tables of §34.8. The nonzero UInt64 key is the generation. A key is never recycled and allocation stops before wrap. Remove the entry on take. No callback can use the slot for a different generation. The result type chooses its table. Only the common executor orders callbacks. |
| 17. The old progress sheet predates worker publication. | Use one concrete finished job and one cell per result type as in §§34.8–10. Transfer work exactly once. Extract a result under the lock and release the lock before any callback. A late post cannot restore a cancelled claim. |
| 18. The old sheet has no width evidence. | The number operation uses `bitcast` only at equal bit widths. A different width, address or aggregate is not a numeric bit transfer. Keep the pinned shared declaration and Mojo's checked scalar width. |
| 21. The native inventory alone does not establish call rights. | Keep archive resolution on the selected system, export and checked signature in §§21–24. Ordinary value operations must not acquire a raw boundary. Leave a native binding out without its declaration, access and failure facts. |
| 22. The sheet records only selection. | An acknowledged subscript uses `acknowledgedindex` only for its own possible bound failure in ordinary mode. Test mode checks the bound then uses ordinary subscripting. Evaluate the position once in both modes. |
| 23. The indirect pair can move a third item. | Keep §14.1 only for a temporary exclusive pair. Without a fact allowing the last element to move past every other outstanding loan, the general indirect form stays out. A live loan of element two during a call with elements zero and one is enough to forbid that swap. |
| 24. The position result only represents a single input and index. | Implement §33.4 with a route per checked return. Map every input through each forwarder. Save one UInt32 tag or position, or a UInt64 for both. Evaluate only the selected field, arm or subscript after the wait. Keep all selected owners and never rebuild a bound or rerun the producer. |
| 25. The alternative map walk did a checked lookup on every step. | Keep `OrderedMap`. Its cursor traverses the original key slots in order and skips vacant entries. Use the same position for key and value. Replacement keeps its slot. Reinsertion after removal appends. No second map implementation is needed. |

Exercise the selected forms with ordinary calls and failures, both
choices of a saved path with an empty unchosen list, the two modes
of acknowledged access and the full set of 53 installed modules.
Record a missing shared fact rather than accepting a weaker condition.

### 36.1. The owner at a complete transfer

The 19 installed failures all concern a list whose element carries a
read origin. The cell's method has the origin of its receiver. The
standalone work list accepts one closed type. These are different
Mojo types. Select the typed cell for a container only when its whole
end accepts the payload as stored. Where the container has a free
origin and requires a closed step, keep the existing scheduled owner
until the step can accept that origin. Apply this choice to weak and
strong owners together. Never cast the origin to force the call.

Mojo rejects field moves out of a local even when every field moves.
For a checked complete unpack with ordinary destruction and no
interior loans, give the declaring struct one consuming method if a
field needs to move. The method takes `deinit self` and returns the field
or a tuple of the fields in layout order. Mojo permits only one
`out` parameter. Bind all tuple members in one declaration before
giving any one of them to the checked destinations. Reserve the method
name in the same scope as the user's methods and fields. Plain scalar
reads and the separate plan for explicit ends stay as in §36. Only a
complete unpack may call the consuming method.

### 36.2. Containers and saved owners

A list literal needs the declared element type before it enters the
optional cell. Evaluate the literal once in a typed local and move it
into the cell. At a returned loan call, the owner table grows by the
number of distinct paths, independent of the number of slots. Save
the complete mapping or roll back the tentative entries. The tag
continues to select exactly one owner after suspension.

### 36.3. Closed host operations and worker start refusal

Use the checked program's original slot, type arguments, access and
release group at every decision. These rules apply to the host writer.
A device kernel retains its separate by-value ABI.

* **2 and 10.** Admit native copyable text to the same distinct
  `Variant` alternatives as scalar and nominal copies. Match the
  closed representation. A tag and typed optional fields store a
  noncopyable host choice, including a recursive choice. For a
  recursive field on a typed pending list use `OwnedPointer`. For one
  on the mixed release stack use its existing typed `Box`. Take that
  box when moving the payload. On a stacked end queue the free and
  the child in that order, so the child runs first. The read type
  follows the actual field through the same projection. Device words
  carry only the approved device layout.
* **6, 7 and 24.** Discover position producers and their forwarders
  before marking ordinary entries. A call used only by a position
  forwarder does not require an ordinary body. Retain ordinary demand
  from other callers, callbacks, exports, methods used for delivery and
  address-taken functions. Propagate it to their forwarded callees.
  For each return map each nested alternative to a route of the caller.
  Keep every selected element index in producer order, also through
  reordered and differently sized choices. Keep one UInt32 for one
  component and the compact UInt64 for a tag plus an index. For longer
  paths return a fixed array of UInt32 with the tag first and a slot
  for each index. Unused components are zero. Save it in the frame
  once. Evaluate only the selected route on resume. No repeat of the
  call, the bounds check, an index expression or a map lookup. Use
  this form for a synchronous method whose proved root is an input
  too. An unknown backing, recursive producer, unrepresented map
  slot or text range cannot select an element path.
* **8 and 23.** Use only proved distinct element positions. A constant
  stored in a temporary is usable through its unique initialization
  as well as directly. Preserve the original evaluation and the
  shared joint activation requirement. Neither two distinct variable
  names nor two active loans permit moving a third element. Keep the
  indirect rule of §14.1.
* **9 and 16.** A closed local read view needs only the selected typed
  arms. A concrete value cannot enter a mutable interface slot by
  conversion (the generic contract). An existing interface keeps its own
  access. Never turn an incoming or owning receiver into a read.
  Preserve the storage of each consuming capture and its zero-call
  end under part 5 §13. A temporary callable used only in a known
  call can pass its environment directly when no owner or published
  callback retains it.
* **13 and 14.** Use the payload alone to choose the strong and weak
  representations. Keep §32.1 for complete native destruction. For
  an acyclic scheduled payload, move the claim from the receiver into
  a module routine whose cell and release operation have the same
  closed origins. There, decrement the claim count and take the
  payload only on the last claim. Use the existing typed release step
  even if it needs the loop or can fail. No origin conversion. A
  recursive group keeps the single scheduled traversal.
* **15.** Whole slots keep a single state of presence. A take makes
  the slot vacant. A present unit value is distinct from vacancy.
  An explicitly ended item must be taken by its checked release
  before destruction of the slot. For native destruction take a
  present item and end it first. In either case explicitly retire
  the empty optional before replacing its storage or ending the slot.
  Partially constructed storage still needs its field plan.
* **21.** Resolve each selected native operation by its own checked
  declaration. Require the archive and system proof for a C symbol
  and a linked trait per callable device input. Runtime roles never
  supply either proof. Apply the cancelled-work and undelivered-result
  end requirements only to a present thread or pool creation role.
  Store the worker result and the final delivery error separately.
  Keep foreign and device entries separate from the closed host
  optimizations.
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
in Mojo LLD 5 §14. The source marker's `binds` selects a reader export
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

### Packed value classes

Shared LLD 1 §3 admits `packed(n)` on a Plain value class. Each
closed class has one layout. Query `program.packed(type)` with its
closed TypeId. Ordinary classes and structural records retain their
ordinary representation. A marker on a record is invalid in shared.

Use `count()` and `at(physical).logical` for the physical field order.
Select each field by its logical position in the class. Use the
plan's offset, size and capped alignment for storage. Preserve logical
positions in all expressions, initializers and deprecation labels.
Evaluate each receiver, index and value once in source order.

Mojo 1.3 can raise alignment with `@align` but cannot lower it.
Keep each naturally placed field typed. For a field whose required
alignment exceeds the placement guarantee, store its exact extent
in units of the capped alignment. Use native byte order. Transfer
scalar values through initialized bytes. A nested Plain value retains
its field offsets and tail padding. A fixed array retains its element
stride. Transfer only initialized leaves. Never read padding or expose
a reference to an underaligned value. Set the class alignment from
the plan, including any stronger outer alignment. Check that Mojo
can represent every offset, extent and stride at the selected native
or device boundary. Refuse incompatible storage at the requesting use.

For scalar values bitcast between register values of the same width.
For a whole nested value, walk only numeric leaves using the native
field offsets and array strides. Start the destination bytes at zero.
Recover the value in naturally aligned local `MaybeUninit[T]` storage
only after initializing each leaf. Keep an offset into the original
units for field and element projections. Apply `placeas` at byte
alignment for a byte view and at the checked leaf alignment for
a loan. Never reinterpret an intermediate unaligned aggregate.

For a value read or assignment use the complete projection to the
leaf. A loan or pointer must use the original storage and the shared
alignment proof through the full field and index path. A temporary
cannot serve a loan. In particular a first field at zero can be
borrowed when the class alignment is sufficient, even with cap one.
Check offsets 1, 2 and 4 after a byte, a stronger outer alignment,
an aligned loan, a rejected underaligned loan and an array of nested
values with unchanged neighboring bytes.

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

At emission consume the checked provider id and the call input
including its receiver. Forward a bounded job in the same callable
representation through parameters and captures. Only the bounded
call wraps that callable for transfer. Shared verifies each possible
supplier through the join and accounts for thread exposure. The
writer does not reconstruct intermediate forwarding paths.

For a receiver handoff, resolve the actual argument with the shared
supplier table. A named function has no captured storage. A closure
with captures needs an owned block through join, even when a helper
or another closure carried the job. Locate that build in its supplying
body. A slot marked as carrying a job keeps the ordinary callable
type. A different use of the same named function remains independent.
Refuse a handoff with incomplete supplier evidence at its call site.
Construct the supplier table only for a selected receiver handoff.

### Writer inputs and construction

Use the published closed-type and provider queries before changing
the output tree. Copy a field number, count, binding or selected
operation out of its input table before a call that can mutate the
same owner. Keep a body on loan for its scan. Use a local mutable
table while collecting job storage and slot owners, then transfer
the complete table to its owner. Missing runtime names select no
runtime operation. For signed integers of up to 32 bits, extend the
declared sign bit in the unsigned low word before decimal printing.
