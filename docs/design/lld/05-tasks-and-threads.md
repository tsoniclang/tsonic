# 5. Tasks, sequences and threads

How a body that waits becomes a frame with a step, and what runs it. The rules of the language are in [part 9](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/09-concurrency.md) and [part 15](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/15-iteration-and-async.md) of the specification.

Each async body or generator has a struct with a state. It can close at every point, including when nobody awaits its task. Mojo 1.3.0 has no way to release an unawaited coroutine with its captured owners. Nested awaits also fail to compile for some return types and optimization levels ([P34](../measurements.md)).

Immediate close of an owned task is a Mojo guarantee. The common checker proves the safety of closing on every target. The [upgrade criteria](../HLD.md#when-to-use-mojos-native-async) require stable async, nested chains at both optimization levels and memory-safe release of every owner. Refuse or document differences of timing and order. Report performance and defer on cost only for a severalfold slowdown of an ordinary await. Run both P34 probes on each upgrade.

## 1. Files

The shared verifier supplies `reached` separately from `completes`. Only reached suspensions are numbered. An unreached operation needs no frame storage, loop registration or background work. A reached call without a return still runs.

Use `Verified.nextReached(start)` for the plan. Number suspension points in written order with `Verified.reached(id)`. A block writer asks `Verified.reached(id)` and stops at the first unreachable operation. Only structural walks that need every row use the bound `allOperations`.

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
| `emit/types/sequence` | the struct of `Sequence<T>` with a branch for each generator and one for runtime matches when the item is a `Match` | |
| `emit/values/guard` | the statements around the body of a `try` with a finalizer | the finalizer |
| `emit/control/finalizer` | the ways that lead through a finalizer, and how each goes on behind it | |
| `emit/types/frames` | the module `tsonic_frames` with `stepframes`, `closeframes` and `newloop` | |
| `runtime/async/frame` | `Base`, `Keep`, one step and the close of a frame, `Task`, `AsyncSequence` | |
| `runtime/async/callback` | the end of a callback and the owning block of a typed call | the meaning of a call |
| `runtime/async/events` | the two hooks of the first thread, their delivery and immediate exit | lists of listeners |
| `runtime/async/loop` | ready queue, places and tokens, timers, delivery, loop state and shutdown | stepping a frame |
| `runtime/async/inbox` | `Token`, `Letter`, the shared inbox, its lock and wake descriptor | delivery on the receiving loop |
| `runtime/async/poller` | the kernel interface, descriptor watches, the deadline and optional idle time | delivery to a handler |
| `runtime/async/epoll`, `runtime/async/kqueue` | kernel registration, wait, readiness and wake of the inbox | scheduling |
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

- **A frame stays in one allocated block.** A pointer into the frame remains valid until close. The [suspension rules](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/09-concurrency.md#5-what-lives-across-a-suspension) determine which loans may remain in it. All tasks have the same frame layout policy regardless of where their callers store them.
- **The source function** allocates the empty frame and fills its input fields. It starts the body with `runframe`, or `beginsequence` for a sequence that needs no loop. The first part may use loans from the caller, including a captured environment. The stored representation follows [part 3](03-loans-and-releases.md).
- **Field selection.** `emit/slots/home` keeps inputs, roots of live places, errors for handlers that can suspend, and lasting slots mentioned across a point. A point consumes inputs before it suspends and gives results after it resumes. An enclosing operation counts on both sides. `emit/releases/flags` supplies fields only for flags a release reads. Other values can use local variables or expressions in the step.
- A function value refers to its environment by address. An inline environment created in this body has its own field under [part 4 §6](04-functions.md#6-function-values). It stays in place even when the value moves between slots.
- Reserve `base`, `step`, `drop` and `self` before naming frame fields. Each field is also an input to the fieldwise initializer. Mojo 1.3 treats `self` as its receiver even in backticks. A slot with a reserved name gets a free numbered name at construction and keeps it in every step.
- **Storage.** A slot held in `Keep` has storage and a presence flag. Frame destruction ends any remaining value. The release plan takes out values with planned releases first. A `Space` remains a `Space` when stored in a field because the plan tracks whether it is full.
- `step` is generic in nothing. It gives `stepwaits`, `stepitem` or `stepends`, and an error by `raises`.
- A struct whose fields have loans has origins as parameters, like the environment of an arrow ([part 4](04-functions.md#6-function-values)). Both `step` and `drop` use the same frame with wildcard origins through `placeas` before handing anything to an external function. In particular, `drop` takes the unreceived result or item through this view so that its nested origins match the release function. The frame stays in place. A frame without origin parameters needs no conversion.

**Points.** `Start`, `Await`, `Yield` and an `Advance` that waits are the points of a body. They have the numbers 1, 2, … in the order in which the body is written. `state` is the number where the body goes on.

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
            if frame.base.head.closing: raise closed()
            resume = 0
        frame.i.at() += 1

- A group before a point has the test `resume == 0`. The last group of a block has no entry test. Reset the local `resume` for later groups and for the next round of a loop. Omit the store where no path from it reaches a test of the number. Use the existing point ranges and completion of the enclosing blocks. A point in the other arm of a branch cannot follow this one. A handler or finalizer can run even when an arm leaves early.
- A branch with points computes its test before it, into a variable that is `False` first. It is taken if the test is true or if `resume` is one of its points: `if test or (2 <= resume and resume <= 3)`.
- An operation with points that is followed by another point is skipped if `resume` is larger than its last one.
- A `try` is entered again. The `try` around a group ([part 3](03-loans-and-releases.md#7-releases)) ends with the group.
- A handler with points stands behind its `try`: the `except` keeps the error and sets a variable, and the block behind it is taken like a branch.
- A step of a loop that contains a point is written once, behind an inner loop with one round for the body. A `continue` leaves the inner loop. Enter this round if `resume` is smaller than the first point of the step. The round has its own groups. Start the first group of the step **after** the round. Otherwise its test for zero hides the way back to a point in the body.

**After the end.** A step returns `stepends` or fails. For a suspended task, `runframe` sets `head.ended` and `closeframe` skips the step of an ended frame. For a sequence, `nextitem` and `nextitemlooped` free the frame on end or failure. The local `resume` only directs the current step.

**Check while writing.** `emit/control/resume` writes the equality test of each entry with its own number. These numbers must increase in the order written. Keep the last entry written at the start of each group. A test for zero must enclose no new entry. A test for an upper bound must admit the last entry inside it. Violation of either rule is a compiler error.

For the generator in P11, compare `tasks/P11_s2b` and `tasks/P11_s2d` with the [probe commands](../measurements.md). Each run sums the same values.

| ns for each round, 200 million rounds | |
| --- | ---: |
| plain loop without a generator | 0.64 |
| iterator written by hand | 0.67 |
| written loops with skipping, inlined | 0.83 |
| one loop over states | 1.17 |

The optimizer can still see the loop in the first form. So this backend needs the suspensions of a body and what lives across each, and not a body that is already cut into states.

## 3. Tasks and frames by number

A task makes progress without being awaited. In this example A must go on although `main` waits for B:

    const a = signalAfterTimer(event);       // awaits a timer, then signals
    await waitFor(event);                    // B
    await move(a);

So what a task waits for knows the task, and not the one who has the `Task`. `Task<T>` is `Task[T]`: the address of the frame. It can be moved, returned and stored.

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

`Background` consumes the task after its call returns. The loop of the calling thread owns the frame. It can outlive the caller, so the caller cannot store the frame inline. No loan of the caller survives the transfer. A named task still closes at its ordinary release. Moving one into a statement alone does not transfer it to the loop.

Use the loop's existing places and ready queue. A background place owns the frame until completion or shutdown. Its registration never counts as an external source of wakeups. A count of occupied background places controls draining. Queue an already answered task for delivery in a subsequent turn. When a suspended root resumes and finishes, `resumeone` delivers its answer in that turn. Delivery removes its registration exactly once, releases the result through the frame's own drop, frees the frame and offers a failure to `unhandled` as a task error. An unaccepted error ends the program with status 1. The caller's handler has no claim on that failure.

On normal entry return, including on a worker, run turns while the count is positive. A turn can start other tasks. A timer, descriptor or listener alone does not prolong an otherwise finished entry. If no frame is ready and no external operation can wake the loop, end the remaining registrations. A failed entry closes outstanding background frames before ending the loop. Explicit exit does not drain. Remove each registration before cleanup so reentrant work cannot release it twice. Do not leave queued addresses to released frames.

## 4. Await

**End of a known frame.** The common `makerOf` and `frameBody` queries identify a unique task producer across single assignments and whole moves. After taking the answer or failure from a finished frame, free it directly with its concrete frame type. Use the existing dispatch when the call is indirect, a forwarding function, a parameter, a capture or one of several producers. This changes neither how the frame starts nor how an unfinished task is closed. Keep one allocation per task. An owned temporary without a release needs a field only where the common live facts say it crosses a wait.

    frame.base.head.inner = task^.leave()
    resume = 2
    if resume == 2:
        if frame.base.head.closing: …; raise closed()
        if waits(frame.base.head, 2): return stepwaits
        resume = 0
    var text = received[String](frame.base.head, loop)

- **Calling an async function** runs its first part inside the call, up to its first real wait. If it ends there, the frame has the result.
- **`await`** first looks whether the task has ended. If it has, the body goes on in the same step, without the loop. A loop with a million `await` of ended tasks is a loop.
- **If it has not ended**, `waits` stores the state, notes in the inner frame who waits for it, and `step` returns up to the loop.
- **A task that ends** puts the frame that waits for it into the queue of the loop. It runs in a later turn when it reaches the head of the queue. So a chain of tasks that end after each other needs no growing stack.
- `received` takes the result or raises the error, and frees the block.

The specification does not say which of two tasks that are both ready goes on first. A program must not rely on the order that follows from this section.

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
- **A token** names one wait of one task. It is not an address. `turn` of the slot goes up when its wait is over: its outcome was taken, or it was closed. A token is good only while its `turn` is the one of the slot, and only until an outcome has arrived. So a wait gets exactly one outcome. A second wake before the outcome is taken finds the same number and that an outcome `arrived`, and does nothing. A wake for an earlier wait of the same live task and a wake after a close find another number and do nothing, also if the slot has a new task by then (P22). A native handle for a `Signal` confined to one loop can implement `Identifiable` by comparing both `signal.token.slot` and `signal.token.turn`. Two different loops can use the same numbers.
- **A same-thread sender** posts like any other sender. `Signal.wake` uses the local `woken` list. Neither resumes the waiter inline.
- **The loop as an input.** `layout/layout` combines the shared `Callers.startsTask()` and `Callers.uses(...)` results. Starting a task, calling unknown code, using a constant stored by the loop or calling a native function that needs loop access can require the loop. The decision propagates through calls, releases, function values and interface dispatch. The loop is the first input of the generated source function.
- **An exported function** that needs the loop has it as a visible first input: `def load(mut loop: Loop, name: String)`. Code of Mojo makes a loop for its thread with `newloop` and passes it. So such a function cannot be called without one.
- **Idle time** belongs to the poller of one loop. Native files import `measureidle(mut loop: Loop)` and `idletime(loop: Loop) -> UInt64` from `tsonic_runtime.poller`. The first call of `measureidle` starts the count at zero. Repeating it keeps the count. Before that call `idletime` returns zero and the poller tests just the flag. Count monotonic nanoseconds around a kernel wait with a positive timeout or no deadline. Exclude a zero timeout, delivery, callbacks and time spent running tasks.
- **Sleeping** is in [section 9](#9-results-from-other-threads). The sender rings the system bell after posting its entry under the inbox mutex. This preserves a wake that precedes sleep.
- **Cross-thread state.** The inbox and pool shares use raw addresses. Each lock and condition has its own block. Only the protected queue is borrowed for mutation. Passing the whole pool as `mut self` would permit an optimized build to write an old copy over concurrent changes to the lock and owner count.

**When the loop may sleep.** Count outstanding sender waits, descriptor waits and timers. Count signals once woken and registered handlers while scheduled. A sender dropped without an answer posts an error. If no frame, answer or counted wait remains, `finish` reports a wait that cannot end. Background draining stops instead.

**Shutdown.** See [section 11](#11-an-entry-that-waits) for the order. `InboxShare.close` marks the inbox closed and takes all entries under one lock. Values are released after unlocking. States and constants use separate construction lists and one address table.

## 6. Closing

`endframe` closes a frame in two passes.

1. **From the outer frame to the inner one: nothing is delivered any more.** `closing` is set in each frame, nobody waits for it, and it leaves the queue. No code of the program runs in this pass.
2. **From the inner frame to the outer one.** `closeframe` closes the inner frame, then drops an untaken answer. It steps an unfinished frame for cleanup and drops any result the cleanup produced. It frees the frame even on failure.

At a point, a frame that is closing writes the releases of the way `closed` and raises the failure `closed()`, which nobody sees outside of `closeframe`:

- Follow the verified closed edge up to the nearest enclosing source finalizer, or to the end of the body if there is none. A handler that delays a return or jump has no finalizer to resume a close. Pass it when selecting both the release lists and the number of the pending exit. Repeat that selection when a finalizer finishes ([part 4](04-functions.md#11-errors)).
- **Arrival at a loop.** A break or continue from a closing finalizer keeps the closing edge through every intervening finalizer. At its destination clear closing. Reset the local resume number for a continue. For a break, reset it only if the code after this loop can test the number. The loop must enclose the suspension. A jump inside a loop local to the finalizer cannot end the outer closing edge. A return continues outwards. This is the closed edge of part 9 of the shared specification.
- **While closing it passes every enclosing handler.** An `except` whose body contains a point begins with `if frame.base.head.closing: raise failure^`. A handler without points inside belongs to a finalizer or to what a finalizer calls and works as always. CLOSE01 of the shared compiler guarantees that the cleanup does not wait.
- Closing the waiter also closes its inner sequence and clears the waiter link. No item goes to the closing waiter.
- An error of the inner frame is kept while the outer one cleans up. The last one goes to whoever closed.
- A chain of tasks in which each one has the next closes by nested calls, because each close runs a body. This is the exception to the rule for [deep structures](03-loans-and-releases.md#9-deep-structures): at a great depth the native stack ends, and with it the program, as in every recursion that is too deep. Such a chain arises only if a program puts each task into the next one, as in `t = link(move(t))`. One that comes from calls was made with the same depth of stack.

| State | Close |
| --- | --- |
| a sequence that was not asked | the point `Start`: releases the inputs |
| waits for a task | closes the inner frame completely, then the cleanup of the body |
| an item that nobody took | releases it, then the cleanup |
| waits at a `yield` | the cleanup |
| ended | releases a result that nobody took |

## 7. Sequences

- Nothing of the body runs before the first request. The function of the source runs up to `Start`, which is the first point.
- `Sequence<T>` contains a frame address. Dispatch covers each generator of this type and, for `Match`, the runtime source of pattern matches. See below for the single-generator case.

      struct Sequence_2(Movable, not Deinitable):
          var at: Address
          def next(deinit self, mut loop: Loop) raises Failure -> Optional[Address]: …      # nothing at the end
          def release(deinit self, mut loop: Loop) raises Failure: …

- An `Advance` takes the sequence, asks, and gives it back with an item:

      var found = rows^.next(loop)
      if found is None: break
      rows = Sequence_2(found.unsafe_value())
      var row = takeitem[String](found.unsafe_value())

- **The step of a synchronous generator** has `@always_inline` when the generator asks no other sequence for items. Otherwise its calls could form a cycle. For a single generator without a second source of matches, inline the forwarding `next` method too. Its step keeps its own rule. Mojo can then keep the state in registers inside the loop (P35).
- After the end or an error the frame is gone. The common call graph treats advancement and release of a sequence as calls with an unknown effect. Both `next` and `release` take the loop. Within the dispatch, each generator gets the loop only when its body needs it.
- **`yield*`** is a loop over the inner sequence in the generator that passes each item on by a move.
- The loop that asks for the items is in [part 4](04-functions.md#9-loops-over-values).

## 8. Async sequences

`AsyncSequence<T>` is `AsyncSequence[T]`, the address of a frame with both kinds of points. An `Advance` that waits is a point:

    asks(frame.base.head, rows^.leave(), loop)        # one step of the sequence
    resume = 3
    if resume == 3: …                                 # as in section 4
    var found = arrived(frame.base.head, loop)

- **Items that are ready at once** are a loop in the caller. The P11 async generator prototype exercises 100,000 ready items without a growing stack.
- An item is asked for only by an `Advance`, so the next one is never prepared early, and a second request while one is open cannot be written.
- An error while closing goes to the one who closes.

## 9. Results from other threads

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
- On shutdown detach all remaining handlers and end them before releasing library states. Repeat for handlers registered by their ends. Run no further timer or task. Finish all ends even after failure and report the last error by section 11.
- Offer a failure from running a handler to the uncaught hook after the handler has ended. When accepted, the turn completes and its caller continues waiting. Otherwise the error leaves `loop.turn()`. Whoever turns the loop closes what it waits for once, before propagating the failure. See section 11.

**Waiting.** The first registration or call to `measureidle` creates the polling descriptor and inbox. Pass a relative timespec until the earliest deadline, zero time for a pending local wake and no timespec for an unlimited wait. A signal that interrupts the wait returns control to the loop to recompute the deadline. The loop collects inbox entries, local wakes, descriptor answers and due times in that order. Programs cannot depend on this order.

- Linux uses `epoll_pwait2`. The inbox owns an `eventfd` and the poller watches it. Each descriptor has one one-shot registration for its active directions. Rearm a direction still waiting after delivery or cancellation of the other.
- On Darwin the inbox owns one close-on-exec `kqueue`. Register `EVFILT_USER` once with `EV_CLEAR`. Trigger it after posting under the lock. It stays pending until the loop collects it, even if the post preceded the wait. A surviving sender keeps the descriptor alive. Use separate one-shot read and write filters. Cancel only a live filter. `loop.readable` can watch a private queue of a library, including process, signal and file watches. The library reads the events and closes its own queue.
- Native files use `tsonic_runtime.kqueue` for the Darwin event record and the calls `queue`, `change` and `events`. The last takes an optional address of a timespec. Absent means no deadline.
- The inbox and pool use a native mutex (40 bytes on Linux, 64 on Darwin) and condition (48 on both). Use the zero static initializer on Linux. Initialize the objects with pthread calls on Darwin and destroy them on both systems.

**The pool** belongs to the loop, because Mojo has no variables outside of functions; a program with one loop has one pool. It is made at the first `work` and has at most 4 threads, each started when there is work and all others are busy. If thread creation fails, undo the reservation. Existing workers can still take the job. With no worker, send an error to the waiting task and allow the next submission to try again. When the loop ends, work that has not begun is released, and nobody waits for work that runs: its thread releases the result.

**State of a library.** The loop owns persistent state for each native state type.

    struct Counts(Defaultable, Movable):
        var of: Dict[String, UInt32]
        def __init__(out self): self.of = {}

    # count.ts:    export declare function count(label: string): uint32;
    def count(mut counts: Counts, label: String) -> UInt32: …

- The state is a struct of the same native file that is `Defaultable`. A function that needs it has it as an input for change before those of its declaration. There is one value for each thread and struct. It is made at the first call and released once with the loop.
- **The place has a number** that the backend gives while it writes the output, so a call finds it without a search. It is a place like that of a constant which the loop keeps ([part 2](02-values.md#11-constants)): `count(state[Counts](loop, 3)[], label)`.
- Native callbacks can reenter the library. End every loan of loop state before invoking a callback or ending it, as [part 6](06-libraries.md#8-native-files) requires.
- **A function that begins a wait can raise**, which is an error of the call and not of the task.
- A function that needs neither the loop nor a state gets nothing. For all others the caller has the loop as an input, which `Callers` of `Program` finds from the external functions that the backend marks.

A letter names a wait token. A sender posts a payload with an `Outcome[T]` containing either a result or error text, and the function that releases it. Local wakes need only a token. Opening a letter transfers its payload. Discarding a letter releases its remaining payload.

**The token.** A `Sender[T]` has a token and a share of the inbox, which is a block of its own that lives as long as the loop or a sender.

| | The sender | The owner of the loop |
| --- | --- | --- |
| a result that may change its thread | puts it into the inbox and wakes the loop | takes it out. If the token is good, the place keeps the letter for `Pending.take`. If it is stale, the result is released here. |
| the loop is gone | releases it | |
| a result that is bound to the thread of the owner | never has it. It sends only a sign, `Sender[NoneType]`. | the value is made here, from what the operation left, and used or released here |

- **Who is first decides.** A sender asks under the lock whether the inbox is open, and puts its result in, in the same step. From then on the loop owns the result. The end of the loop closes the inbox under the same lock. So each result has exactly one owner at every moment.
- Closing does not wait for an operation outside. A sender never gets a pointer to a frame.

[P17](../measurements.md) tests the progress example in section 3 and races 20,000 closes against sends in a prototype. P22 checks repeated wake, slot reuse and wake after close.

## 10. Threads

The language starts no thread. A native file or a library does, with what Mojo or the operating system has for it. `Shared`, `Atomic` and `Mutex` work between threads.

- **A task stays on its thread**, from its first statement to its release, and so do both kinds of sequence. Going on, closing, taking an item and releasing a result happen on the thread of the loop.
- **What may go to another thread** is decided by the shared compiler (`Sendable`, `Shareable`). It refuses `Task`, `Sequence` and `AsyncSequence` in every place. Mojo has no such traits, so nothing is written for them, and there is no second check here. To do work on another thread, a program sends the inputs and starts the task there.
- So a frame needs no lock and no atomic count.

## 11. An entry that waits

`project/start` writes `start.mojo` through the ordinary tree and printer:

    startModule(entrance: Entrance): MojoFile

The signature of the entry says whether it gives a task, not the form of its body: a plain function can give one too.

| `main` | Start |
| --- | --- |
| `main(): void` | `program()` or `program(loop)`. On normal return, drain background tasks as in section 3. A library registration alone cannot keep the program running. |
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

1. An error of the entry, a handler or a library task with no receiver goes to `Uncaught.call(self, mut loop: Loop, failure: Failure, task: Bool) raises Failure -> Bool`. The library calls `unhandled(loop, failure^, task=True)` for the last case. The library first tries rejection listeners for a task and falls back to uncaught listeners. Other failures go only to uncaught listeners. A true result accepts the error. Otherwise propagate it as before. The failure carries the fact that it was offered, including a replacement from the hook, so it cannot be offered a second time on its way out of a turn. An independent failure still gets its own decision.
2. On normal completion or an accepted error, call `Ending.call(self, mut loop: Loop, before: Bool, code: Int32) raises Failure` once with `before=True` and the current status or zero. The library drains queued warnings before invoking `beforeExit`. Work started here gets no further turns.
3. Call the ending hook once with `before=False` for `exit`, even on failure. Pass the current status if set, otherwise one on failure and zero on success. A listener may change the status. The library calls the remaining listeners after an error. An error of either phase replaces an earlier error. Save the resulting status, release the loop, then report an outstanding failure with code one or apply the saved status. A failure of release takes precedence.
4. `exitnow(loop, code)` sets the status, runs only the exit phase, and ends the process immediately. A call from inside that phase ends the process directly. Abort and terminating signals run neither hook.

- **One consuming end.** A loop is `not Deinitable`. Every creator ends it with `loop^.end() raises Failure` on all paths. The end detaches and ends all handlers and both hooks, closes the pool and inbox, drops answers, releases library states and then constants in reverse construction order, and only then gives the last failure to the caller. A worker can handle that failure without changing the process status. Only `endprogram` on the first thread reports an unhandled failure and applies the status. If `main` failed, pass that failure into `endprogram`. As in `finally`, a failure of the end replaces it.
- **An error that nobody caught** is written as `Error: <text>` with its place to the error output, and the exit code is 1. `main` of Mojo could only raise its own `Error`. The report comes after the cleanup, because it ends the process. A failure after a wait gives the same text, place and code as one before it.
- **If the loop fails while `main` waits**, because of a `Handler` or a wait that nothing can end, `finish` closes the task of `main` with all of its cleanup and then gives the failure on. If the cleanup fails too, its error is reported instead, as for every `finally` that fails.
- **A wait that nothing can end** ([section 5](#5-the-loop-of-a-thread)) produces `Nothing can end this wait`. A counted wait without a deadline may sleep indefinitely. An idle registration alone cannot do so.
- A library as output has no start file.

## 12. Tests

Run all immediate-close cases in `test/cases` with the original calls and trace order. Use named owners to test immediate close. Stand-alone background calls belong to the shared cases ([test design](08-tests.md)). Exercise already completed, suspended and failing tasks, worker and entry drain, release after the last turn, explicit exit and failure shutdown. Compare known and indirect producers with the same results and cleanup. Keep the reference's one block per task and the existing cost limit.

Separate processes check normal end, handled and unhandled failures, a handler failure followed by another turn, library rejection, a listener failure, immediate and nested exit, status changes, release and worker loop isolation.

| Proof | Group |
| --- | --- |
| frame, wait and resumption through nested loops and a branch | generated frame fields and resumption points in `test/cases.test.mjs`, with behaviour in the shared cases |
| results, errors, order and closing of tasks, generators and async generators | cases: `concurrency`, `loops`, `failure` of the shared compiler |
| 1,000,000 awaits of ended tasks without a growing stack; 1,000 tasks inside each other; a result from a library, an error from it, and a sender that goes away | programs: `tasks` |
| unused sequences, waiting tasks, breaks after a yield and untaken task results. Inner and outer cleanups can fail. | programs: `closing` |
| cancellation of a queued frame | runtime `frame` checks both queued cancellation and the release of a yielded item that nobody took. Runtime `loop` checks that a failed worker start still permits a timer and a later job. |
| an entry that fails before it waits, fails later, fails and closes a task that fails too, waits for something that nothing can end | programs: `early`, `latefault`, `closing`, `stuck` |
| a handler that fails while tasks, a sequence and a loop over it wait, with a cleanup that works and with one that fails too | programs: `handler`, `cleanup` |
| an exported function with the loop as an input, called from Mojo, with one loop on each of two threads; with both checkers | programs: `loops` |
| a sender that goes away, two waits for one descriptor, a closed pipe, interruption before and after collection, both directions and one side still open, a number of a descriptor that is used again, a regular file, six failed worker creations under Linux `RLIMIT_NPROC` (Darwin limits processes only), 200 results of threads, work that fails, work that is closed while it runs, work that runs when the loop ends, a handler that fails, also during a wait, or cancels itself, a state | runtime: `loop` |
| idle time off until requested, unchanged on repeated requests, excluding zero-time polls and active work, including a 20 ms wait | runtime: `poller` |
| interruption before the first wait, invalid descriptors, a reader still waiting after a writer completes or is cancelled, and a private kqueue on Darwin | runtime: `poller` |
| items of a sequence, five nested awaits | cost |
