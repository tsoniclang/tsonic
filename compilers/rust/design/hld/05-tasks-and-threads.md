# 5. Tasks, sequences and threads

Visit the same [typed body](../../../shared/design/hld/bodies.md#6-waiting-generators-and-close) for ordinary, generated, waiting and producer code. For each wait, yield and request use the supplied entry, timing, live values, supports, active transfers, resume and close facts. Keep native async and iterator constructs where they implement that contract. Where they cannot, split Rust control only at those sites. Emit no split for an abandoned return, break or continue that would leave a finalizer because lexical rules refuse the jump itself. Keep every split required by an error or an end. No verification instruction, block number or search for the next step reaches the writer.

Pin Rust futures before polling. Resume each wait with a typed outcome including close. Drop cannot run a fallible finalizer. Use the allowed target differences, for disposal and entry.

## 1. Files

Use emit/routine for needsFrame and the Rust calling convention. emit/expressions/expression handles Start and Wait. emit/statements/statement handles Offer, CloseBody and Traversal. emit/statements/iteration handles requests. emit/suspension owns resume and close. emit/cleanup owns duties on all exits. printer/frame prints the selected pin and delivery syntax. Runtime implements the task and sequence protocols.

## 2. The frame

[Runtime activation](writer.md#5-runtime-activation) is the complete classification. Frame in the compiler is always present while writing output and never implies an allocated frame. Keep only the bindings, saved selectors, support, child, offer and pending work named by the selected case. Do not infer live values by a reachability walk. Preserve the enclosing loop phase, active handler, closing context, waiting payload and its continuation across suspension.

A native pinned future can hold local references across its own suspension. Pin before first poll. Borrow the same executor throughout. Use finite indirect storage for a recursive future or a required independent owner. Do not allocate a shared root for an immediate child held in a parent that already owns its future.

## 3. Tasks

Start an admitted task immediately. Poll eagerly until it completes or suspends. Keep startup failure at invocation and later execution failure in the task. Use SelectedBody.canSuspend for a ready execution. Use Suspension.immediate, its exact call and requiresInlineResume only at the indicated wait. Continue immediately on a ready poll. Preserve cancellation at a pending child.

Use Invocation.retainsTask for an independent pending obligation. The selected background handoff transfers the existing task. Use the published taskLoss for a certain ordinary loss. Do not infer retention from the result type, a consumer or later operations.

      const a = signalAfterTimer(event);
      await waitFor(event);
      await move(a);

      let a = signalAfterTimer(event);
      match wait(waitFor(event)).await {
          Delivered(()) => wait(a).await,
          Failed(e) => Failed(a.close().err().unwrap_or(e)),
          Closed(c) => close_with_owner(a,c),
      }

Closed carries the outcome of ending the outstanding wait first. `close_with_owner` then closes a once under section 6. The second wait owns a. For separate tasks use safe Wake tokens. Save the actual waker and coalesce queued ids under the inbox lock without losing wakes during poll. Only the owner loop resolves ids. A retired token cannot retain a frame.

Background transfers the sole handle to this loop. End the result once. Deliver task or result-end failure via the thread listener and uncaught path of the results, outside the caller's catch.

## 4. Await

For a call paired with an immediate await by the shared selection, bind the delivery at the call.
Its scope ends with the pair. An enclosing loop cannot carry an earlier delivery into another poll.
The future owns the selected executor. Lend that owner at each use. Keeping a reference into the
same future across a wait would add a second field even for a zero-sized executor.

Use `match wait(task).await` with the exact delivery or close route. Immediate readiness enters the same edge without a synthetic Suspend. Record a paused frame only on Pending. A delivered result stays in the wait until the owning thread actually takes it. The received value owns its union payload. A read of that value borrows the payload after delivery. One event wins even when close and a wake are both queued.

| Site | Delivery |
| --- | --- |
| Initial producer gate and Offer | RequestDelivery enters completed. |
| Wait | ValueDelivery enters completed and ErrorDelivery enters failed. |
| Suspended Traversal | Deliver value, failure or ExhaustedDelivery at its own point. |
| Close | Use closed in the selected waiting context. No normal delivery runs. |

Transfer owned arguments into the frame. Keep references tied to all required backing. Reborrow a saved projection when a native reference cannot span the wait.

## 5. The calling executor

The selected executor is an explicit argument. Use [part 10](10-machine.md#2-selection-and-evidence) for each call and end. Supply the same owner during the initial poll, a later poll and close. A receiver callback borrows the receiver for the invocation. A worker never inherits that borrow. Keep the demand for an executor separate from startup failure, task creation and thread affinity.

A task publishes its outcome once. Remove its wake registration before ending its frame. A queued wake carries an owner-local ticket and generation. Validate both before polling. A late signal cannot find a reused frame. Never call into program code under a queue lock or active mutable borrow of a registration. Closing the current task serializes with an active poll.

The installed driver owns ready order, waiting, microtasks, deadlines, listeners and shutdown. Rust maps task delivery to the selected calls. Native readiness and time functions obey their declared arguments. A purely synchronous call with no selected executor uses its ordinary signature.

## 6. Closing

The emitted future adapter is in the program crate. Expose
`task::closing(&Context) -> bool` and `task::close_frame` from
`runtime/async/task.rs` for that adapter. The first tests the identity
of the closing waker. The second takes the pinned frame and its value
release function, polls exactly once with the private closing context,
and finishes the delivery. Return a failure from the frame or from
ending a delivered value. Pending on this poll violates the frame
contract. Keep the waker and `close_context` private to the runtime.
Check normal wake, nested close and failure of delivery release.

A task holds the function that ends its result if nobody claims it. A result
with a task inside needs the executor for that, and the task can end long
after the frame that started it. The function therefore holds a clone of the
executor. It is stored as `Box<dyn Fn(T) -> Result<(), Failure>>`: the other
functions hold nothing, so their box allocates nothing. A result that stays
inside of the waiting frame borrows the executor of that frame:

    tsonic_runtime::task::started(make(ts0_executor.clone()), {
        let ts0_executor = ts0_executor.clone();
        move |value| tsonic_runtime::TryReleaseWith::try_release_with(value, &ts0_executor)
    })

An active owner has a fallible close route. Drive it explicitly. No Drop implementation can return this error. A successful release consumes the handle. A failed release has consumed it too. Prevent a queued wake or a second disposer from polling the completed state.

Serialize claim, delivery and close on the executor thread. At an active wait use the closing poll context. Invalidate the notification before detaching the pending child. Follow the selected closed outcome and its context, including active handlers, enclosing closes and pending transfers. For an unclaimed offer consume the item only at EndOffer. Use an error from a child close or item end at its residual departure. A later escaping failure can replace it.

For `try { return make() } finally { await tick() }` the pending result remains owned during tick. On successful resume it passes through the saved return continuation. A closing or failing tick enters its supplied residual path and ends a displaced value there. An inner catch that handles a finalizer failure locally returns to its waiting context. An error leaving the finalizer uses its new continuation and ends the displaced value. A return, break or continue cannot leave the finalizer. An await inside it keeps its ordinary suspension under CLOSE01. A yield in a finalizer is refused by FINALLY02 unless it belongs to another function. A yield in a protected body or handler remains supported. See [scope and transfer](writer.md#4-scope-and-transfer).

Concurrent wake tokens contain no reference to the consumed frame. Retire queue identity before freeing it. A nested chain of closes can consume native stack in proportion to the nesting of tasks. Recursive aggregate destruction uses the separate work stack of part 3.

## 7. Sequences

### Native form

A person writing a returned range iterator keeps the next index and its limit.

```rust
struct Numbers { i: i32, count: i32 }
impl Numbers {
    fn next(&mut self) -> Option<i32> {
        while self.i < self.count {
            let n = self.i;
            self.i += 1;
            if n % 3 != 0 { return Some(n) }
        }
        None
    }
}
```

That example advances a private index early. In general the update belongs to the resume path. Preserve the distinction wherever the update can fail or be observed by close. The [sequence contract](../../../../docs/handbook/functions/for-of.md#take-the-items-of-a-sequence) transfers one item per request. There is no wait between delivery and acceptance by a synchronous requester. A future, a wake token and a shared offer cell would add a polling protocol to every item without implementing any further observation.

Give every SequenceBody one named Rust type with its source name and live values. Construction saves the inputs without running the body. Its initial state has its own close. The same mutable next advances every caller, including a caller that itself awaits. Use Option of the item for an infallible step and Result of that option for a fallible one. A null item is distinct from exhaustion. Close consumes the current owner and has its own selected failure contract. No synchronous producer enters the asynchronous gate.

### Resumption and close

Use the selected suspension, resume point and context within the enclosing typed statements. Keep temporaries local to the step. Carry only live places, active transfers, saved selectors and outstanding owners required at the next entry or close. Retain the actual lifetime of an external loan. Recreate a projection only with the supplied reborrow right. A frame-local backing without that right must retain its original loan in stable storage. A heap allocation alone gives no such right. Never introduce a raw reference into the containing object.

Evaluate the item and its transfers once. A failure preparing it takes its existing departure. Commit the continuation only for successful delivery. On return the caller owns the item. No held offer remains between synchronous requests. The next request resumes after the yield. A close at the same point follows the closed outcome instead. Preserve the selected handlers, finalizers and residual ends. Retire a terminal state before reporting completion or failure. An escaping close failure can replace a step failure. Never use Drop to report it. Keep one live delegate until it yields again, completes, fails or closes. An item from the delegate leaves the parent suspended.

### Choosing a traversal

Use the selected Traversal.protocol. A native element or scalar iteration must preserve all observations, delivery rights, exhaustion and close effects. Otherwise use [iteration](../lld/src/emit/statements/iteration.ts). Keep a concrete iterator at direct calls and in locals. A private parameter used only through the request contract can take a type parameter bounded by the item, step and close contracts. A stored field needs shared proof of a unique producer across all reachable installations, moves and forwarding, including external writes. The proof selects storage only. It cannot specialize a call or stand in for a lifetime proof.

Use finite indirection at a recursive edge. Erase the type at an open producer boundary or where the public calling convention requires it. Never produce a second body for a particular consumer. A private request borrows the iterator mutably in place. Only a conditionally occupied home needs vacancy tracking. Do not remove and reinstall an iterator per item.

### Stored requests

Keep the consuming Sequence, Advance, next and close contracts for existing clients in runtime/async/traversal.rs. Only this boundary returns a successor with a delivered item. A native cursor retains its declared iterator and conversion. Convert the result while its guard and backing are valid. A conversion failure follows its selected departure before the consumer acquires an item. A terminal step completes the required close exactly once. Keep the cursor and producer under the same request contract.

## 8. Async sequences

Use the asynchronous request gate in runtime/async/sequence.rs and one outstanding request. AsyncSequence permits a waiting request. Preserve the eager start of the request, the delivery point, pending child and resume context. A request failure and a failed close have different recipients. End an outstanding owner or offer exactly once before reclaiming storage. A synchronous cursor cannot silently acquire an async turn.

## 9. Results from outside

Native tasks can wrap futures with wait and close adapters. These functions show the execution portion.

    // sleep.ts:    export declare function sleep(ms: uint32): Task<void>;
    pub async fn sleep(ms: u32) -> Result<(), Failure> { wait::sleep(Duration::from_millis(ms.into()))?.await }

    // names.ts:    export declare function lookup(name: string): Task<string[]>;
    pub async fn lookup(name: String) -> Result<Vec<String>, std::io::Error> { wait::work(move || addresses(&name))?.await }

Keep a native future at a stable position with `pin!` in the surrounding wait. Borrow it through `as_mut` for polls and the close callback. Keep an unwind guard alive through destruction of the native value, including before its first poll. No projection through a raw address is required.

Use part 6's panic guard and provider loans. Close a native future or iterator by dropping it in place under the guard. This is infallible. Use the provider’s immediate close operation first where it has other work or an error to deliver. Include unopened producers. Capture a provider error's text only on delivery under the foreign results.

A wait for a `Task<never>` has no delivered value. Its `completed` row is Impossible, and awaitValue records that signal once in the context of the wait.

A selected external can return a native future or register a completion. Convert the result only at delivery. Even if the first poll completes immediately, keep the native answer in the same task slot until a wait or an explicit end consumes it. A detached task delivers at its executor turn. A completed native value with a converter uses one extra allocation to hold the answer and the converter together. Measure this separately from ordinary tasks. Keep the native owner, descriptor generation and cancellation token alive until completion or acknowledged retirement. A recycled descriptor must not receive an earlier registration's event. Expose a fallible deregistration through explicit close. Never invoke a user callback from Drop after its grants have ended.

The wait implementation may use the approved platform descriptor boundary for interest changes, interruption and deadline delivery. See [part 8](08-tests.md#safety-boundary). Queue policy belongs to the package. Its clock, worker APIs, timers and storage are ordinary declarations with checked effects and no special call dispatch.

For worker delivery, publish the value before waking the receiver. A late result still has exactly one owner. Transfer it back or end it under the selected obligations. Release the lock before waking or ending. Keep any thread-affine state on its owning thread.

## 10. Threads

Use the checked transfer rights and the writer interface payload crossing. Check Rust Send, Sync and lifetimes independently. Create the worker's task on that worker. Keep frames pinned to their own loop. Never assert Send for arbitrary raw pointers.

## 11. An entry that waits

Enter `facts.driver.start` once if present. The checked wrapper supplies the application to the selected launch overload. Otherwise call synchronous main directly. The runtime translates the final outcome to process status.

Apply the allowed target differences and result rules. Drain after success or an accepted failure. On the first unhandled main, task or end error close pending main and remaining tasks. No later acceptance cancels shutdown. End remaining handlers. Repeat that policy for new work from any end until both sets are empty. Retire one registration at a time. Service work started by its end before retiring the next. Keep the uncaught hook until other work ends. Keep services live throughout. Explicit exit bypasses this loop.

At a library boundary take a caller executor exactly when required. After eager polling a started handle can escape only if the incoming loans have ended. Give the host an explicit fallible close.

When the library hands out a task root (`facts.outside.taskRoot()`), export
`tsonic_driver::independent(task, &executor)`. The client may await in its own chain or give the
owned task to this entry. The entry returns the task or a failure. Use the selected frame and
the same Installed.admit operation as a stored call, with the independent flag set. On refusal close the pending frame and return the final error to the client. Admit a pending
root once. A ready task needs no registration. The same handle still owns completion and close.
Emit private retention, background transfer and cancellation helpers only where called.

If the checked frame needs an input loan after suspension, export a Rust future tied to its backing. Run the body only in the client's poll. A child started inside that poll inherits the same restriction. Record one owner link per affected registration. A ready child queues its id with that owner and wakes the client. Run ready children only in the client's next poll. A checked background transfer detaches its subtree. Independent work then runs on the loop.

For example, a host may poll a read once and call `std::mem::forget(read)` before dropping the buffer. No later wake can access the buffer. Dropping the future instead runs the closing poll as for main. Test both outcomes under Miri for a direct read and a child read.

## 12. Tests

| Proof | Group |
| --- | --- |
| the text of a wait, a task with a name, a generator, a handler and a finalizer around a wait | output |
| results, errors, order and closing of tasks, generators and async generators; background tasks | cases: `concurrency`, `loops`, `failure`, `background` of the shared compiler |
| the same in Miri, where the case needs no system call | memory |
| 1,000,000 awaits of ended tasks without a growing stack; 1,000 tasks inside each other; a function that awaits itself; a result from a library, an error from it, a sender that goes away | programs: `tasks` |
| all deliveries and closes in sections 4–8, including both failures in `const a=start(); await failLater(); await move(a)`, moved unopened producer, unread and claimed item, pending return and inner break | programs, closing |
| eager failure, pending, handler end starting work, failed entry, racing wake, uncaught task and result-end failure with and without listener | programs, entry |
| each selected export receives its own required hidden input and calls its callbacks on that executor | programs |
| a panic crossing the provider guard on the entry thread, a second thread, a pool worker and a native future poll. In each case check the panic site and process abort in dev and both release profiles | programs: `panic` |
| waits for a pipe, a closed one, a number of a descriptor that is used again, 200 distinct worker results claimed in reverse order, work that is closed while it runs, handlers that fail, end themselves or are cancelled in a call | runtime: `turns`, `wait` |
| `wake` from 4 threads racing a close and after it. No poll after the one close. Use the thread checker | runtime: `task` |
| idle time | runtime: `poller` |
| items of a sequence, 12 nested awaits, start and close, bytes for each waiting task | cost |

## 13. Binding one Rust future to the caller

Pin the native future before polling. Keep a single owned active frame and register a wake ticket only if the result is pending. At an invocation release ticket storage before calling the program. A wake during a poll makes a subsequent turn ready. It never reenters the frame. On close revoke the ticket, close the outstanding child and run the waiting routes in section 6. Keep all backing until those routes finish.

## 14. Application and worker entry

[Part 7](07-command.md#10-driver-inputs) supplies checked driver inputs. Use a direct call to the selected synchronous wrapper. The package drives main and background work. Preserve the checked native failure, mark an offer through the selected claim and let the common frame offer an unobserved failure once. Close outstanding work on terminal failure. No generated scheduler or second shutdown pass.

The selected fresh input is already an owned job. Call it once after acceptance. The selected body determines whether it creates its own executor. A plain job is a direct transfer where there is no launch input. A library has no application start. Preserve declared ABI and hidden argument positions through every adapter.

## 15. Stored task and same-executor suspension

Use Pin::as_mut(&mut future) at the initial poll as at resume.
This borrows the pinned future alone. The installed suspension
check locates that poll before admission to the executor.

One [root](../../../shared/design/hld/writers.md#pending-frames)
owns the selected frame registration. It holds the typed Rust future,
the close path and the current result on its owner. Only the wake right
can travel to a notifying thread. Poll each child through its parent's
Context. A read of an already available child needs no admission.
A pending leaf records readiness before it invokes wake. A poll returns
true on completion, false on a local wait or null on a foreign wait.
Report this anew on every poll. Register launched main and background
without an independent claim. Register work escaping to an independent
caller with a claim. Retire before ending and offer unread failure once.

In `runtime/async/task.rs` keep one owner-local future, result and
waiting parent waker. Use Rust's `Wake` for notification. The notifier
contains only the checked Send action, serialized for concurrent wakes.
Take it out on retirement. No reference to the owner, frame, executor
or payload may reach a foreign thread. The package queues polls and
owns cancellation. Poll and end return failures to the package for its
single offer. Do not enter a second loop on call, wait, close or detach.

A future that must keep the hidden caller executor across a wait
holds a native reference to the same slot table, as in
[platform part 10](../../../../libs/platform/rust/design/LLD.md#10-executor-roles-and-system-calls).
Keep the reference on the owner. Do not extend an input lifetime or
clone a source argument. Only the driver closes the executor.

In an installed application, begin a stored task at Call as in §3.
Pin the future once and poll immediately through ready waits. The caller still holds every loan needed by the prefix.
Use an ordinary no-op waker for this poll. A pending result always
gets a queued turn under §13, even if a wake happened during the
prefix. That turn polls the same pin with its permanent wake right.
At a split, an uninitialized local has no value to capture. Keep its
declaration in the continuation if the prefix never stores into it,
including inside a conditional path. Otherwise leave the declaration
with its first possible store. Keep each empty declaration in its original lexical block, before
any inner block. Keep declaration order and the selected departures. Do not introduce a default value.
A future cannot take a local and a loan of it together. The loan of a complete list in a local is written where it is
read, so a loan that the prefix would keep across the cut is made inside the future. It has no effect and no failure.
A body that borrows an input and never waits has only this prefix. Emit it as an ordinary function that runs at the
call and returns `core::future::ready` with the delivery. The task then holds no loan of the caller.
Never borrow the closing context for the prefix. A ready result
belongs to the task immediately, without a frame ticket. Waiting,
closing and detaching must each take such a result once. Keep main
and the delivery of a detached ready answer on their queued turns.

For a pending task use §13. The completion consumer receives the
whole Delivery. Main propagates an execution or close failure to run.
A stored task publishes the outcome to its owner. For a pending wait
keep just the owner's current waker. Take it after publishing the
outcome and wake it without holding a borrow. Polling a ready task
takes the outcome once. A closing poll or an explicit end takes away
the wake right first, then ends a ready value or closes pending work.
Discard an unobserved execution failure on ordinary close. An end
failure follows the caller's failure path. Keep the direct local
await and the separate host library interface.

Use a single owner-local result slot for the task. Give it the value
end operation. An end that needs an executor holds a clone of it, while the executor holds the slot of a detached task.
This circle is open again before the executor's count matters: a dispatch takes the frame out of the executor before it
polls, and the retirement at shutdown takes every frame out, also one that is not independent. The task holds one revocable ticket with its typed
close function. An ordinary frame uses stop. A suspension uses cancel.
Moving a pending task into background work transfers delivery to the
common loop. On delivery, end the value or report failure on that
turn. For a completed task send its already won outcome to the owner
before returning a stop right. Releasing a stop action leaves the
task running. A stop action holds no result or frame. It may end
only its live registration, once. Use common's serialization with
an active poll. Never reuse a ticket on another owner.

Both an explicit `task.background` call and a Background statement take
the same path. Before the handoff, retire an earlier retained root and
revoke its wake. Keep its pinned child or completed outcome. Admit the
detached root once with independent false. Move the selected frame's
ordinary stop value back to the caller. A statement ends that value
unused. Only a retained child needs to erase the stop into its own
close path. Keep the wake right separate in both cases. A failed
admission closes the child and a failing close takes precedence.

In tree/driver, emit/adapters/driver and printer/driver, keep one local
reference to the runtime slot in each poll, end and delivery action.
An erased action allocates that reference once. Its call borrows the
concrete value for this invocation and its release owns the same type.
A stored future owns a clone of the local executor handle whenever its
body takes the caller. Direct calls and adapters pass that clone. The
async body lends it to ordinary calls and ends it with its frame.
On refused admission of a bare statement report the final error with
true through the selected report entry after cleanup.

In the writer bind frame and install by their selected instances. Obtain
the action types from their inputs and results, and stop and wake from
the checked field positions. Generate only the selected adapters at crate
scope. Use each callable's invocation and end conventions separately.
A native completion maps only a delivered value. Propagate a failure or
close without running that conversion. Use the same eager start and
owner path for async calls through a function value or interface.

At the call producing an owned task use Invocation.retainsTask.
An immediate await, forwarding call or Background needs no extra admission at Call. If the call
retains a pending task without a root, admit it once with independent false.
Task.retain consumes the handle and returns that handle. If Installed.admit refuses, call
Installed.finish once and keep the slot. Close errors take precedence over refusal. Store
Outcome::Ready(Failed(error)) on the inactive slot. Neither retention nor forwarding can
readmit a ready slot. The call completes normally and the following statements still execute.
A wait receives that failure once. Test both close outcomes, second retention and delivery.
On a later await of an admitted task,
retire its notification and registration before polling the same pin with the parent's context.
Retirement for transfer leaves the future alive. End it on close, including cancellation during
a poll. Keep the separate subscription cancel right until delivery or close. Forwarding a task
never replaces a root or calls a subscription a second time.

In an installed application the owner slot carries either a pending pin, a pending delivery
or an outcome. A detached ready outcome runs on a queued package turn. On a detached pending
frame the same completion path owns disposal. On package shutdown revoke wake before the close
poll. After completing a poll keep no mutable borrow while notifying a waiter or invoking an
end. Test normal retirement, a wake posted during a poll, transfer to an awaiting parent,
detaching both before and after completion, and cancelling an outstanding subscription.

For each checked `task.suspend` external use its own id and caller effect. Move registration into the call once. Supply the optional predicate only where selected. The completion consumes its result into the owner slot. Store the stop action supplied by registration on the frame. Revoke on close before releasing the backing. A late signal has no right to deliver another result. If registration fails, run cleanup of transferred and pending inputs according to the checked route before propagating.

Use `emit/suspension/resume` for the checked wait and `printer/frame` for the typed pin and delivery. Invocation, release and failure use their own selection answers. The package offers an unobserved failure when it retires the frame. Preserve the same owner through the entire registration, including an immediate delivery.

Check both overloads, the reached driver entries and the generated
delivery in test/command/host-graph.test.mjs. Run the six common
suspension inputs of part 9 on the installed application. Compare
order, detach count, status and predicate failure with their traces.

Exercise a stored task that registers a waiter before its caller
signals it, and a completed task closed without waiting, in
test/command/host-graph.test.mjs. Run the network turns contract and
the stream pipeline whose prefix copies a borrowed handle.

In that installed command test, return a pending task from a helper
whose local shared handle is borrowed by the task's prefix. The
prefix copies it before waiting on a Wake. End the helper's handle
before the caller resumes the task. Check the value through the copy
and close another such task before waiting. Run both debug and
release binaries to exercise both first resume and first close.

## 16. Consuming calls, threads and pooled jobs

Use the closure contract for invocation and the shared thread contract for transfer. In layout and tree keep
callableOnce separate from the native callback time contract. Carry threadQualified through storage,
including the Send and Sync bounds of erased functions and interfaces. A threadBound owner cannot supply
either guarantee. Preserve the checked type at every producer and consumer. Rust also checks the concrete
job, result and failure at the handoff. No assertion on an erased address proves transfer.

For a checked Widen between interfaces apply the trait row of part 4 §7. In layout record the reached
supplier edges. The weaker trait is a supertrait of the supplier. Each concrete delivery supplies each
reached weaker trait once, with the same methods in slot order and the same concrete end. Adapt the result
to each requirement's failure convention. Qualify calls and ends that have an inherited name. Rust upcasts
the existing box or reference at the checked conversion. It keeps the backing allocation and lifetime. No
union, wrapper allocation or new loan is needed. Check a qualified shape passed on as an ordinary shape
when only the weaker method returns a Result.

In emit/expressions/calls take a consuming callee into its selected preparation binding before evaluating further
arguments. Its planned end releases the environment on preparation failure. Invoke by value. For an owned
capture environment use the typed binding of part 4 with a consuming receiver and FnOnce. In emit/routine
move the fields into the body capture bindings. Their checked moves and exits end just the remainder,
including on failure. A job never called ends its whole environment through TryRelease. Use the selected callable type
for each body. At a checked Widen between callable contracts keep the source in a typed case of the
destination. The contract can only lose rights, so these cases cannot form a cycle. Invoke the original
callable with its own receiver and failure form. A repeatable supplier keeps its environment until the
prepared end. A consuming literal takes its fields and leaves an empty case at that end. In both cases the
checked caller still ends the preparation slot. A worker does the equivalent at its boundary. A failing
end displaces the result and runs its end before publishing the resulting failure.

An external worker call consumes the prepared once-only job at its checked input. Preserve the original outcome and release requirement, including for void. A failure before acceptance consumes the unused job through its end exactly once and never calls it. After acceptance the worker owns the invocation. A join consumes the handle and transfers the result once. Handle release without a join follows the library's checked detach path.

Exercise rejection, completion before return from submission, late failure, cancellation and a job whose only demand for an executor comes from a captured end. The caller keeps no residual claim. Thread slots retire at thread exit and executor slots at executor shutdown, each in reverse publication order.

The direct consumer and the cursor share the declarations chosen by
Rounds.locals. In the cursor emit them inside the loop at the beginning
of every round. A new item and its local copies are initialized once
there, just as on entry to the consumer callback. Keep the sequence
itself outside the loop.

At a public waiting entry always convert delivery into a fallible task handle. The installed path
uses the same initial poll and release policy as an internal start. Its hidden executor input is a
loan at the public boundary. Retain the same executor inside a future that needs it. A native receiver
callback takes the executor reference after source inputs and before the result conversion. Count and
validate this reference separately from the arguments the source declared.

Use the checked arrow form at a native callback too. Hold the concrete function in the native closure
until its last use. A consuming adapter takes it once. An uncalled closure still releases its owner.
A bare background statement can discard a task of any result type. The pending frame owns the release
of that result. The driver does not convert it to a void future.

### One executor for native clients

There is one task representation. A public host entry needing an executor takes its caller's
selected executor. A waiting entry eagerly polls the same pinned frame that an internal call uses.
Transfer the frame on await and retire an existing registration before moving its poll right.
When no call or end requires an executor, no hidden parameter is necessary. There is no ambient
host loop, implicit current owner or alternative scheduling route. Process entry converts only the
checked launch result to exit status. Tests own their native waits and drive the checked test frame.
Keep traversal as the direct sequence protocol.

## 17. Callable and concurrent owners

This table completes the 1,852 openings measured in
[part 3 §15](03-loans-and-releases.md#15-removing-raw-operations-from-ordinary-output).
It accounts for 468. A change of signature removes the raw obligation
from all its ordinary callers, including installations and cleanup.
Keep library code, generated callers and runtime support under their
own respective owners.

| Current use | Blocks | Safe form or decision |
| --- | ---: | --- |
| Guard construction, dereference and mutable dereference | 166 | The granted guard owns the lock interval. Reborrow through the guard for the selected field. |
| Mutex lock | 64 | Borrow the actual mutex. Return the typed guard tied to that borrow, preserving the selected failure and contention semantics. |
| Local and atomic shared handles | 89 | Borrow from the live strong handle. Carry that borrow through results. Upgrade a weak right only at the selected operation. |
| Function construction, environment, invocation | 44 | Use the typed cases below for ten constructions, nine capture accesses (one feeds a handle dereference) and twenty-five invocations. |
| Allocation header, value, take and release | 92 | Preserve the separate header and payload lifetimes. Decide the exact allocation requirements below. |
| Process or executor reservation and publication | 12 | Six typed reservations and six consuming publications. Bind the payload type and owner at reservation. |
| Native lock leave | 1 | End the actual guard once at the prescribed release. |

### Lowering and lifetime

1. Use [part 4 §6](04-functions.md#6-function-values) for the whole
   callable signature. A function without an environment uses a safe
   `fn`. Pass a local closure with its actual lifetime and capture modes.
   A stored callable owns its typed environment. Use an enum for closed
   alternatives, or a typed trait object for the declared open interface.
   The invocation takes the selected shared, exclusive or consuming
   receiver. The environment and call function cannot be substituted
   independently. Move prepared captures exactly once. Preserve both
   the uncalled end and the body end under §16. A recursive group uses
   the same owned walk as part 3. No erased environment pointer, unsafe
   function type, raw end callback or independent release stack remains.
2. Keep a movable pending handle separate from the pinned future. Use
   `Box::pin` for an escaping future, a local pin for the proven local
   interval and `Pin::as_mut` when polling. Keep suspended locals in
   their owning future or in a typed frame. For a delayed place retain
   the saved selection and backing from part 3. Do not introduce an
   independent reference into the same movable frame. Deliver a pending
   item by taking its typed slot. Keep the guarded take, wake withdrawal,
   child close and failure precedence of §§6 and 15 on every route.
3. For an ordinary mutex the standard guard travels with the protected
   data. Transfer it through a condition wait and recover the guard on
   return. Preserve the library's failure result and reentry policy.
   Project the protected field through that guard. Do not store an
   erased guard with an invented lifetime in the lock. A guard local
   to one thread cannot become the wake right or cross a thread handoff.
   When a guard has an external owner, tie it to that owner's actual
   lifetime. When the handle owns its own backing, first try a scoped
   borrow or the checked owner plus a saved selection. Preserve a lock
   required across a wait. Dropping it and locking again changes the
   observable exclusion interval.
4. Use native `Rc`, `Arc` and their weak or unique operations only
   where the library contract permits those representations. Keep the
   library's allocation identity, count behavior, final strong end,
   weak lifetime and observable allocation failure. A native
   `try_unwrap` is suitable only for a proven last strong transfer with
   the same semantics. Do not add a second counter to implement an
   existing one. Require actual `Send` and `Sync` at the handoff for
   the concrete fields, trait object and result. The only part sent for
   a local task is its wake right. Derive bounds from storage. Remove
   unconditional and conditional unsafe marker implementations.
5. Keep an owner's registration as a typed occupied or vacant entry
   through all transitions. Publish consumes the corresponding live
   reservation. On refusal, release the unpublished owner once. A
   duplicate or stale ticket cannot take a later occupant. An erased
   process slot can use a checked type identity for an owned static
   value. Keep nonstatic or thread-local payloads under their actual
   owner. Never cast the same integer key to an unchecked payload type.

### Cases to return to core

The 92 allocation operations are 19 header reads, 25 payload reads,
24 takes and 24 final releases. A copied address alone gives Rust no
proof of either lifetime. If the required representation keeps a
separately managed header live after taking the payload, give core one
specific case per needed operation with the count transition, remaining
loans, allocator and failure path. A copied identity is never an
independent right to take or free. A reservation whose ABI must store a
type-erased address needs a separate proof for publication and retirement.
A lock that must retain a guard borrowing its own movable owner needs a
concrete lifetime decision if a scoped safe representation cannot keep
the full interval. Show which source observation rules out the safe
alternative. Refer any remaining claim for a marker implementation to
core with the concrete type and thread invariant. No new exception is
granted here. Continue to admit the source operation. Never add a
blanket implementation or a safe entry accepting unproved identities.

### Order and completion

Apply the changes by responsibility in one implementation batch.
Before accepting a safe form that adds an allocation or measurable time
on a hot path, report the two measurements for the same program and
inputs under the same build settings. Use the measurement method in
`rust-decisions.md` (rows 21, 10 and 13). Compare occupied and vacant
entries separately, a saved index
against an address, and a callable trait object against the current
form. Record time and allocation counts for both sides and verify equal
results, failure and cleanup order. A cost difference alone grants no
permission to use an unsafe operation.

1. Select the place, backing, lifetime, storage and callable forms
   first. Change definitions and users together. Retire the printer's
   broad unsafe flags for ordinary expressions, declarations and calls.
2. Finish construction, replacement and release with the same forms.
   Replace the erased recursive walk and callback storage. Then carry
   the typed owners through suspension, invocation, close and transfer.
3. Resolve the storage and native cases with the proof owner. Isolate
   only the individually approved instructions as siblings. Every safe
   generated and runtime tree starts with `#![forbid(unsafe_code)]`.
   A wholly safe crate starts there too. Keep the permanent approvals
   and the open inventory separate.
4. Check the entire batch. In the reference output also account for 167
   unsafe function occurrences (145 direct, seven closure bodies,
   seven function types and eight release steps) and 21 unsafe impls
   (eight steps, eight Send and five Sync). These are additional syntax
   forms, not extra blocks. Check raw types and address expressions even
   if the lint would allow them. In the same program the starting counts
   are 1,092 const and 425 mutable pointer types and 594 const and 352
   mutable raw borrows.

The source inventory at this measurement has 312 open lines. Account
for each line once. Runtime owns 193 (function 63, steps 52, space 19,
slice 18, place 14, block 12, machine 12 and releases 3). The writer
owns 65 (44 place, release and representation lines and 21 in routine,
driver, frame, module and types). The reader packages own 22 (memory
8 and pointers 14). Test fixtures and assertions own 32, including 16
in the native callback fixture. Replace assertions for superseded forms
with assertions on the corresponding safe form. Keep negative fixtures
and their exact refusal. A row leaves the open list only with its use
gone or a matching independent approval.

Compile the actual safe trees including macro expansions in debug and
release. Include the channel queue, its asynchronous, blocking and
worker variants, atomic workers, broadcast, publication, mutex workers
and scoped condition. Keep binding, packed and wide at zero. Exercise
close while a grant is live, a failed installation, last-strong release
with a surviving weak right, repeated and abandoned callbacks, and deep
recursive release after failure. Verify order, counts, output and
failure sites. An unlisted operation, a missing forbidden root or an
attempt to weaken the lint fails the check.

### Recursive async functions

A Rust future contains the futures that it awaits. When caller and callee have the same Selection.frameCircle, the call is written `Box::pin(down(n - 1)).await`. Every other direct call stays in the frame of its caller.

### Stored jobs in a scope

Test a local captured through a choice of two jobs and transferred to
the worker group that joins inside the loan. The stored function has
the scoped parameter type. Separately exercise a stored job with an
independent Send guarantee and no local captures. A scoped invocation
cannot justify an independent Send claim on a borrowed environment.

At a receiver-bound input the bridge accepts a native scoped job. Build
it once from the supplied callable and its own invocation and release
policies. This is the input's final representation. The ordinary
function conversion to a wider parameter would wrap the job in a
callable enum whose payload still expects the original function.
Keep the supplied value in its original representation during operand
evaluation, including any temporary needed by a deferred loan.


The selected `Invocation.scopedWorker` is the entry for an accepted
receiver-bound job that needs an executor. Run that entry on the new
thread, where it establishes the worker's own executor. The submitting
executor never crosses the thread boundary. An absent entry keeps the
direct invocation. In either case a refused job never starts a worker.

Check direct access to an executor slot, access through a helper, a nested
worker and a plain sibling. The enclosing slot must survive both joins.
Check a counted capture on success, worker failure and refusal. A group
reference cannot outlive its scope, so exercise the refusal operation
directly as well as checking that a closed group cannot be used.
