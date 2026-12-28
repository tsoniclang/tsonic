# 5. Tasks, sequences and threads

[Shared part 0](https://github.com/tsoniclang/tsonic/blob/checked-program/spec/current/lld/00-core-and-program.md) defines meaning. [Shared part 24](https://github.com/tsoniclang/tsonic/blob/checked-program/spec/current/lld/24-native-targets.md) supplies target queries.

Frame layout, scheduling and thread coordination for shared part 0, The complete way out.

Each async body or generator has a frame. An outstanding task can be closed even if never awaited. The recorded Mojo 1.3.0 [P34 probes](https://github.com/tsoniclang/tsonic-mojo/blob/f91e8c3756b46a9af58c46ecdcc1ee8b7260f6f2/docs/design/measurements.md) did not establish disposal of an unawaited coroutine with owned inputs. Some nested awaits also failed to build. Use the single implementation below. See [the upgrade criteria](../HLD.md#when-to-use-mojos-native-async).

A background transfer and a discarded owner have different checked outcomes. For `const t=start(); return` close a pending t at the end. A background `start()` belongs to the loop. Do not turn one into the other to fit a native convention.

## 1. Files

The shared verifier supplies `reached` separately from `completes`. Only reached suspensions are numbered. An unreached operation adds no frame storage, loop registration or background work. A reached call without a return still runs.

Enumerate selected executable work with nextReached. Keep structural walks separate. Assign a point number only to a reached Start, Await, Yield or waiting Produce with a possible suspension. Do not stop a scan of all written operations at an unreachable sibling.

| File | Owns | Excludes |
| --- | --- | --- |
| `selection/frames` | the name and the number of each frame: of a body that waits or yields, and of an external function that gives a task | the frames |
| `emit/slots/point` | the points of a body in their order, and which blocks and operations contain some | the statements |
| `emit/slots/mention` | where a body uses each slot, before or behind a point | |
| `emit/slots/home` | what stores each slot: a variable, a `Space`, a `Keep`, a field of the frame | when it is filled |
| `emit/control/resume` | the way back to a point: groups of statements and their tests | |
| `emit/control/suspend` | `Start`, `Await`, `Yield`, `Advance` and `Background` | |
| `emit/slots/field` | the names, types and first values of the fields of a frame | what is a field |
| `emit/types/activation` | the struct of a frame, its `step`, and the function of the source that makes it | the body |
| `emit/types/sequence` | the struct of `Sequence<T>` with a branch for each generator and one for runtime matches when the item is a `Match`, plus the demanded native source | |
| `emit/values/guard` | the statements around the body of a `try` with a finalizer | the finalizer |
| `emit/control/finalizer` | the ways that lead through a finalizer, and how each goes on behind it | |
| `emit/types/frames` | the module `tsonic_frames` with `stepframes`, `closeframes` and `newloop` | |
| `runtime/async/producer` | one native sequence frame with its source and typed step | |
| `runtime/async/frame` | `Base`, `Keep`, one step and the close of a frame, `Task`, `AsyncSequence` | |
| `runtime/async/callback` | the end of a callback and the owning block of a typed call | the meaning of a call |
| `runtime/async/events` | the two hooks of the first thread, their delivery and immediate exit | lists of listeners |
| `runtime/async/loop` | ready queue, places and tokens, timers, delivery, loop state and shutdown | stepping a frame |
| `runtime/async/inbox` | `Token`, `Letter`, the shared inbox, its lock and wake descriptor | delivery on the receiving loop |
| `runtime/async/poller` | the kernel interface, descriptor watches, the deadline and optional idle time | delivery to a handler |
| `runtime/async/epoll`, `runtime/async/kqueue` | registration and wake semantics at the shared Rust boundary | scheduling |
| `runtime/async/pool` | the threads for `loop.work` | |
| `runtime/async/task` | `Pending`, `Sender`, `Signal` and `Work` for native code | |
| `project/start` | the start of the program | |

## 2. The frame

Each body that waits or yields has a frame and a function that performs one step. This example takes an owned string. The default `drop` suffices for a string result.

    struct load_frame(Suspended):
        var base: Base[String]           # number, state, what it waits for, who waits for it, the error, the result or the item
        var name: Keep[String]           # inputs and slots that live across a point
        var tx: Keep[Tx]
        def step(mut self, mut loop: Loop) raises Failure -> Step: return load_step(self, loop)

    def load_step(mut frame: load_frame, mut loop: Loop) raises Failure -> Step: …

    def load(mut loop: Loop, var name: String) -> Task[String]:
        var at = makeframe(load_frame(base=Base[String](), name=Keep[String](), tx=Keep[Tx]()), 4)
        placeat[load_frame](at).name.fill(name^)
        runframe[load_frame](at, loop)
        return Task[String](at)

- **A fixed frame.** For tasks admitted separately by the common executor use the fixed typed owner of [lowering §34.8](../lowering.md#348-mixed-producers-and-weak-only-library-layouts). For the direct caller form read shared Frames once for the program. Ask inside at the actual call in the caller body. For a positive answer supply the selected maker with one stable uninitialized cell of the exact frame type. Keep it in the caller frame when it must survive a pause, otherwise in a local. Never move, overwrite or reuse it while the old handle or a dependent address can still be used. Give each local cell an explicit last use on every native return and failure. A single enclosing finally consumes the empty storage shells. The handle still owns the actual end. A field already lasts with the enclosing frame. The native call takes a trailing optional address, absent at independent and public calls. Pass it to makeframe. One constructor and one freeframe serve both forms. End in either place, free only an independent block. A background call, a recursive containment cycle and a task spanning another wait cannot take this grant. Do not compute containment here. Keep the storage kind in the frame header and return only independent storage to the allocator. Read the supplied frame body and recursion group. A known maker and frame body permit a direct end independently of placement. Start a Task inside the call. For sequences save inputs at Start. Ordinary functions and constructors have no frame.
- **Field selection.** Read `frame(start)` only for a possible Suspend. Lay out the union of storage needed across points. Save that point's live places and remaining parts, supports, indices, cursor, persistent flags and bound waiting transfer. Honor stableAddress and pin any additional backing a native pointer needs. Keep outstanding and ready separately from Frame.live. The body can still use ordinary locals within a step.
- Apply shared part 0, Suspension, equally to named, reassigned, temporary and loop loans. For `use(rows()[at],await step())` save the backing, rights and evaluated index. Pin or reproject with the same authority, parents first, without repeating any effect or check. Keep support through the last use or end on immediate or delayed delivery, failure, loss and close.
- A saved function descriptor retains its environment by the native convention in [part 4 §6](04-functions.md#6-function-values).
- Reserve `base`, `step`, `drop` and `self` before naming frame fields. Each field is also an input to the fieldwise initializer. Mojo 1.3 treats `self` as its receiver even in backticks. A slot with a reserved name gets a free numbered name at construction and keeps it in every step.
- **Storage.** `Keep` holds a whole optional value. Its final native destruction may see only automatic residue. Take any precisely timed owner before that. A `Space` uses the supplied actions, flags and live parts and has no implicit end. Do not transfer a live cell when initializing the frame. Build the empty frame first. An unread delivery remains with the outstanding request. The ready home at Yield has a single occupancy.

- A frame field can be live at one pause and dead at the next. On actual suspension relinquish whole automatic Storage absent from this start, retaining live backing and indices. Use the pending transfer to distinguish starts inside a finalizer. On immediate delivery do no such work.
- The logical obligation and physical occupancy can differ after a pause. For whole automatic storage in a field or local shared across entry groups, use Keep even under a checked flag. A subsequent plain end empties any residue and tolerates an empty home. Never take an empty payload. Holes and planned cleanup still need their exact actions.
- `step` is generic in nothing. It gives `stepwaits`, `stepitem` or `stepends`, and an error by `raises`.
- Use only the origins of stored fields for each frame and unopened record ([lowering §6](../lowering.md#6-origins-of-stored-fields-5)), as for the environment of an arrow ([part 4](04-functions.md#6-function-values)). Both `step` and `drop` use the same frame with wildcard origins through `placeas` before handing anything to an external function. In particular, the responsible end takes an unreceived result or item through this view so that its nested origins match the release function. The frame stays in place. A frame without origin parameters needs no conversion.

**Points.** Number the checked points of Start, Await, Yield and waiting Advance in emission order. A point identifies a request. Its deliveries identify existing edge starts. The point number is neither a route nor a source operation to run again. Preserve point, waiting context and closing identity separately wherever they can differ.

For `try { return make() } finally { await tick() }` assume make is synchronous and there was no earlier wait in the protected body. Move its owned result into `frame.pending.fill(value^)` on the return path, saving that local continuation and its bound links. A failed make saves its error instead. Run tick once. At a real pause retain those bindings and the outstanding request. Never key the entry by all ancestor reasons.

- On delivery restore the binding before following the selected existing edge. An immediate answer takes the same edge without the Suspend changes. Success takes the finalizer's one normal exit, restores the parent on ResumeWaiting and runs the saved route. Only its matching return takes `frame.pending.take()` for delivery.
- A failed delivery that escapes displaces that pending return. Consume it at Lose and continue with the action's own failure answer if necessary. A local catch that handles the delivery error preserves the waiting transfer.
- If close wins use frame.close. Perform only its actions, including any Lose. While closing there is no new pause. A jump can leave closing at the given arrival.

**The way back.** Mojo has no `goto`, so a step begins at the top and skips to its place. The written loops and branches stay. In a block with points the statements between two points are one group:

    # for (let i = 0; i < n; i += 1) { check(i); yield text(i); }
    var resume = frame.base.head.state
    while True:
        if resume == 0:
            if not (frame.i.at() < frame.n.at()): break
            check(frame.i.at())
            frame.base.value.fill(text(frame.i.at()))
            frame.base.head.state = 1
            return stepitem
        if resume == 1:
            if frame.base.head.closing: return close_at_1(frame, loop)
            resume = 0
        frame.i.at() += 1

- A group before a point has the test `resume == 0`. The last group of a block has no entry test. Reset the local `resume` for later groups and for the next round of a loop. Omit the store where no path from it reaches a test of the number. Use the existing point ranges and completion of the enclosing blocks. A point in the other arm of a branch cannot follow this one. A handler or finalizer can run even when an arm leaves early.
- A branch with points computes its test before it, into a variable that is `False` first. It is taken if the test is true or if `resume` is one of its points: `if test or (2 <= resume and resume <= 3)`.
- An operation with points that is followed by another point is skipped if `resume` is larger than its last one.
- A local can cross the boundary of a generated group without living through a wait. Compare the first declaration with each use projected into its native block. If a group test would hide the declaration, declare empty local storage on entry to that block, before its groups. Use the same Keep or Space rule as part 3 §7. Keep the write in its group. For example, a sequence created before a waiting loop moves into the request on the first visit. Its local never has to survive that request. Only the shared frame answer and stable native backing require fields.
- A `try` is entered again. The `try` around a group ([part 3](03-loans-and-releases.md#7-releases)) ends with the group.
- A handler with points stands behind its `try`: the `except` keeps the error and sets a variable, and the block behind it is taken like a branch.
- A step of a loop that contains a point is written once, behind an inner loop with one round for the body. A `continue` leaves the inner loop. Enter this round if `resume` is smaller than the first point of the step. The round has its own groups. Start the first group of the step **after** the round. Otherwise its test for zero hides the way back to a point in the body.

**After the end.** A step returns `stepends` or fails. For a suspended task, `runframe` sets `head.ended` and `closeframe` skips the step of an ended frame. For a sequence, `nextitem` and `nextitemlooped` consume the frame on end or failure. The local `resume` only directs the current step.

**Check while writing.** `emit/control/resume` writes the equality test of each entry with its own number. These numbers must increase in the order written. Keep the last entry written at the start of each group. A test for zero must enclose no new entry. A test for an upper bound must admit the last entry inside it. Violation of either rule is a compiler error.

For the generator in P11, compare `tasks/P11_s2b` and `tasks/P11_s2d` with the [probe commands](https://github.com/tsoniclang/tsonic-mojo/blob/f91e8c3756b46a9af58c46ecdcc1ee8b7260f6f2/docs/design/measurements.md). Each run sums the same values.

| ns for each round, 200 million rounds | |
| --- | ---: |
| plain loop without a generator | 0.64 |
| iterator written by hand | 0.67 |
| written loops with skipping, inlined | 0.83 |
| one loop over states | 1.17 |

Keep structured loops and a resume number. This exposes the loop to native optimization while retaining the exact request boundary. A central dispatch loop over every source operation would also tax runs with no real pause. No second native coroutine path. Historical P11 numbers describe that probe only.

## 3. Tasks and frames by number

A task makes progress without being awaited. In this example A must go on although `main` waits for B:

    const a = signalAfterTimer(event);       // awaits a timer, then signals
    await waitFor(event);                    // B
    await move(a);

Task[T] holds the fixed frame address. Transfer the handle, never the frame. Only independent frames can escape. In this example A has to progress while main waits for B, so it has independent storage.

The loop dispatches by frame number. Mojo refuses the address of a function in a cycle ([part 4](04-functions.md#6-function-values)). The generated module `tsonic_frames` emits a branch for each frame that needs the loop, including native answers. Synchronous generators that need no loop have their own dispatch in section 7.

    def stepframes(at: Address, mut loop: Loop):
        if headat(at).number == 4:
            runframe[load_frame](at, loop)
            return
        …
    def closeframes(at: Address, mut loop: Loop) raises Failure: …
    def newloop() -> Loop: return Loop(stepframes, closeframes)

A program with native callback inputs also has `newloop`, even without frames. It constructs the typed table of [part 4](04-functions.md#6-function-values) in the loop's constant storage, before any program code runs. The addresses of the ordinary call and release operations come from the selected function types. No loan of the table lasts across a callback. The table lives until all handlers and library states have ended. There is no table, storage slot or extra lookup in a program without native callbacks.

With frames or a callback table, `start.mojo` constructs its loop with `newloop`. Otherwise it uses `Loop()` if the entry requires a loop. A native caller of an exported function follows the same rule.

**An external function that gives a task** returns a `Pending[T]` ([section 9](#9-results-from-other-threads)). The call makes a task of it: `answers(number, sleep(loop, ms), loop, place)`. Its frame `Answer[T]` is written in the runtime and has a number of its own for each function.

### Background calls

Only Background transfers the handle to the loop. Emit `background(task^.leave(), loop)` there. End a named owner on its own route.

Each background frame belongs to the loop, including completed frames. Detach before delivery or end. Keep obligations even with an empty ready queue. Route failures of the task or its result end by shared part 0, Results (Background). See §11 for shutdown.

## 4. Await

Use the common frame entry. Await transfers its operand into the single native holding. The immediate path and resumed path take the same delivery edge. A pending answer remains owned there until taken. Example of the point inside a structured step, with saved fields and Start actions omitted for clarity

    if resume == 0:
        frame.base.head.inner = task^.leave()
        if waits(frame.base.head, 2): return stepwaits
    elif frame.base.head.closing:
        return close_at_2(frame, loop)
    resume = 0
    var text = received[String](frame.base.head, loop)

- Enter `waits` only on the initial test for a pause. Apply Suspend changes only on the pending path. A queued resumption skips the handoff. On a completed task continue inline, including in a loop of ready tasks.
- `received` takes the holding once, transfers the value or the original error and consumes its frame. Deliver Value to completed or Error to failed. Store an error that arrives before its await. Never consume it merely to record notification.
- Queue a waiting frame for a later turn when the task finishes. This bounds native stack use across a long chain.

A task can wait for another frame, a same-thread signal, a timer, descriptor readiness or a result from another thread. Only senders use the inbox.

## 5. The loop of a thread

Each thread that runs async code has one `Loop`. When nothing can go on, the thread sleeps.

    struct Loop:   step, close: the functions for a frame by its number
                   ready:   the frames that can go on, in their order
                   places:  wait slots, including their turn numbers, waiting frames and handlers
                   inbox:   outcomes in the order in which they arrive, with one lock
                   times:   a heap of the times that are waited for
                   made:    constants and states of libraries by their number, made at their first use
    struct Token:  slot, turn

- **One turn** ends detached handlers, then resumes one queued frame if available. Otherwise it delivers one answer, collecting another batch if needed. If no answer or counted wait remains, it returns `False`.
- **An entry** in the inbox is a token with a result, an error, or only a sign. The loop takes all entries out in one step of the lock, and handles them in the order in which they arrived.
- **A token** names a loop, slot and turn. It can accept one answer while the wait is open. Detach before calling user cleanup. A duplicate or stale delivery ends its own payload only. On retirement advance the turn. Before it would wrap, retire the slot permanently for this loop. Widening alone cannot prove freshness. Never reuse an exhausted identity. Signal identity compares slot and turn only within one loop.
- For `await read()` a failed descriptor rearm cannot leave an unreachable waiter. Detach that registration and deliver a native failure to the ordinary error path. A late notification cannot complete a subsequent registration.
- **A same-thread sender** posts like any other sender. `Signal.wake` uses the local `woken` list. Neither resumes the waiter inline.
- **Loop parameter.** Part 1 §3 determines the native calling convention for loop use.
- **An exported function** that needs the loop has it as a visible first input: `def load(mut loop: Loop, name: String)`. Code of Mojo makes a loop for its thread with `newloop` and passes it. So such a function cannot be called without one.
- **Idle time** belongs to the poller of one loop. Native files import `measureidle(mut loop: Loop)` and `idletime(loop: Loop) -> UInt64` from `tsonic_runtime.poller`. The first call of `measureidle` starts the count at zero. Repeating it keeps the count. Before that call `idletime` returns zero and the poller tests just the flag. Count monotonic nanoseconds around a kernel wait with a positive timeout or no deadline. Exclude a zero timeout, delivery, callbacks and time spent running tasks.
- **Sleeping** is in [section 9](#9-results-from-other-threads). The sender rings the system bell after posting its entry under the inbox mutex. This preserves a wake that precedes sleep.
- **Cross-thread state.** The inbox and pool shares use raw addresses. Each lock and condition has its own block. Only the protected queue is borrowed for mutation. Passing the whole pool as `mut self` would permit an optimized build to write an old copy over concurrent changes to the lock and owner count.

**When the loop may sleep.** Track outstanding sender waits, descriptors, timers and scheduled handlers. Block on the poller when idle. Absence of a wake source does not complete a wait, cancel a background task or create a language fault.

**Shutdown.** See [section 11](#11-an-entry-that-waits) for the order. `InboxShare.close` marks the inbox closed and takes all entries under one lock. End values after unlocking. States and constants use separate construction lists and one address table.

## 6. Closing

Use `Frame.close` on the owning thread. Close and resume are mutually exclusive. Remove the frame from the queue and disconnect its waiter token before running user cleanup. Detachment alone consumes no request, item or answer.

| Native state | Entry and first action |
| --- | --- |
| Before first request | Start.closed ends held inputs. No body statement has run. |
| Pending Await or waiting Produce, including an unread answer | At closed the first RunEnd uses Frame.outstanding. Its operand id names the native holding. The body slot is vacant. Take that holding once. End the request with its unread answer. No delivery edge runs. |
| Yield with item duty | First RunEnd uses IfReady. Test and clear occupancy of Frame.ready before ending the item. A claimed item skips the end. |
| Yield without item duty | No item end. Follow the actual route. |
| Ended | No closed start to run again. Dispose any still-owned task answer once. An ended producer is inert. |

**A deep chain.** Drive RunEnd iteratively. Save the parent action and its links before descending to the held frame. Return from the child with success or the error. Follow then or the parent's FailedEnd for this action. Never run a second automatic disposal on the way back. Reuse the frame links for this stack. For a provider detach its token and end its holding once. A late value is ended once on the appropriate thread (§9).

**An end that fails.** Feed the error into FailedEnd with closing active, never the operation's failed edge. Retain the bound links and follow remaining work through `arrival`. A clean close has no synthetic exception. For `try { yield x } finally { finish() }`, if the unclaimed x and finish both fail, report the latter. A producer close error also wins over an escaping loop body error on Mojo. Deliver Exhausted to a still-open requester even when the closer receives an error. A closing requester has already detached.

## 7. Sequences

### Consuming a synchronous sequence

Use shared part 24, What lives across a suspension. At each reached Produce ask `Frames.walk(body, loop, running)`. Only a synchronous producer's run entry sets running. Use run on a positive answer for unopened program inputs if the visitor can capture its locals. Check every outer binding the visitor uses. Mojo cannot capture storage with a wildcard origin, including a function parameter, or take an uninitialized outer return variable. Omit wildcard inputs from the visitor's `imm` list. Listing an unused input would capture it too. Use requests when the visitor needs such storage, on a negative answer, for a started handle or a request-only provider. Read the handle state once. Never restart a sequence.

Keep one owner and one set of inputs. Evaluate the call and transfer inputs at its checked position. Reach Start, doing no work beyond that gate. A close before the first request follows Start.closed. Only at Advance may a consumer start running the producer. Use the same verified blocks and exits for both entries. Generate only entries that selected uses and the public boundary can require.

- With a positive `Stays.inside(program, call)` a fixed-size input record may stay in the caller through its actual end, even in a recursive run. Use independent storage for an escaping record. If a visitor would have to capture an outer stack cell with wildcard origins, keep the loop in the caller and use requests. For a producer offering run, state zero of Head identifies the input record. It holds only the capture, arguments and an optional address for request storage from §2. It embeds no child frame. Use makerOf and frameBody for the known creator. Storage grants neither transfer nor a proof of state. Take the record once at run, first request or early close. The last two enter the request frame at Start with its entry origins and follow the request or closed edge. Only that frame can have a positive state on handoff.
- With `Frames.traversal(body, call, running)` pass the actual round as a typed function parameter. Use the same running bit as for walk. A recursive run can have this answer without frame containment. Keep the inputs under the rule above. Never use traversal as a storage grant. No run-time choice of producer or round belongs in the item loop. Adding another maker of the same sequence type cannot change that. For a request keep the frame placement of §2.
- For a handle in a field, a parameter or a choice, dispatch to the unopened producer once per traversal. Pass the callback as a thin function with the context of part 3 §5. This boundary carries the loop, the item by ownership and a Boolean answer. It carries neither the caller’s exception nor its return type. Do not allocate a closure or an item box. A sequence with an indirect consumer implements Walking with its item type. The runtime lends the visitor to the consuming method for that call only. The method selects run by state zero and producer number. For any remaining handle, repeatedly use the existing next and release methods. Take each item once and set the same stop bit before release.
- A step that lends its frame to a synchronous consumer keeps one address for that step if the frame carries wildcard origins. Mojo cannot capture such a frame in a closure. Take its stable address at entry and recover the same typed place with `placeat` throughout the step. The consumer returns before the next suspension. It neither copies the frame nor extends the loan. Check `concurrency/async/generators:every-form`, where a loop updates a sum in the caller after an asynchronous loop.
- At Yield, deliver the prepared item once. The consumer runs the checked item bindings, body and step, including all local cleanup. True continues at Yield.completed. False takes Yield.closed. Normal producer completion takes Advance.ended. A failure of production takes Advance.failed. A failure during close belongs to the corresponding producer end.
- Only `Frames.relay(body, loop)` names unchanged forwarding. In run, pass the very same consumer through each such producer, even in a recursive call. Each run takes the loop and the same mutable stop bit on a relay. The visitor takes the loop and the item. Set the stop bit on False before following Yield.closed, so a failing close remains distinct from a failing Advance even across recursive calls. Take the identified Yield.closed at each level. Deliver an inner failed end to its checked route. For `yield x + 1` emit the intervening round. Request entry always suspends at Yield.

For `for (const i of numbers(n)) { if (i == stop) return sum; sum += i; }` the round has this shape.

    def visit(mut current: Loop, var i: Int32) {imm stop, mut} -> Bool:
        if i == stop:
            saved = sum
            route = 1
            return False
        sum += Int64(i)
        return True

### Leaving a round

A round consumes its item before releasing the producer. Keep a continue of this loop inside the round and execute its step once. A local handler or finalizer still has its checked effect. At an exit crossing the producer, emit the checked action prefix up to its RunEnd. Keep the exact continuation there in the caller, including the current error, jump or pending return. Settle local temporaries before returning False. Catch an escaping failure at the round boundary. Only a failing route crossing RunEnd can propagate it in the caller. The producer cannot catch it.

Run the producer’s closed path once. Consume its result at the saved RunEnd. Honor its guard and apply its changes. On a failed end take its actual failure route including Lose of a displaced return. Otherwise continue the saved route. Preserve enclosing handlers, finalizers and targets. Repeat at each enclosing consumer. An end that raises sets the bypass at its actual destination. A later end after a finalizer cannot make an earlier handler rethrow on the stop bit. Never synthesize a second release from the fact that the loop stopped.

### Requests

Hand a waiting producer to the request by consuming its handle. Restore it only on an item. If the native request signature can raise but Advance has no failure edge, confine that impossible native error to the request and report an invariant violation. It cannot start a language unwind.

- The started handle owns one frame address. Dispatch to the corresponding generator, to the runtime match source for `Sequence<Match>`, or to a native producer if a demanded external returns this sequence type. The ordinary Produce loop is in [part 4 §9](04-functions.md#9-loops-over-values).
- Start and Yield wait for Request, which leads to completed. Yield places the prepared item in the exact ready home, including the temporary given for a constant. Keep the home identity after handoff. `takeitem` tests and clears that same occupied home before transferring it. An absent payload is a full home. Claim and IfReady share this one occupancy, without a FlagChange.
- Use the native inline hint for the step method and its body when the producer has no reachable Advance or Await (P35). This applies to synchronous and async sequences. Start and Yield still suspend at the same points. Consume the frame on exhaustion or failure. A delegated item uses the supplied Advance, bindings and Yield.
- A native producer occupies one frame with the ordinary Base, a typed step function and the source. Reserve UInt32.max for it. Dispatch a sole source directly. On exhaustion, failure or early release consume the source by calling close once. A failed close replaces the earlier failure. Free the frame on both paths.

## 8. Async sequences

A waiting Produce in `for await (const row of rows) use(row)` has one holding and one point. This is the native loop for a simple body. At entry `resume` is zero. A suspended round resumes at point 3. The fragment abbreviates the individual route actions and uses a direct raise for an escaping Error.

```mojo
while True:
    if resume == 0:
        asks(frame.base.head, rows^.leave(), loop)
        if waits(frame.base.head, 3): return stepwaits
    elif frame.base.head.closing:
        return close_at_3(frame, loop)
    resume = 0
    var found = arrived(frame.base.head, loop)
    if found is None: break
    rows = AsyncSequence[Row](found.value())
    var row = takeitem[Row](found.value())
    use(row)
```

Inline `arrived` like `received` so that taking the pending address need not pass the whole consumer header out and back. Map the answer once through Frame.deliveries. Value restores the producer before claiming the item. Exhausted enters ended with no result. Error enters failed without a producer. A later pause in use saves the restored producer if live. A close inside that pause follows its own actions. An immediate item needs no recursive resume.
## 9. Results from other threads

A native sequence gives an item synchronously on each request. It needs no sender. A foreign async sequence would need a pending item and cancellation protocol. Reject such a result at its selected use with MOJO_LINK.

The loop waits on descriptors, deadlines and senders. Native libraries use the following runtime operations ([part 6](06-libraries.md#8-native-files)). Each thread that runs async code uses its own loop.

    from tsonic_runtime.loop import Loop, Handler, Timer
    from tsonic_runtime.task import Pending, Sender, Signal, Work

| | What it does |
| --- | --- |
| `loop.readable(descriptor: Int32) raises -> Pending[NoneType]` | ends when `read` or `accept` would not wait, and also when the other side has closed or there is an error, which the next call then reports. A regular file is always ready. |
| `loop.when_readable(descriptor: Int32, handler: H) raises` | takes a native handler in the same read slot. Call it once on readiness or interruption, ignoring its interval. End it once after the call, on registration failure or on shutdown. This wait owns no background task. |
| `loop.writable(descriptor: Int32) raises -> Pending[NoneType]` | the same for `write` and for the end of `connect` |
| `loop.interrupt(descriptor: Int32)` | removes both waits immediately and queues their answers. It does nothing if neither is pending. As for readiness, each waiter must check its state again. |
| `loop.sleep(nanoseconds: UInt64) -> Pending[NoneType]` | ends after this time |
| `loop.work(work: W) -> Pending[W.Result]` | runs `work` on a thread of the pool and gives its result or its error |
| `Pending[T](value)` | a result that is there already |
| `Pending[T](loop)`, then `pending.sender(loop) -> Sender[T]`, once | a result that a thread of the library gives |
| `sender.send(value)`, `sender.fail(text)` | gives it, on any thread. Both use the sender up. A sender that goes away without either gives the error `The operation ended without a result`. |
| `Signal(loop)`, then `signal.pending() -> Pending[NoneType]`, once, and `signal.wake(loop)` | a wait that the same thread ends, without a value and without the inbox. `wake` queues the token. A later turn delivers it. A second `wake`, and one after the wait was closed, do nothing. The loop does not count a signal before it is given, because nothing outside ends it. |
| `loop.finish(pending, place) -> T` | runs the loop until this result is there. Only for programs that are written by hand, such as the tests of a library. |
| `loop.call(nanoseconds: UInt64, handler: H) -> Timer`, `loop.cancel(timer)` | calls a handler on the thread of the loop after this time, without a task. `cancel` detaches it without running user code. A timer that has ended is ignored. |
| `loop.register(handler: H) -> Timer` | keeps the same kind of handler without a deadline. It first runs after a refresh. A result of `None` makes it idle again. An interval schedules another call. |
| `loop.refresh(timer, nanoseconds)` | starts the time again on the same token. After cancellation or the last call it does nothing. During a call the new deadline takes precedence over the interval returned by the handler. |

    trait Work(Movable, Deinitable):
        comptime Result: Movable & Deinitable
        def run(deinit self) raises -> Self.Result: ...                          # on another thread

A registration uses the timer’s place, with a wait for refresh. It counts as a reason to sleep only while its deadline is in the heap. An idle registration cannot keep a turn waiting. Repeated refreshes replace that one deadline. A refresh during a call survives its return, including a return of `None`. Cancellation takes priority and ends the handler once, after a running call returns. A failed call and the end of the loop also end it, as for timers.

    trait Handler(Callback):
        def call(mut self, mut loop: Loop) raises Failure -> Optional[UInt64]: ...   # the time until the next call, or None
        # Inherits end(deinit self, mut loop: Loop) raises Failure from Callback.

A function that gives a `Task<T>` in its declaration returns a `Pending[T]`. The call makes the task of it.

    # sleep.ts:    export declare function sleep(ms: uint32): Task<void>;
    def sleep(mut loop: Loop, ms: UInt32) -> Pending[NoneType]:
        return loop.sleep(UInt64(ms) * 1_000_000)

    # names.ts:    export declare function lookup(name: string): Task<string[]>;
    struct Lookup(Work):
        comptime Result = List[String]
        var name: String
        def __init__(out self, name: String): self.name = name
        def run(deinit self) raises -> List[String]: return addresses(self.name)
    def lookup(mut loop: Loop, name: String) -> Pending[List[String]]:
        return loop.work(Lookup(name))

**The rest is written in Tsonic.** A socket needs a few native functions that do not wait, and `readable`:

    export async function receive(socket: Socket, count: uint32): Task<uint8[]> {
        while (true) {
            const part = tryreceive(socket, count);        // null: nothing there yet
            if (part !== null) return part;
            await readable(socket.descriptor);
        }
    }

On Linux the loop can also wait on a process (`pidfd_open`), a change of a folder (`inotify`) or the event counter (`eventfd`) to which the signal handler writes. A listener can be installed after other threads have started, so the library cannot rely on blocking the signal in every thread.

**Rules for a native file.**

- A descriptor has at most one wait for reading and one for writing. A second one raises. Keep the descriptor open until the waits have ended, were given up, or were detached by `interrupt`.
- On close, change the state of the stream first and interrupt before closing or reusing the descriptor. The poller detaches both registrations before returning. An answer already collected has no registration left. As with a signal, a waiter resumes on a later turn. It checks its own state before using the descriptor. A side that is still open can try again and register another wait. A wait given up before delivery cannot affect a new wait in the same slot.
- A function that begins something keeps no loan of an input. It takes copies.
- `Work`, its result and what a `Sender` sends change their thread. The author states that they can.
- `Work.run` and a sender have no access to the submitting loop or its borrowed inputs. A worker calling a generated export makes its own loop, as in `test/programs/loops/use.mojo`.
- The loop owns a handler in one block. The two thin functions of `Called` invoke it in place or take it out, free the block and call `end` once. A handler can own a [callback](06-libraries.md#8-native-files) with a planned release. Every handler implements `end`.
- Remove the handler from its place while calling it. Put it back only if its token still names that wait and another call is due or the registration can be refreshed. After a last call, a failure or self-cancellation, detach the wait before ending the handler. An end that fails replaces the call error. Cancellation from outside detaches immediately and puts the handler aside for the start of the next turn or shutdown. It cannot fail or reenter the program.
- Change a scheduled deadline by removing the old heap entry and inserting one for the same token. If the old time was already collected, discard its answer while the new time is in the heap. The loop empties its answers before collecting more. While a call is running, remember only the last requested deadline. Insert it after a successful return with a still valid token. A nested wait therefore cannot reenter the running handler.
- Detach before ending an idle handler. Its end can register work. Follow §11 before shutting down any loop service.
- Offer a failure from running a handler to the uncaught hook after the handler has ended. When accepted, the turn completes and its caller continues waiting. Otherwise the error leaves `loop.turn()`. Whoever turns the loop closes what it waits for once, before propagating the failure. See section 11.

**Waiting.** The first registration or call to `measureidle` creates the polling descriptor and inbox. Pass a relative nanosecond interval until the earliest deadline, zero for a pending local wake and a separate unlimited choice. A signal that interrupts the wait returns control to the loop to recompute the deadline. The loop collects inbox entries, local wakes, descriptor answers and due times in that order. Programs cannot depend on this order.

- Use the [shared Rust service](../lowering.md#8-host-runtime-boundary-21-27-28) for the system wait. Keep one logical registration with independent read and write tokens. Register both active directions. Deliver a ready direction once. Rearm the remaining direction after delivery or cancellation. Reject stale answers after a descriptor is reused. Preserve the always-ready file case and support a private event descriptor watched by a library.
- A wake after posting under the lock remains pending through a later wait. Surviving senders keep the wake handle alive. No system event record, flag layout, foreign lock storage or timespec crosses to Mojo.
- Use the native sleeping mutex for the inbox and pool. Keep a pending signal if the sender runs before the worker blocks. Recheck the queue after waking. Wake all on close. A missing host operation uses an ets service compiled for Rust. Rust workers send owned replies to the submitting executor. They cannot invoke a Mojo callback.

**The pool** belongs to the loop, because Mojo has no variables outside of functions; a program with one loop has one pool. It is made at the first `work` and has at most 4 threads, each started when there is work and all others are busy. If thread creation fails, undo the reservation. Existing workers can still take the job. With no worker, send an error to the waiting task and allow the next submission to try again. At shutdown end queued work. A running worker ends its own result.

**State of a library.** The loop owns persistent state for each native state type.

    struct Counts(Defaultable, Movable):
        var of: Dict[String, UInt32]
        def __init__(out self): self.of = {}

    # count.ts:    export declare function count(label: string): uint32;
    def count(mut counts: Counts, label: String) -> UInt32: …

- The state is a struct of the same native file that is `Defaultable`. A function that needs it has it as an input for change before those of its declaration. There is one value for each thread and struct. It is made at the first call and ends once with the loop.
- **The place has a number** that the backend gives while it writes the output, so a call finds it without a search. It is a place like that of a constant which the loop keeps ([part 2](02-values.md#11-constants)): `count(state[Counts](loop, 3)[], label)`.
- Native callbacks can reenter the library. End every loan of loop state before invoking a callback or ending it, as [part 6](06-libraries.md#8-native-files) requires.
- **A function that begins a wait can raise**, which is an error of the call and not of the task.
- Use part 1 §3 for loop arguments, including a call into a stateful provider.

A letter names a wait token. A sender posts a payload with an `Outcome[T]` containing either a result or error text, and the function that releases it. Local wakes need only a token. Opening a letter transfers its payload. Discarding a letter releases its remaining payload.

**The token.** A `Sender[T]` has a token and a share of the inbox, which is a block of its own that lives as long as the loop or a sender.

| | The sender | The owner of the loop |
| --- | --- | --- |
| a result that may change its thread | puts it into the inbox and wakes the loop | takes it out. If the token is good, the place keeps the letter for `Pending.take`. If it is stale, end the result here. |
| the loop is gone | releases it | |
| a result that is bound to the thread of the owner | never has it. It sends only a sign, `Sender[NoneType]`. | the value is made here, from what the operation left, and used or ended here |

- **Who is first decides.** A sender asks under the lock whether the inbox is open, and puts its result in, in the same step. From then on the loop owns the result. The end of the loop closes the inbox under the same lock. So each result has exactly one owner at every moment.
- Closing does not wait for an operation outside. A sender never gets a pointer to a frame.

[P17](https://github.com/tsoniclang/tsonic-mojo/blob/f91e8c3756b46a9af58c46ecdcc1ee8b7260f6f2/docs/design/measurements.md) tests the progress example in section 3 and races 20,000 closes against sends in a prototype. P22 checks repeated wake, slot reuse and wake after close.

## 10. Threads

The language starts no thread. A native file or a library does, with what Mojo or the operating system has for it. `Shared`, `Atomic` and `Mutex` work between threads.

- **A task stays on its thread**, from its first statement to its release, and so do both kinds of sequence. Going on, closing, taking an item and releasing a result happen on the thread of the loop.
- Use sendable and shareable only as evidence of an obtained explicit bound. Enforce the provider contract at the native boundary. No inferred permission to move a frame.
- So a frame needs no lock and no atomic count.

## 11. An entry that waits

`project/start` writes `start.mojo` through the ordinary tree and printer:

    startModule(entrance: Entrance): MojoFile

The signature of the entry says whether it gives a task, not the form of its body: a plain function can give one too.

| `main` | Start |
| --- | --- |
| `main(): void` | `program()` or `program(loop)`. Drain until the first unaccepted failure. A library registration alone cannot keep the program running. |
| `main(): Task<void>` | `finish(program(loop), loop, place)` runs the loop until the task has ended, and takes its outcome |

    def main():
        var loop = newloop()
        try:
            finish(program(loop), loop, "src/main.ts:1:1")
            endprogram(loop^)
        except failure:
            endprogram(loop^, failure^)

**Program events.** The first thread owns the optional `Int32` in `Loop.status`. The library can set or clear it. Only this thread can register a hook. A worker releases its own loop without program events. When the entry uses a loop, the launcher calls `endprogram(loop^)` on a normal return or `endprogram(loop^, failure^)` on failure. An entry without a loop has no hooks or status.

The loop keeps at most one `Called` for each of two hooks in `tsonic_runtime.events`. With no registrations there is no allocation and one test at dispatch. `onending(loop, hook^)` installs an `Ending` and `onuncaught(loop, hook^)` an `Uncaught`. The library registers each once and owns the listeners. Each hook implements `end(deinit self, mut loop: Loop) raises Failure` and has a read receiver during notification. Keep any mutable listener state separate from the hook, with no loan across a listener call.

1. Offer uncaught failures on their thread through `Uncaught.call`. Mark an offered failure, including a replacement from the hook, so propagation cannot offer it twice. Use shared part 0, Scheduling and lifetime, for reporting and status.
2. Offer failures of main, background tasks and ends. Acceptance lets the drain continue. A refusal sets `Loop.shutting` permanently. Close a waiting main first, then all remaining tasks. Run the contracted before-exit and exit hooks once in order, servicing new obligations after each.
3. Detach the current batch of idle handlers. End that batch and service the tasks it starts before detaching newly registered handlers. Repeat until neither a handler nor a task remains. Ending registrations and hooks can start more work. Apply the current mode to that work. Keep all loop services available. End the event hooks last, detaching each before calling its end. Return to this round if it adds work. Record failed ends and continue. Timers alone do not extend a drain. Explicit process exit does not wait.

- **One consuming end.** A later acceptance preserves any earlier refusal. Complete the rounds above. Only then close pool and inbox, drop answers and release states then constants in reverse construction order. Give the last unaccepted failure to the caller. `endprogram` takes the pending error and reports after cleanup.
- If an external handler aborts the loop while main waits, close its outstanding task and process the error under the provider contract. A pending wait alone is never such an error.
- A library as output has no start file.

## 12. Tests

Verify a fixed caller slot against an independent frame, including a recursive pair and a second task active across a wait. Compare one producer alone and alongside two others. Exercise direct, passed, stored and forwarded rounds, a changed item, a callback error caught outside the producer, break, continue, return and an inner failed close. Check that a provider consuming one item before delegation yields only the remaining items. The shared boundary case gives 211 on break and 2311 on exhaustion. Measure with part 8 §6.

Run all immediate-close cases in `test/cases` with the original calls and trace order. Use named owners to test immediate close. Stand-alone background calls belong to the shared cases ([test design](08-tests.md)). Exercise already completed, suspended and failing tasks, worker and entry drain, release after the last turn, explicit exit and failure shutdown. Compare known and indirect producers with the same results and cleanup. Compare allocations of `await load(i)` with escaping and recursive tasks. Test an idle handler whose captured owner starts a task at end, on both entry outcomes.

Separate processes check normal end, handled and unhandled failures, a handler failure followed by another turn, library rejection, a listener failure, immediate and nested exit, status changes, release and worker loop isolation.

Include a specialized waiter with a different target frame, ready and delayed failures, a failure whose text matches a control name, an unused sequence, a request abandoned after yielding, a deep chain made by iteration and a late payload after the last token turn. Inject rearm failure. Check the owner count and destination after each, not just process exit.

| Proof | Group |
| --- | --- |
| frame, wait and resumption through nested loops and a branch | generated frame fields and resumption points in `test/cases/cases.test.mjs`, with behaviour in the shared cases |
| results, errors, order and closing of tasks, generators and async generators | cases: `concurrency`, `loops`, `failure` of the shared compiler |
| 1,000,000 awaits of ended tasks without a growing stack; 1,000 tasks inside each other; a result from a library, an error from it, and a sender that goes away | programs: `tasks` |
| unused sequences, waiting tasks, breaks after a yield and untaken task results. Inner and outer cleanups can fail. | programs: `closing` |
| cancellation of a queued frame | runtime `frame` checks both queued cancellation and the release of a yielded item that nobody took. Runtime `loop` checks that a failed worker start still permits a timer and a later job. |
| failure before or after main waits, cleanup failure and no progress | check last error and observe a pending wait under an external test deadline |
| a handler that fails while tasks, a sequence and a loop over it wait, with a cleanup that works and with one that fails too | programs: `handler`, `cleanup` |
| an exported function with the loop as an input, called from Mojo, with one loop on each of two threads; with both checkers | programs: `loops` |
| a sender that goes away, two waits for one descriptor, a closed pipe, interruption before and after collection, both directions and one side still open, a number of a descriptor that is used again, a regular file, six failed worker creations under Linux `RLIMIT_NPROC` (Darwin limits processes only), 200 results of threads, work that fails, work that is closed while it runs, work that runs when the loop ends, a handler that fails, also during a wait, or cancels itself, a state | runtime: `loop` |
| idle time off until requested, unchanged on repeated requests, excluding zero-time polls and active work, including a 20 ms wait | runtime: `poller` |
| interruption before the first wait, invalid descriptors, a reader still waiting after a writer completes or is cancelled, and a private kqueue on Darwin | runtime: `poller` |
| items, five nested awaits, delegation, recursion, passing, storage, restart after break, ready and suspended iteration | part 8 §6, cost |

### Failed delivery

When the common report is selected, use its identity from
[lowering §20](../lowering.md#20-a-selected-failure-report-and-the-private-rust-service-21)
in every answer, failed resumption and close. Keep the detail and original
place through suspension. The winning delivery takes the whole report.
End a losing delivery once. A listener sees the offered flag set before
entry. An error escaping that listener also has the flag set. An ordinary
catch does not set it. Rethrow preserves the flag and the detail.

## 13. Thread jobs and background owners

Select `task.spawn`, `thread.spawn`, `thread.join`, `thread.handle`
and `task.background` from the checked roles in selection/links.ts.
Use the closed signature from shared parts 16 and 24. Only the task
operations use the caller's executor. A dedicated job can run from
a synchronous main. Select scheduler state only for pooled work or
other operations that independently require it. Lowering §34 owns
the common executor bridge.

Both starts take one owned consuming zero-argument function. Follow
the invocation mode of the *original* closure build from shared part 6.
Bind each owned capture of a consuming arrow as a tracked `Keep`
slot. It starts present. Give the body ownership of this slot at
entry. Each checked move empties it and every refill sets it present. Release only still present
fields when ending the environment, including on a stepped end.
A discarded, uncalled function still owns everything. A repeatable
supplier keeps its own capture discipline even at a consuming input.

In emit/adapters/worker.ts emit one concrete transfer per closed
start. It owns one operation. Run it at most once, with a worker-local
loop only if required. End the prepared callable and local loop before
publishing, also on failure. Its zero-call destructor ends the operation.
Return an Outcome of the result (NoneType for void) or the original
Failure including place and offered flag. Keep the constructor binding
as the identity of the job. For a result requiring an explicit end,
pair its value with the closed release function in a movable owner.
Delivery takes the value and suppresses that end. Losing delivery ends
the value exactly once. At selection require an independent nonthrowing
end for a discarded order or result. Do not drop a release plan.

1. For `task.spawn`, pass the transfer, task type and place to nativeTask.
   Emit the cell and submission through emit/adapters/publication.ts.
   Consume the work before publishing and posting. Only the common
   executor claims the result. Use the same outcome representation
   when taking a published value and when closing its cell.
2. For `thread.spawn`, pass the transfer and place to the pool module's
   dedicated start. The returned Thread owns one share of a completion
   and the worker owns the other. Use atomic Shared, Lock and Condition.
   Hold the lock only to publish or take the outcome and to signal or
   wait for readiness. Check readiness again after every wake. Join
   consumes the handle. Open the outcome outside the lock. Dropping the
   handle does not cancel work. The last share retires an untaken result
   or failure, whichever side leaves first.
3. In runtime/async/pool.mojo one private start function owns the
   pthread create and detach calls. Pack the same typed FinishedJob
   format for a pool worker and a dedicated job. An accepted thread
   takes and frees its allocation before running. On creation refusal
   destroy that allocation with its matching typed end, undo the
   pool reservation or fail the dedicated start synchronously. Never
   retry an accepted job. A detach failure violates the native contract
   and cannot be reported as a refused start. No Rust callback.

In the library requirement and signature readers (part 6 §§2–3),
obtain the numeric code of a literal character through an explicit
`char` conversion. Keep cursor reads on their checked character path.

For task.background the common executor takes the owned void task
as an independent frame and returns its ticket. In emit/adapters/local.ts
and background.ts return an owned action that carries just this
ticket. In emit/types/dispatch.ts allocate its supplier separately
from the normal suppliers, entry end, subscription delivery and
incoming native callback. Give ordinary values of this same type
a zero in the extra field. Calling the action invokes the selected
stop with the ticket on the owner loop. The executor decides whether
the frame is still active. Dropping the action never stops the task.
Keep the ordinary task and function layouts when these roles are
absent. Never retain a reference into the executor across a call.

Check the installed modules together through emitted applications.
Include console output, name resolution, file access, timers,
performance measurements and HTTP/2.

## 14. Bounded library calls

Use the selected external and nominal class roles from shared LLD 14
§4, with the grants in shared LLD 3 §5 and 9 §§6–7. The source names
and module path do not select a provider. Selection requires the checked
signature, including the receiver. The ordinary external call evaluates
its arguments once in order. Keep the local adapter per closed external.
Use the shared exposure graph, including captures of bounded jobs, before
choosing a local gate or count. No extra language operation is involved.

| Library role | Mojo provider and lifetime |
| --- | --- |
| `condition.handle` | A movable wait set in runtime/sharing/mutex.mojo. It holds the mutex number, a private sleeping lock and a condition from runtime/async/inbox.mojo. The payload type has no storage in this owner. |
| `condition.create` | Read the original mutex through its existing cell loan. Reserve zero for an unbound mutex. Issue nonzero UInt64 numbers from one atomic counter stored by the pinned Mojo runtime. Stop at exhaustion. Compare-exchange zero on the mutex. Concurrent creators use the winner. Moves keep the number. Every call makes a separate empty set. |
| `condition.wait` | Check identity while the exclusive local guard is still held. Take the private lock before leaving its gate. Park with the private lock, then release it before re-entering the original gate. Reacquire even on an error. The guard keeps its single release. There is no callback, payload copy or saved address in the set. |
| `condition.signal` and `condition.signalAll` | Hold that private lock while waking one or all current waiters. Do not save a notification for a later waiter. The caller rechecks the predicate. |
| `scope.group` | A fresh owner in runtime/async/pool.mojo. Only the invoking body has its read loan. Only that thread may change its private list of joins, and no operation keeps a reference to the list during a callback. |
| `scope.run` | The adapter invokes the borrowed body once with the fresh token, on its original loop when needed. Its finalizer joins before releasing the body environment on both exits. |
| `scope.spawn` | Transfer the owned job with the same closed worker representation as a dedicated start, using its callable result and the method input after the receiver. Reserve a slot before start. A refusal retires the job once and creates no join. An accepted job fills its slot once. Never pass the parent loop to a worker. |

Join in registration order, skipping empty reservations. Retain the
first worker failure and consume all later outcomes. A failed join
replaces a pending body error as a failing finalizer. Otherwise keep
the body's result. No group can be dropped with live workers. A
worker may finish before registration completes. Its sole result
right stays with the dedicated completion until join.

Use §36.3 of the lowering design for the independent pool queue.
The runtime loop cases exercise sustained traffic, refusal and close.
Check guard identity, separate predicates, reacquisition, ordered
failure on both exits, and publication at join with the common run.
