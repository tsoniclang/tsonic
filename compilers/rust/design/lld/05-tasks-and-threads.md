# 5. Tasks, sequences and threads

Visit the same [typed body](../../../shared/design/hld/bodies.md#6-waiting-generators-and-close) for ordinary, generated, waiting and producer code. For each wait, yield and request use the supplied entry, timing, live values, supports, active transfers, resume and close facts. Keep native async and iterator constructs where they implement that contract. Where they cannot, split Rust control only at those sites. No verification instruction, block number or search for the next step reaches the writer.

Pin Rust futures before polling. Resume each wait with a typed outcome including close. Drop cannot run a fallible finalizer. Use the allowed target differences, for disposal and entry.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| `emit/control/suspend` | `Start`, `Await`, `Yield`, `Advance`, `Background` | the body |
| `emit/routine` | Rust function and its inputs for each supplied form | |
| `emit/control/finalizer`, `emit/releases/ending` | bound closing context at handlers and finalizers | choosing the handler |
| `emit/frame/source` | map frame rows to Rust storage | deciding what survives |
| `runtime/async/task` | the block of a task: head, start, `Waker`, result, close | |
| `runtime/async/sequence` | individual requests, `AsyncSequence`, the cell for an item | |
| `runtime/async/traversal` | `Sequence`, unopened inputs, running and forwarding a round | |
| `runtime/async/start` | an entry from its call to the exit code | |
| `selection/exports`, `emit/module` | the functions in front of exported ones | |

An operation that waits and is not reached has no output.

## 2. The frame

At a possible Suspend use `frame(start)` from the suspension liveness. Use `live(operation)` to size the common native storage, then the actual frame's live places to save owners, partial contents, supports, evaluated indices and current traversal positions. Retain independent progress for every active traversal. Restore outer before inner. Preserve stable addresses and the actual bindings of the waiting transfer. Part 3 keeps Rust-only addresses valid.

Use the operand id to locate Frame.outstanding in the native wait. Leave its body slot vacant. Frame.ready is the producer's item home, even for a constant. Neither is also live storage. Poll the pinned future through a wrapper that can resume the wait with its typed close branch. Use a typed producer. A single-value asynchronous traversal hands control back once per item so close can win at that turn. Only an explicit block item groups values. The first poll of a producer stops at Start or its gate before any user statement.

Use the crossing proof in the concurrency contract for every live grant. Store the actual backing, required parent rights and saved path for the reaching grant, including a reassigned holder or a view inside another value. Keep the reservation through callbacks and reentry. Pin storage for the whole stable interval if an address must survive. Otherwise project again from the retained owner and saved indices. Never repeat the index expression, a check, getter or transfer. The same evidence governs immediate delivery, delayed delivery, failure, loss and close. End a prepared input here if it never reached its recipient.

For `use(local,await step())` with `const local=new P(1)` keep P exactly as for `use(new P(1),await step())`. For `use(rows[index()],await step())` save the index before step. Restore the base before borrowing the element, even when only a closing finalizer needs it.

    let p = P::new(1);
    let answer = wait_step().await;
    match answer {
        Delivered(n) => use_p(&p,n),
        Failed(e) => return end_with_error(p,e),
        Closed(c) => return close_with_owner(p,c),
    }
    end(p)

Here use_p cannot fail. The Closed branch executes the supplied work before ending p. Its helpers stand for emitted routes.

## 3. Tasks

Emit one future body per Task. Its entry pins and polls on the owning loop at Call through ready waits to Pending or completion, including through closures and interfaces. Preserve early errors for a wait or background delivery. Closing a stored task discards a completed execution error. An unread success still runs its end. A failed end or pending close reaches the closer (the concurrency contract, immediate close). Ordinary passes a returned task through.

Only the immediate await analysis grants a direct await. Select the form once in `emit/frame/source`. Use the call and wait pair of `ReadyTasks.at(body, wait)`. With a grant, await the body in the parent where Call starts and deliver its exact outcome at Await. Neither the callee's contents nor containment alone grants this. Without the answer use the general case below, including a named delivery retained until a later wait.

Build `ready(program, selection.bodies)` once in Layout. Consult it on reached awaits only. A Rust parent resumes inline on `Poll::Ready`, so both immediate and nested grants apply, including `requiresInlineResume`. This is not a promise about other platforms. Store the exact delivery from `callee(inputs).await` in the selected Call result. Its whole temporary transfers carry that delivery by value. Infer their native type together. Do not construct a task, pin or separate outcome wrapper. At the selected Await match the delivery with the existing success, failure and close paths. The proof excludes an intervening close or other consumer. Keep the invocation and each input at their original step. Never select by a body number or by looking inside the callee.

For a general contained wait, use `pin!` in the caller under the writer interface frame containment with the unique maker and frame body. Reserve one pinned Option per contained direct task in an async caller. At Call install the future and poll it with the parent wake and close path. Infer the local handle for every holder of the same task type. Reuse a completed delivery without repolling. A stored failure stays in the delivery until wait or disposal.

Public, stored, handed-on and recursive tasks can need independent storage. The scheduled handle shares the registration and its result with the owner loop. Store its future as `Option<Pin<Box<F>>>` in that registration. Poll through the exclusive borrow of the slot. Clear the slot on completion before storing the delivery and waking the waiter. A close poll uses the same pinned future. Never pin by casting through shared storage. A contained task has no such allocation.

      const a = signalAfterTimer(event);
      await waitFor(event);
      await move(a);

      let a = signal_after_timer(event);
      match wait(wait_for(event)).await {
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

Use `match wait(task).await` with the exact delivery or close route. Immediate readiness enters the same edge without a synthetic Suspend. Record a paused frame only on Pending. A delivered result stays in the wait until the owning thread actually takes it. One event wins even when close and a wake are both queued.

| Operation | Delivery and Rust branch |
| --- | --- |
| Start, Yield | Request resumes at completed |
| Await | Value takes the answer at completed. Error takes it at failed. |
| Advance Produce with waits | Value restores the producer then the item at completed. Error consumes the request at failed. Exhausted consumes it at ended. |
| other Advance | direct branches only |
| any paused point | close selects the frame's closed start. No delivery runs. |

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

An active owner has a fallible close route. Drive it explicitly. No Drop implementation can return this error. A successful release consumes the handle. A failed release has consumed it too. Prevent a queued wake or a second disposer from polling the completed state.

Serialize delivery, claim and close on this thread. Bind `frame.close` to the active pinned wait. Its first action supplies the Closed outcome to the continuation. Never encode close as a language error or a thread-wide choice of route.

Rust passes the close request to the active wait in its poll context. Only a closing poll lends the runtime’s private wake token. Compare the borrowed token by address. Never forward this context to a native future or register this token for wakeup. A new task gets its own ordinary poll. A wait returns Delivered, Failed or Closed with the first end’s outcome. A host dropping an unfinished exported wait reports any cleanup failure to the installed loop.

1. Bind the closing context first. For a pending task or request the wait adapter renders RunEnd on Frame.outstanding once. Invalidate delivery and close the child or end its unread result. At Start use the supplied route for inputs, even after the producer moved.
2. At Yield with an item duty the first action is RunEnd with IfReady. Claim and disposal both use `ready.take()` on the same Option. Some transfers or ends the item after clearing occupancy. None has no action. No separate handoff bit or FlagChange exists. A claimed item stays with the recipient. Return the yield poll function as the future itself. It owns the input until the first poll. Transfer to the cell on that poll, including a first close poll. A normal first poll returns Pending. On resumption do not install the item again. Inline the synchronous request boundary so a completed handoff can return the owner in registers.
3. An error in either first action takes `FailedEnd(action)` under the active waiting and closing context. Never use the operation's failed edge. Finish its suffix, including later ends. An async iterator close error displaces an escaping body error. The last escaping failure reaches Closer. A still-open requester receives Exhausted even on a failing close.
4. Use `arrival` when a jump changes the closing extent. Only an actual arrival can leave it. An inner catch can run in a finalizer. There is no second wait while closing. Propagate a clean or failed close separately from ordinary delivery. Retire a consumed handle in either case.

**Pause with a pending result.** Take `try{return make()} finally {await tick()}` on the ordinary path of an async function. The protected region has no suspension. A successful make leaves the pending owner in the active finalizer. Save it once. The Rust future can keep a local across the wait. These three branches assume the checked child disposition is already complete.

    let value = make();
    match wait_tick().await {
        Delivered(()) => Ok(value),
        Failed(e) => lose_and_report(value, e),
        Closed(c) => lose_and_close(value, c),
    }

Here make cannot fail. The completed edge of the last operation resumes this entry's waiting return. A failed delivery loses the pending result and takes its own error route. The closed delivery takes the active close route, accounts for the loss, and delivers any escaping cleanup error to the closer. It neither starts tick again nor polls the saved result. The helpers denote the supplied suffixes, including a failure of Lose. Never enter this wait on behalf of a close.

**Throw from a finalizer.** In `function* steps(){try{try{yield 1}finally{throw new Error("end")}}catch(e){return}}` the same source throw has two destinations. On early close the checked route bypasses the generator catch. On ordinary exhaustion it enters that catch. A local handler inside the closing finalizer can handle a new error while the prior close remains pending.

    match destination {
        ToCloser => return Err(error),
        ToGeneratorCatch => break 'caught error,
    }

The variants illustrate the two generated continuations. Use direct labels when the path is known. Never decide from the error value or a global closing bit. A Rust loop that breaks must match `cursor.close()` at its checked end. The caller's catch sees the close error. A failing next has already consumed the iterator. If the body and close both fail, the later error replaces the first. Continue all remaining required ends.

Concurrent wake tokens contain no reference to the consumed frame. Retire queue identity before freeing it. A nested chain of closes can consume native stack in proportion to the nesting of tasks. Recursive aggregate destruction uses the separate work stack of part 3.

## 7. Sequences

    export function* numbers(n: owned<uint32>): Sequence<uint32> {
        for (let i: uint32 = 0; i < n; i += 1) yield i;
    }

Give a Sequence a single owned producer. `numbers(3)` holds the inputs at Start. Closing before the first request runs Start.closed. Caller(Void) means Exhausted.

For a direct synchronous producer, the writer interface Frames.traversal names the sole consuming loop for the entry being written. Use the supplied request. Pass the round to the producer as a borrowed generic FnMut. At Call store the arguments. Run no user code until Advance. Emit one body tree. Specialize the gates at Start and Yield and the nested loops selected below. Keep the same operations and checked exits.

    // for (const x of numbers(n)) { if (x == 7) break; sum += x; }
    |x| {
        if x == 7 { return ControlFlow::Break(()); }
        sum += x;
        ControlFlow::Continue(())
    }

At each Yield give the item directly to the round. Continue enters the supplied completion. Break returns the consumer transfer outside the producer's handlers. A consumer error or return belongs to the consumer. End the round and the item before the producer. At the producer end run Yield.closed including any finalizer. Carry its result to the checked RunEnd, including its guard and FailedEnd. A producer failure takes Advance.failed. Exhaustion consumes the producer and takes Advance.ended. There is no item cell, polling or allocation on this path.

A jump to the loop exit in exhaustion is outside the consumer. Count a jump to the consumer exit only while writing the body of that request, excluding routes resumed after its release. Give the callback its exit label and local Break result only when targeted. The step label and Continue result require a transfer to that step. A close result may be unused on a route which replaces it. Keep the producer tag with the routine spelling and apply part 1 §5 on that declaration.

When no route leaves the round, pass its callback directly to the producer with a unit break value. Only a departing route needs a wrapper to hold its transfer in the caller.

When a route leaves the round, divide it at the RunEnd of the producer. Run the prefix inside the callback. Break carries the index of the remaining route and any current error. Keep a pending return in the caller until the original return or Lose takes it. Match the index outside the callback. Continue that same route at the end, including its changes, guard and error branch. Repeat at each enclosing producer. Neither the consumer error nor the pending return enters a producer handler.

### Choosing a traversal

Read the writer interface once per loop form. `Frames.walk(body, loop, running)` permits a consuming round without a pause. The sequence may come from a field or argument. Set running only in the run entry of the enclosing synchronous producer. In the request entry the same Yield pauses. A false answer uses Advance requests. Do not infer consumption from a call or a type.

Emit the consumer body once. One traversal operation on the sequence runs the unopened producer or uses requests for the remainder of a begun one. A synchronous sequence passed as a value owns its inputs once. Its unopened form can offer two entries of one producer.

- `run(consumer)` takes the inputs and lends each round a callback for the duration of the traversal. Use a borrowed `dyn FnMut` at an erased boundary. Keep the consumer transfer in its caller. Only the choice to continue or break crosses the boundary. When closing without opening, run Start.closed without delivering an item.
- `start()` moves the same inputs into the continuation for individual requests. A first next or a waiting round takes this entry. A sequence that has begun always continues at the current request position, even in a consuming loop. Never restart it. Keep a close result until its RunEnd, as above.

Use `Frames.traversal(body, call, running)` for a known maker with uniform Rust holders. A grant in the request form also works in run. A grant only in run changes how the same Call is written in each entry. For example, `yield* branch(n - 1)` takes a concrete input record in run and an independent sequence in the request form. A running traversal confers no right to store a frame. Only `Frames.inside` permits placing a request future and its item cell in the caller. Otherwise pin independently. Poll only on request.

A local pinned request calls the producer future directly. It needs no wrapper returning an independent sequence. Keep that wrapper for public or indirect demand, for a call using independent storage and for a switching call using independent storage when its parent has a request entry. Read the same containment, traversal and uniform holder grants as for storage. Preserve the worker for every request and the walker for every direct round, including mixed local use.

Emit just the entries used. Keep both for an exported, indirect or escaping synchronous maker and for mixed use. Propagate the enclosing entry choice through calls that switch with it, including cycles. Emit only requests for async producers. A Sequence with both entries owns one erased input record. A concrete traversal takes the inputs directly. Providers with only requests keep their own continuation.

Inside run, only `Frames.relay(body, loop)` identifies a direct forwarding Yield. Pass the same consumer down through every level of recursive `yield*`. Do not add one callback per level. On a break follow the named Yield.closed and apply the inner close at the supplied RunEnd. Retain every surrounding cleanup and failure route. Inner failure takes Advance.failed. A transformed item, such as `yield x + 1`, needs a new callback. Within a placement cycle keep the erased sequence for that call so recursive Rust types stay finite.

Exercise a moved parameter, destructured field, delegated and recursive producers, an already requested sequence, a changed item and a failing inner close on break. Check that each input is consumed or closed once. Compare every form with the ordered results and costs in part 8.

### Stored requests

The ordinary representation of a synchronous source with its own position is a cursor. Its step takes a mutable borrow and returns a result with an optional item. Close consumes the cursor and returns the close result. Store a heterogeneous cursor once as a boxed trait object in the sequence. Keep ownership through a move, advance once per request, and take the obligation before close. Exhaustion or failed completion consumes the cursor without closing a second time. A dropped live handle enters close once and reports an unhandled close failure.

The writer emits the native iterator at the selected conversion (part 6C
§6). With a traversal grant, use a Rust for loop. Otherwise give the
stored cursor one iterator, one step and the declared close action. Both
forms advance only on demand. Under the native guard, convert a successful
item in place. For an item result, propagate its converted error at that
step before transferring the item. A plain item goes directly to its
consumer without an intermediate Result. In a cursor only the step itself
has the required result of an optional item. No separate iterator helper
lives in the runtime.

In the layout, associate each native iterator conversion with the checked
external. Use the same traversal grant as for a program maker and infer
the holder types. A native iterator has no program frame. Keep the concrete
producer returned by the selected adapter until the loop or its checked
end. Emit the stored and concrete adapter forms only as used. A function
value still uses the stored form. The printer of native calls writes the
Rust iterator steps, with the item expression supplied by the expression
printer.

Guard native destruction on every exit. Close a live iterator once on
abandonment, even unopened. A failed step or exhaustion consumes the
iterator without a second close. Keep the consumer outside the native
guard and apply §6 when the body and close both fail.

A generated producer with distinct suspension points carries its current state and the live data required by that state. For a synchronous stored body use typed state and saved selections. Reconstruct a reference from its saved field, tag or position only where the checked lifetime permits. For a real suspension that needs a Rust future use the request protocol below. Prefer the direct traversal above whenever granted. Never store an address into the producer.

## 8. Async sequences

Use the same gate and single outstanding request. The waiting variant of Produce returns a future owning the producer. Poll on the caller's thread. Only on Item give the producer back to its source slot. A subsequent wait in the loop body retains the restored producer if listed in Frame.live. A close before delivery takes the outstanding request instead. There is no prefetch or queued second next.

For an individual request that suspends, use the Rust future as the typed continuation. On a contained path declare the item Cell before the local pinned Option. Lend the Cell to the producer for the frame lifetime, independently of the shorter borrow of the slot during a request. Pin the frame in its caller. For stored, recursive or handed-on futures use `Pin<Box<dyn Future>>` in the sole handle. The producer and that handle share one `Rc<Cell<Option<T>>>` on the owning thread. There is no additional allocation per item. Only an independently owned frame may erase the concrete type without a caller lifetime. Keep a borrowed frame within its proved scope.

At Yield, fill the empty slot before suspending. Transfer by taking its content exactly once. Close enters via the close context at Start, a pending child or the paused Yield. Only a still-present item needs its end. Invalidate the request before destroying a completed frame and preserve the last failure. No constructor requires an unsafe call to install storage.

## 9. Results from outside

Native tasks can wrap futures with wait and close adapters. These functions show the execution portion.

    // sleep.ts:    export declare function sleep(ms: uint32): Task<void>;
    pub async fn sleep(ms: u32) -> Result<(), Failure> { wait::sleep(Duration::from_millis(ms.into()))?.await }

    // names.ts:    export declare function lookup(name: string): Task<string[]>;
    pub async fn lookup(name: Text) -> Result<Vec<Text>, std::io::Error> { wait::work(move || addresses(&name))?.await }

Keep a native future at a stable position with `pin!` in the surrounding wait. Borrow it through `as_mut` for polls and the close callback. Keep an unwind guard alive through destruction of the native value, including before its first poll. No projection through a raw address is required.

Use part 6's panic guard and provider loans. Close a native future or iterator by dropping it in place under the guard. This is infallible. Use the provider’s immediate close operation first where it has other work or an error to deliver. Include unopened producers. Capture a provider error's text only on delivery under the foreign results.

A selected external can return a native future or register a completion. Convert the result only at delivery. Even if the first poll completes immediately, keep the native answer in the same task slot until a wait or an explicit end consumes it. A detached task delivers at its executor turn. A completed native value with a converter uses one extra allocation to hold the answer and the converter together. Measure this separately from ordinary tasks. Keep the native owner, descriptor generation and cancellation token alive until completion or acknowledged retirement. A recycled descriptor must not receive an earlier registration's event. Expose a fallible deregistration through explicit close. Never invoke a user callback from Drop after its grants have ended.

The wait implementation may use the approved platform descriptor boundary for interest changes, interruption and deadline delivery. See [part 8](08-tests.md#safety-boundary). Queue policy belongs to the package. Its clock, worker APIs, timers and storage are ordinary declarations with checked effects and no special call dispatch.

For worker delivery, publish the value before waking the receiver. A late result still has exactly one owner. Transfer it back or end it under the selected obligations. Release the lock before waking or ending. Keep any thread-affine state on its owning thread.

## 10. Threads

Use the checked transfer rights and the writer interface payload crossing. Check Rust Send, Sync and lifetimes independently. Create the worker's task on that worker. Keep frames pinned to their own loop. Never assert Send for arbitrary raw pointers.

## 11. An entry that waits

Enter `selection.driver.start` once if present. The checked wrapper supplies the application to the selected launch overload. Otherwise call synchronous main directly. The runtime translates the final outcome to process status.

Apply the allowed target differences and result rules. Drain after success or an accepted failure. On the first unhandled main, task or end error close pending main and remaining tasks. No later acceptance cancels shutdown. End remaining handlers. Repeat that policy for new work from any end until both sets are empty. Retire one registration at a time. Service work started by its end before retiring the next. Keep the uncaught hook until other work ends. Keep services live throughout. Explicit exit bypasses this loop.

At a library boundary take a caller executor exactly when required. After eager polling a started handle can escape only if the incoming loans have ended. Give the host an explicit fallible close.

When the library hands out a task root (`selection.outside.taskRoot()`), export
`tsonic_driver::independent(task, &executor)`. The client may await in its own chain or give the
owned task to this entry. The entry returns the task or a failure. Use the selected frame and
the same retention operation as a stored call, with the independent flag set. Admit a pending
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
In printer/frame.ts pin the future once and poll immediately through
ready waits. The caller still holds every loan needed by the prefix.
Use an ordinary no-op waker for this poll. A pending result always
gets a queued turn under §13, even if a wake happened during the
prefix. That turn polls the same pin with its permanent wake right.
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
end operation. The task holds one revocable ticket with its typed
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

At a reached Call returning an owned task use selection.index.retainsTask(body, operation).
An immediate await, forwarding call or Background needs no extra admission at Call. If the call
retains a pending task without a root, admit it once with independent false. On a later await,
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

Use `emit/control/suspend` for the checked wait and `printer/frame` for the typed pin and delivery. Invocation, release and failure use their own selection answers. The package offers an unobserved failure when it retires the frame. Preserve the same owner through the entire registration, including an immediate delivery.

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

Use the closure contract for invocation and part 9 for transfer. In layout and tree keep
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

In emit/operations take a consuming callee into the checked preparation slot before evaluating further
arguments. Its planned end releases the environment on preparation failure. Invoke by value. For an owned
capture environment use the typed binding of part 4 with a consuming receiver and FnOnce. In emit/routine
move the fields into the body capture slots. Their checked moves and exits end just the remainder,
including on failure. A job never called ends its whole environment through TryRelease. Use Closure.type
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
