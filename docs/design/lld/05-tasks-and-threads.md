# 5. Tasks, sequences and threads

Pin Rust futures before polling. Resume each wait with a typed outcome including close. Drop cannot run a fallible finalizer. Use part 0, Where targets may differ, for disposal and entry.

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
| `runtime/async/turns` | the loop of a thread: ready tasks, background tasks, when it sleeps, its end | |
| `runtime/async/inbox` | what arrives from other threads | |
| `runtime/async/poller` | descriptors, the wait of the system, idle time | |
| `runtime/async/times` | the heap of the times that are waited for | |
| `runtime/async/pool` | the threads for blocking work | |
| `runtime/async/wait` | what a native file can wait for | |
| `runtime/async/events` | native registrations | checked transfers |
| `runtime/async/start` | an entry from its call to the exit code | |
| `selection/exports`, `emit/module` | the functions in front of exported ones | |

An operation that waits and is not reached has no output.

## 2. The frame

At a possible Suspend use `frame(start)` from part 24, What lives across a suspension. Use `live(operation)` to size the common native storage, then the actual frame's live places to save owners, partial contents, supports, evaluated indices and current traversal positions. Retain independent progress for every active traversal. Restore outer before inner. Preserve stable addresses and the actual bindings of the waiting transfer. Part 3 keeps Rust-only addresses valid.

Use the operand id to locate Frame.outstanding in the native wait. Leave its body slot vacant. Frame.ready is the producer's item home, even for a constant. Neither is also live storage. Poll the pinned future through a wrapper that can resume the wait with its typed close branch. Use a typed producer. A single-value asynchronous traversal hands control back once per item so close can win at that turn. Only an explicit block item groups values. The first poll of a producer stops at Start or its gate before any user statement.

Use the crossing proof in shared part 9 §5 for every live grant. Store the actual backing, required parent rights and saved path for the reaching grant, including a reassigned holder or a view inside another value. Keep the reservation through callbacks and reentry. Pin storage for the whole stable interval if an address must survive. Otherwise project again from the retained owner and saved indices. Never repeat the index expression, a check, getter or transfer. The same evidence governs immediate delivery, delayed delivery, failure, loss and close. End a prepared input here if it never reached its recipient.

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

Emit one future body per Task. Its entry pins and polls on the owning loop at Call through ready waits to Pending or completion, including through closures and interfaces. Preserve early errors for a wait or background delivery. Closing a stored task discards a completed execution error. An unread success still runs its end. A failed end or pending close reaches the closer (shared part 9, immediate close). Ordinary passes a returned task through.

Only shared part 24, A task awaited at once, grants a direct await. Select the form once in `emit/frame/source`. Use the call and wait pair of `ReadyTasks.at(body, wait)`. With a grant, await the body in the parent where Call starts and deliver its exact outcome at Await. Neither the callee's contents nor containment alone grants this. Without the answer use the general case below, including a named delivery retained until a later wait.

Build `ready(program, selection.bodies)` once in Layout. Consult it on reached awaits only. A Rust parent resumes inline on `Poll::Ready`, so both immediate and nested grants apply, including `requiresInlineResume`. This is not a promise about other platforms. Store the exact delivery from `callee(inputs).await` in the selected Call result. Its whole temporary transfers carry that delivery by value. Infer their native type together. Do not construct a task, pin or separate outcome wrapper. At the selected Await match the delivery with the existing success, failure and close paths. The proof excludes an intervening close or other consumer. Keep the invocation and each input at their original step. Never select by a body number or by looking inside the callee.

For a general contained wait, use `pin!` in the caller under part 24 frame containment with the unique maker and frame body. Reserve one pinned Option per contained direct task in an async caller. At Call install the future and poll it with the parent wake and close path. Infer the local handle for every holder of the same task type. Reuse a completed delivery without repolling. A stored failure stays in the delivery until wait or disposal.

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

Background transfers the sole handle to this loop. End the result once. Deliver task or result-end failure via the thread listener and uncaught path of part 0, Results, outside the caller's catch.

## 4. Await

Use `match wait(task).await` with the exact delivery or close route. Immediate readiness enters the same edge without a synthetic Suspend. Record a paused frame only on Pending. A delivered result stays in the wait until the owning thread actually takes it. One event wins even when close and a wake are both queued.

| Operation | Delivery and Rust branch |
| --- | --- |
| Start, Yield | Request resumes at completed |
| Await | Value takes the answer at completed. Error takes it at failed. |
| Advance Produce with waits | Value restores the producer then the item at completed. Error consumes the request at failed. Exhausted consumes it at ended. |
| other Advance | direct branches only |
| any paused point | close selects the frame's closed start. No delivery runs. |

Transfer owned arguments into the frame. Keep references tied to all required backing. Reborrow a saved projection when a native reference cannot span the wait.

## 5. The loop of a thread

Pin the asynchronous program entry once in `run_task`. Pass only the pinned reference through startup and the event loop. Moving the whole future through every layer can exhaust the main stack in a debug build.

Each thread that runs tasks has one `Loop`. Its address is in a variable of the thread.

    struct Loop:   ready:       tasks that can go on, in their order
                   background:  the tasks that it owns
                   times:       a heap of the times that are waited for
                   poller:      descriptors, made at the first wait for one
                   inbox:       task ids awaiting delivery under the inbox lock
                   handlers:    timers and registrations with a function to call

- **One turn** steps one ready task or handles one answer from outside.
- **Sleeping.** If nothing is ready, the thread sleeps in `epoll_wait` until the earliest time. A descriptor is registered at its first wait. An `eventfd` lets another thread wake the loop, which writes to it after its entry is in the inbox. Without a wait for something outside the program opens nothing. On macOS use `kqueue`, a nonblocking wake pipe and the same ordering of registrations, generations and timeouts. Coalesce wake signals without losing an inbox entry.
- A pending operation can stay pending. Lack of a wake source does not supply a checked error or permit early exit.
- **Idle time.** `tsonic_runtime::wait::idle_time() -> std::time::Duration`
  returns the cumulative elapsed time spent in blocking waits since the
  current loop was installed. Count both descriptor waits and thread parks
  for timers and worker notifications. Exclude readiness probes, delivery
  and task execution. Outside a loop the result is zero. Read a baseline
  and subtract it from a later reading to measure one interval.
- The order in which two ready tasks go on is not specified, and a program must not rely on it.

Read part 24 `startsTask` and `uses(constants, externals)` for loop dependencies, including releases and indirect calls. Mark links needing the loop, including synchronous registrations declared by a Rustdoc line `/// tsonic:loop`. Static cells need no context. Host wrappers install or reuse the thread-local loop before activation. A missing host context cannot introduce a program failure.

In emit/adapters/entry.ts use this one answer from Layout.needsLoop
for the startup check on an exported call. A waiting body is already
a start in part 24. Use its waiting form only to choose the task
representation. A body failure and a missing host loop are separate
failure paths. Neither decides the other. Check a synchronous exported
thread launch with no task start and an async export in the command
tests. Preserve startup through a callback or release that can start work.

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

For a direct synchronous producer, part 24 Frames.traversal names the sole consuming loop for the entry being written. Use the supplied request. Pass the round to the producer as a borrowed generic FnMut. At Call store the arguments. Run no user code until Advance. Emit one body tree. Specialize the gates at Start and Yield and the nested loops selected below. Keep the same operations and checked exits.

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

Read part 24 §7 once per loop form. `Frames.walk(body, loop, running)` permits a consuming round without a pause. The sequence may come from a field or argument. Set running only in the run entry of the enclosing synchronous producer. In the request entry the same Yield pauses. A false answer uses Advance requests. Do not infer consumption from a call or a type.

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

For `findAll` keep the compiled pattern, the retained source and the next byte position. Match on demand. After an empty match advance by one Unicode scalar or stop at the end. Neither source needs a future or an item slot.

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

Use part 6's panic guard and provider loans. Close a native future or iterator by dropping it in place under the guard. This is infallible. Use the provider’s immediate close operation first where it has other work or an error to deliver. Include unopened producers. Capture a provider error's text only on delivery under part 0, Foreign results.

| `tsonic_runtime::wait` | What it does |
| --- | --- |
| `readable(descriptor)?`, `writable(descriptor)?` | ends when `read` or `write` would not wait, and also when the other side has closed or there is an error, which the next call then reports |
| `interrupt(descriptor)?` | Detaches both keys immediately and wakes the old registrations on the next turn. A waiter checks its state again. Old dispatch or cancellation cannot remove a replacement. |
| `sleep(duration)?` | ends after this time |
| `work(f)?` | runs `f` on a thread of the pool and gives its result. `f` and the result are `Send`, which Rust checks. |
| `answer::<T>()?` | a `Sender<T>` for another thread and a future for its value. A sender that goes away gives the error `The operation ended without a result`. |
| `Signal::new()?`, `signal.wait()`, `signal.wake()` | one local waiter, with a task number instead of an external wake token |
| `timer(duration, handler)?`, `timer.refresh(duration)`, `timer.cancel()` | calls a handler on this thread, without a task. The handler gives the time until its next call, or `None`. |
| `finish(future)?` | runs the loop until this future has ended, for programs that are written by hand |

- Inside an activation every native registration uses the installed loop.
- **The rest is written in Tsonic.** A socket needs a few native functions that do not wait, and `readable`.
- Native-only `watch(fd: RawFd, writable: bool, handler)?` registers a local
  `FnMut() -> Result<bool, Failure> + 'static`. True keeps the watch.
  False or an error removes it. Dropping a handle leaves the watch
  active. Before closing or replacing the fd, cancel the watch, drop
  the readiness future or call `interrupt(fd)` for both directions.
  This also applies to unpolled futures and implicit owner destruction.
  Expose a fallible deregistration through the provider's explicit close
  contract. A Drop path cannot report this failure. Raw numbers cannot prove ownership.
  A wait borrows the descriptor. On Linux one epoll entry per descriptor
  combines both directions. Use one-shot interests, rearm by modifying
  the entry and add it when absent. A completed last waiter leaves the
  entry disarmed until reuse or close. The loop wakeup stays persistent.
  Modify the mask and generation when a second
  direction joins or leaves. Queue a second ready generation if both fire.
  On macOS use separate kqueue filters on the original descriptor.
  Before closing, cancel the watches or call `interrupt(fd)` to detach both
  directions and queue their handlers. The kernel and queue carry generation
  numbers. Stale notifications cannot call or detach a replacement handler.
  Readiness futures use this same table and cancel when dropped.
  A descriptor does not extend a completed main without background work.
- **A descriptor** has at most one wait for reading and one for writing. A second one is an error. The future takes its registration back when it is dropped.
`wait::timer` takes a `std::time::Duration` and a thread-local
`FnMut() -> Result<Option<Duration>, Failure> + 'static`. It returns
`Result<wait::Timer, Failure>`. Both `refresh(&self, delay: Duration)`
and `cancel(&self)` return unit. A handler error ends the registration
and reaches the loop unchanged. The future returned by `sleep` has
output `Result<(), Failure>`.

Generated native files can use `program_timer(duration, handler) -> Timer`
under this entry guarantee. Handwritten hosts use the fallible form.
For a one-shot host activity use `program_activity(handler) -> Timer`
with `FnMut() -> Result<(), Failure> + 'static`. The next timer turn
runs it once. Success keeps its captures without a deadline until
cancellation or shutdown. Failure retires it. Refresh has no effect.
Use `program_turn(handler) -> Timer` with the same signature for a dormant
one-shot callback. The first refresh schedules it. Further refreshes do
nothing. Remove it before invocation or immediately on cancellation.
Timer equality compares the loop identity and registration number.
Dropping the handle leaves the registration alive. Cancellation wins
over refresh, and a refresh inside a call overrides its next delay.
A zero delay schedules the next available timer turn. Immediates and
microtasks use this same mechanism. Neither registrations nor ref/unref
affect entry liveness. The checked background obligations determine it.
Use section 11 for shutdown. Native registrations grant no right to retain a Tsonic callback.

- A cloned `Signal` shares one pending notification. A wake before
  the wait is retained, and multiple outstanding wakes coalesce.
  Dropping a pending wait releases the slot. A concurrent second wait
  or use on another loop follows the declared provider failure.
- An owned handler releases once on its registration thread after its last call has returned. Permit a fallible end only with an explicit provider error path.
- `work(f)?` checks the loop and reports failure to start a first worker
  before returning a future. Its output is exactly the return type of
  `f`, including an I/O result. A later thread creation failure leaves
  the job with the existing workers. The pool never joins on loop exit.
- `answer::<T>()?` returns a consuming `Sender::send(self, value: T)`
  and a future with output `Result<T, Failure>`. Both paths use one
  result slot. Waking a waiter and dropping a discarded result happen
  after unlocking the slot.
- The worker pool uses up to four threads. A detached job owns its late result only if disposal is permitted on that thread.
- **State of a library** is a `thread_local!` or a `static` of its native file, as in every crate. If it has to be released before the loop ends, because it owns function values of the program, the file registers `wait::at_end(f)`. These functions run at the end of the loop, the last one first.
- **Crates with a runtime of their own.** `tokio` and what is built on it want their own loop in the thread, and their futures panic without it. A native file can run such a crate on a thread of its own and send results with `answer`. Our libraries use crates that work without a loop, or the calls of the system ([libraries](https://github.com/tsoniclang/tsonic-rust/blob/f08d74041fb55b58f2c356b8330fe6b06093245b/docs/libraries.md)).

The result cell has one owner at a time. Take a completed value on the loop or relinquish the registration on close. A racing sender cannot resume a consumed frame. Route late values to their owning thread for one end, or end a transferable value once on the worker. A late error has no awaiting caller. A binding unable to meet this contract is refused at its use.

A sender never has a pointer to a frame.

## 10. Threads

Use the checked transfer rights and part 24 payload crossing. Check Rust Send, Sync and lifetimes independently. Create the worker's task on that worker. Keep frames pinned to their own loop. Never assert Send for arbitrary raw pointers.

## 11. An entry that waits

Call main once on the first thread through `start::run` or `start::run_task`. Await any returned task. For library wrappers see part 1.

Apply part 0, Where targets may differ and Results. Drain after success or an accepted failure. On the first unhandled main, task or end error close pending main and remaining tasks. No later acceptance cancels shutdown. End remaining handlers. Repeat that policy for new work from any end until both sets are empty. Retire one registration at a time. Service work started by its end before retiring the next. Keep the uncaught hook until other work ends. Keep services live throughout. Explicit exit bypasses this loop.

For an owned entry or one whose loans end on the first poll, check the host loop before transferring inputs. Export the started Task as a native handle. The host can explicitly close it and receive its failure.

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
| a host entry installs the loop before callbacks | programs, loops |
| a panic crossing the provider guard on the entry thread, a second thread, a pool worker and a native future poll. In each case check the panic site and process abort in dev and both release profiles | programs: `panic` |
| waits for a pipe, a closed one, a number of a descriptor that is used again, 200 distinct worker results claimed in reverse order, work that is closed while it runs, handlers that fail, end themselves or are cancelled in a call | runtime: `turns`, `wait` |
| `wake` from 4 threads racing a close and after it. No poll after the one close. Use the thread checker | runtime: `task` |
| idle time | runtime: `poller` |
| items of a sequence, 12 nested awaits, start and close, bytes for each waiting task | cost |

## 13. Binding one Rust future to the common loop

For a selected executor as defined in part 7 §10, emit a private
`tsonic_driver` module in the root. The common loop owns all queue,
ticket, liveness, wait and shutdown decisions of §5. During comparison
keep the existing native loop intact. Never dispatch one frame to both.
Use the five private paths in the selection and their shared body
failure bits. Use the actual port and two callback types of that
plan. No operation or type is identified by a source spelling.

- Obtain the port on the owner. Pin one owned future once. Keep the
  frame and its typed success consumer together in an owner-local
  slot. Resume and end are the ordinary stored arrows of part 4 §6
  for this plan. Register them with the main and independent flags.
  Enter queues the frame and returns its ticket before its first turn.
  Install the waker at that point. Retain the slot until registration
  succeeds. On setup failure close a remaining frame once, with a
  failing end taking precedence. Never poll a completed frame again.
- A normal turn takes the frame out before polling. Pending restores
  it and returns false. On delivery transfer the value to its typed
  consumer and return true. A consumer with no use for a value calls
  its checked end. Return execution or delivery failure to the common
  loop. Keep no borrow of the slot across a call or release.
- Stop uses the same ticket. The common loop serializes stop with
  resume. End takes any remaining frame and uses §6 with its value
  release operation once. After completion or failure the slot is
  empty. A second end does no work. No frame or owner-local completion
  state belongs to the wake right.
- Use std::task::Wake with only the selected port and the ticket. Post
  directly from either wake method. Rust must establish Send and Sync.
  Part 9 makes loss of the only wake fatal. If the checked post call
  returns an error terminate on that thread with an explanation.
  For this path and the declared failure.damaged operation use one
  printer for a best-effort diagnostic to standard error followed by
  abort. No unwind, language handler or retry of the post.
- Call the selected run() with no argument. The common loop owns
  listener registration, the task bit, acceptance, the full report and
  normal exit. It returns the program status or delivers an unaccepted
  failure through the ordinary failure exit after shutdown.

Record names and call forms in tree/item.ts and tree/tree.ts. Select
them in project/emission.ts. Print the module in printer/frame.ts
through printer/module.ts. Use emit/adapters/runtime.ts and
printer/runtime.ts for the damaged operation. Check selected private
calls and unchanged exports in test/command/host-graph.test.mjs. Check
a completed delivery, a pending wake, stop while waiting, a late post,
an escaping failure and one failing end with an isolated owner before
replacing the native loop.

## 14. Program entry on the common loop

In an installed executable with a selected driver of §13 use the generated
owner for main. A library export has its caller's lifetime instead.
Use the checked entry and its call form of §11. A main future is the
frame itself. A function returning a task starts it once on the owner,
then waits for its delivery. A synchronous body runs once on the first
turn. Wrap its success and optional failure in the same delivery. For
all three, enter one main frame with its unit result end and then run
the selected loop. No call to the native event loop on this path.

The common loop owns listeners, classification, acceptance and the
decision to continue. Write the final unaccepted report once to
standard error using Display. Return the status from the loop.
A failure starting or running it or
ending an executor slot goes to that sink and exits with status 1.
Retire the slot scope even on a failed start. Never hold a borrow of
that scope across a callback. See part 6B §8.

Use printer/module.ts for selecting the start form, printer/frame.ts
for the owner, printer/writer.ts for the root context. Check that an
installed main enters and runs through the selected ids. Execute a
synchronous and an asynchronous success and an unhandled failure,
including the final status and one diagnostic, in isolated processes.

## 15. Stored task and same-executor suspension

Use Pin::as_mut(&mut future) at the initial poll as at resume.
This borrows the pinned future alone. The installed suspension
check locates that poll before admission to the executor.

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

Read task.suspend by checked runtime role. Require the selected
current, subscribe and cancel entries in part 7 §10. Construct a typed
Deliver closure over the result slot. On the owner, obtain current
before registration. Use the port and current frame ticket for the
initial wake right when present. Transfer the supplied register and
detach closures to subscribe with None for a missing question or
Some of the original predicate. A failed registration propagates its
failure and publishes no task. A successful registration returns its
subscription ticket to the task. An await can supply a later waker.
The delivery moves the original optional error into the outcome.
Only common owns registration order, the first signal, retirement,
detach, the live question and the handling of a late signal. Pass
the subscription ticket alone to cancel. Timer, microtask and uncaught
are ordinary common operations in this installation.

Use tree/item.ts and project/emission.ts for the selected entries and
arrow paths. In layout/environment.ts and layout/layout.ts select the
application representation before emitting types. Use emit/module.ts,
emit/types/struct.ts and emit/types/typing.ts for all modules, including
task fields. In emit/adapters/runtime.ts and printer/runtime.ts use the
two checked task roles. In printer/frame.ts print the owner-local
task and completion with the selected driver in its safe module.
In printer/code.ts start stored tasks on that same owner. Keep no
second scheduler, clock, ready queue or background registry.

Check both overloads, the selected private entries and the generated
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

Use part 6 of the shared design for invocation and part 9 for transfer. In layout and tree keep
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

In emit/adapters/runtime and printer/runtime use the checked runtime roles. Both starts take the one
nullary job at input zero. Preserve its failure bit and the result end operation, including for unit. A
refused start takes back and ends the unstarted job once before raising the start error subject to
cleanup. Convert the OS message to runtime Text at this boundary and retain the source site. Never retry.
Keep invocation, release and wake outside locks.

* thread.spawn uses std::thread::Builder and a shared locked optional
  job so a refused spawn can recover it. The worker takes it once.
  thread.handle owns the JoinHandle of a Result carrying the original
  Failure or a runtime Owned result. Dropping the handle detaches.
  Owned releases an unclaimed result on either side of completion.
  thread.join consumes the handle without an executor. Only a successful
  join can transfer the unique Owned result into the caller's checked
  result slot. This is the sole transfer at this boundary. Native panic
  stays a panic.
* task.spawn uses §9 submit and the §13 join frame in printer/frame.
  Keep the private current and worker paths and failure bits in
  project/emission and tree/item. The worker takes the queued job under
  the cell lock. Publish its complete answer before taking the wake
  right. On a pending poll obtain the current ticket, install the wake
  right and mark the running frame through worker after unlocking.
  Never block the owner waiting for that thread. Closing or adapter
  failure retires the cell and withdraws the right together. Release
  an unstarted job or completed result on the owner. The running worker
  ends a late value once. Discard unobserved errors. Stale posts cannot
  resume a retired frame.

Check transfers, preparation failure and the end of remaining captures.
Exercise dedicated and pooled success, unit, failure and abandonment.
In test/command/host-graph.test.mjs keep the worker and suspension
sources separate. Check the two private entries in their poll order,
including propagation according to the selected return types.
