# 5. Tasks, sequences and threads

How a body that waits becomes a future of Rust, and what runs it. The rules of the language are in [part 9](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/09-concurrency.md) and [part 15](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/15-iteration-and-async.md) of the specification.

The body is an `async fn` of Rust. Rust cuts it into states, keeps what lives across a wait and resumes it. Ours are the loop of a thread, the block of a started task, and closing: a future of Rust can only be dropped, which runs no finalizer and gives no error (R7).

### Implementation status

The current runtime keeps the pinned future and its result in one thread-local
`Rc`. A separate wake token carries a monotonic task number and an inbox.
This lets a crate wake a task from another thread without exposing its
frame. The inbox coalesces pending numbers. An internal waiter stores the
number of its parent, so it cannot keep an otherwise dead loop alive.
The loop parks until a timer or task wake when no descriptor is active.
With watches it waits on epoll or kqueue. It rotates priority among
tasks, timers and descriptor notifications. The head layout below, allocation
and timing targets, platform polling and externally registered waits are
still to be verified or implemented. The measurements describe the design
experiments. They are not measurements of this implementation.

The backend emits direct waits, started tasks in applications and sequence
bodies with protected blocks. An await or async advance selects the
verified closed edge before the failure edge. Each finalizer receives the
pending close, and each failing release replaces its payload while
retaining the closing flag. Only the closing owner turns this back into an
ordinary error. A detached failure or a stall causes one closing poll of
the still-pinned pending entry before the loop drains the detached tasks.
Library calls requiring an eager start still need boundary work. The application owns the loop before
entering any body that can start tasks. The plain entry omits it when
`Callers.startsTask()` and `Callers.uses` exclude both task starts and
native registrations. The latter takes the closed links marked in part 6.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| `emit/control/suspend` | `Start`, `Await`, `Yield`, `Advance`, `Background` | the body |
| `emit/routine` | whether a function is `async`, and the form of a generator | |
| `emit/slots/incoming` | the inputs of a function that waits | |
| `emit/control/finalizer`, `emit/releases/handler` | the mark of a close at handlers and finalizers | |
| `layout/size` | which inputs go down as an address | |
| `@program/targets/frames` of the shared compiler | which calls close a circle of async functions | |
| `runtime/async/task` | the block of a task: head, start, `Waker`, result, close | |
| `runtime/async/sequence` | `Sequence`, `AsyncSequence`, the cell for an item | |
| `runtime/async/turns` | the loop of a thread: ready tasks, background tasks, when it sleeps, its end | |
| `runtime/async/inbox` | what arrives from other threads | |
| `runtime/async/poller` | descriptors, the wait of the system, idle time | |
| `runtime/async/times` | the heap of the times that are waited for | |
| `runtime/async/pool` | the threads for blocking work | |
| `runtime/async/wait` | what a native file can wait for | |
| `runtime/async/events` | the two hooks of the first thread and immediate exit | lists of listeners |
| `runtime/async/start` | an entry from its call to the exit code | |
| `selection/exports`, `emit/module` | the functions in front of exported ones | |

An operation that waits and is not reached has no output.

The shared compiler accepts `Promise<T>` as another spelling of `Task<T>`. Both use one task implementation.

## 2. The frame

The future that Rust makes of a body is its **frame**.

    export async function load(name: owned<string>): Task<int32> {
        using tx = new Tx(name);
        const n = await size(tx);
        return n + 1;
    }

    pub async unsafe fn load(name: Text) -> Result<i32, Failure> {
        let mut tx = Tx::new(name);
        let n: i32;
        'ok_1: {
            let failure = 'failed_1: {
                n = match size(&raw const tx).await { Ok(value) => value, Err(failure) => break 'failed_1 failure };
                break 'ok_1;
            };
            Tx::release(tx)?;
            return Err(failure);
        }
        Tx::release(tx)?;
        return Ok(n.wrapping_add(1));
    }

- **Every function that waits gives a `Result`**, also if no operation in it can fail, because it can be closed.
- **A frame never moves** after its first step. So a pointer to a local stays right while the body waits, and no loan is made again. Rust keeps a local whose address was taken in the frame, and Miri finds nothing undefined in it (R7).
- **What is in it.** Rust decides the state layout. Use `Facts.live` and the loan origins to keep the backing owner, key, cursor and index alive through the last use, including a finalizer reached on close. Preserve a pending exit and its result or error across a suspending finalizer. Keep the frame pinned before creating self-references. Never infer liveness from a raw pointer alone.
- **Inputs.** A frame outlives the call that makes it, so an input is a value or a raw pointer, never a reference. A reference would need a lifetime in the type of the frame.
- **An environment** of an arrow is an input like every other, a pointer that only the part before the first wait uses.
- **An async arrow** has an ordinary function value. Its code takes the
  erased environment and arguments and returns `Result<Task<T>, Failure>`.
  The adapter casts the environment to the capture struct pointer and
  passes it to the same `async fn` body form as a named function. It calls
  `task::begin` on that future with the release of an unclaimed `T`.
  Registration polls once before returning. A failure of the body is a
  result of the task, including a failure before the first wait.
- Each call owns a separate pinned frame. Neither the environment nor its
  release moves into that frame. The verified capture places are whole
  at suspension and no continuation, including close, reads them. Only
  values copied or moved into the body under these rules can survive
  suspension. Closing a task uses the ordinary close route. Releasing the
  arrow releases its environment once, independently of its tasks.
- A direct call immediately followed by a wait can keep its future in the
  caller's frame when the shared frame analysis allows it. The body
  number of an arrow follows the instance bodies in `BodyList`.

## 3. Tasks

`Task<T>` is `Task<T>` of the runtime: the address of a block with a head, the result and the frame.

    pub struct Head {
        step: unsafe fn(*mut Head) -> bool,        // goes on until the next wait
        end: unsafe fn(*mut Head) -> Result<(), Failure>,   // releases a result that nobody took
        turns: *const Loop,                        // the loop of its thread
        waiter: Cell<*const Head>, state: Cell<State>, wakers: AtomicU32, …
    }

**When a task has a block.** A call that is awaited at once has none: the frame of the callee stands in that of the caller, and a chain of 12 calls is one block (R8). A block is made by `begin` if

- the task has a name, is stored, returned or moved into the background;
- the call closes a circle of async functions (`Frames` of the shared compiler), because a frame that contains itself has no size;
- the function is not known.

      const a = signalAfterTimer(event);
      await waitFor(event);
      await move(a);

      let a = begin(signalAfterTimer(event));       // runs up to its first wait
      waitFor(event).await?;
      a.wait().await?;

A task goes on without being awaited, so what it waits for knows the task and not the one who has the `Task`.

- **The first part runs in the call.** `begin` steps the frame once. If it ends there, the block has the result, and `wait` takes it without the loop: 9 ns together (R8).
- When a task or signal registers a local waiter, recognize the exact
  waker lent to the current poll by address. Restore the previous identity
  after nested polls. Preserve a combinator’s distinct waker. A clone’s
  `will_wake` may return false, so it cannot decide loop liveness.
- **`Waker`.** The address of the head is its data. The one that a step gets counts nothing. `clone` adds one to `wakers`, because a crate may keep it and use it on another thread. The block is given back when the task has ended and this count is zero.
- **`wake`** compares the loop of its thread with that of the head. On the same thread the head goes into the queue of ready tasks, if it is not there. On another one the address goes into the inbox. A `wake` after the end of the task does nothing.
- So every future of a crate can be awaited that needs only a `Waker`. One that needs the runtime of its own crate, such as `tokio`, cannot run here ([section 9](#9-results-from-outside)).

**Background.** The shared verifier requires a task independent of borrowed locals. `background(task, place)` gives that task to the loop. The loop keeps it in a list until it ends. Then it releases the result and the block, and offers a failure to the hook for uncaught errors ([section 11](#11-an-entry-that-waits)), with the handler of the statement out of reach. A task that has ended already is delivered in the next turn. A background task does not go through a name: `emit/control/suspend` writes `background(begin(save()), "main.ts:4:5")`.

## 4. Await

| Written | Output |
| --- | --- |
| `await f(x)` with a known function | `f(x).await` |
| `await move(t)` | `t.wait().await` |
| `await g(x)` with a function value | `(g.code.call)(g.environment, x).wait().await` |
| an external function | the future of the crate in `foreign(…)`, [part 6](06-libraries.md#7-links-and-calls) |

- **`await` of an ended task** goes on in the same step. A loop with a million of them is a loop.
- **A task that ends** puts the one that waits for it into the queue. So a chain of tasks that end after each other needs no growing stack.
- **A wait** goes from the outermost frame of a task down to the innermost one again. 12 levels take 22 ns, 18.8 if written by hand on the same loop (R8).

**Inputs of a function that waits**

| Input | Declared | Reason |
| --- | --- | --- |
| a number, a loan for reading of one | the value | |
| any other loan | `*const T`, `*mut T`, `*const [T]` | the frame keeps it |
| owned, up to 64 bytes | the value | |
| owned, larger, and the call is awaited at once | `x: *mut T`, the address of the place in the frame of the caller | Rust stores a large input again at each level. An input of 144 bytes through 4 levels: 424 instead of 816 bytes, and 25 instead of 43 ns (R9). |

With an address the callee takes the value out of the place of the caller as its first operation or releases it there. Nobody else can reach the place, because the caller waits. A function that is both started and awaited has the form with the value, so that it exists once. `layout/size` estimates the size from the fields, which is enough: both forms are right.

## 5. The loop of a thread

Each thread that runs tasks has one `Loop`. Its address is in a variable of the thread.

    struct Loop:   ready:       tasks that can go on, in their order
                   background:  the tasks that it owns
                   times:       a heap of the times that are waited for
                   poller:      descriptors, made at the first wait for one
                   inbox:       heads that another thread has woken, with one lock
                   handlers:    timers and registrations with a function to call

- **One turn** steps one ready task or handles one answer from outside.
- **Sleeping.** If nothing is ready, the thread sleeps in `epoll_wait` until the earliest time. A descriptor is registered at its first wait. An `eventfd` lets another thread wake the loop, which writes to it after its entry is in the inbox. Without a wait for something outside the program opens nothing. On macOS use `kqueue`, a nonblocking wake pipe and the same ordering of registrations, generations and timeouts. Coalesce wake signals without losing an inbox entry.
- **When nothing can come.** The loop knows its descriptors, times, senders and the number of `Waker`s that crates have. If the entry waits, no task is ready and all of these are zero, nothing can bring a result, and the loop reports this as an error of the program. When the last `Waker` goes away on another thread, it wakes the loop, so that the loop looks again.
- **Idle time.** `tsonic_runtime::wait::idle_time() -> std::time::Duration`
  returns the cumulative elapsed time spent in blocking waits since the
  current loop was installed. Count both descriptor waits and thread parks
  for timers and worker notifications. Exclude readiness probes, delivery
  and task execution. Outside a loop the result is zero. Read a baseline
  and subtract it from a later reading to measure one interval.
- The order in which two ready tasks go on is not specified, and a program must not rely on it.

**The loop is found through the thread**, as `tokio` does it, and not through an input of each function. A look costs the same as such an input (R23), and a signature of the output is that of the source. An ordinary wait does not look at all: the head of the task knows its loop.

**A thread without a loop.** Nothing makes a loop silently. `Loop::current(place)` gives the loop of the thread, or the failure `This thread runs no tasks`.

| Who | What happens on such a thread |
| --- | --- |
| a native file that calls `readable`, `sleep`, `work`, `Signal::new` or `timer` | The call gives this failure, before anything is registered. It goes on as an error of the native function. |
| a function of the program that a library calls on its own thread | The shared compiler refuses a cross-thread callback at use (LINK10), even when it would start no task. |
| an exported function called from Rust, if a task can be started in it (`Callers`) | The function in front of it asks first and gives the failure before anything of the body runs. |
| a `wake` | It needs no loop. The head goes into the inbox of its own. |

Rust code makes a loop for its thread with `tsonic_runtime::start::enter(|| …)`, which runs the function, then the background tasks, and ends the loop.

## 6. Closing

A task, a sequence and an async sequence are planned values: their release closes them.

1. `close` sets the mark in the head and steps the frame once more. The suspension can be `Start` before the first generator step, `Await`, `Yield` or a waiting `Advance`.
2. The innermost wait sees the mark. It gives up what it waits for and gives `Err` with a failure that is `closing` and has no text.
3. This failure leaves the bodies like every error, from the innermost to the outermost. Follow `closed` after `take` in the state of `failed`. Run all the releases even after a failure, preserving the closing mark through each replacement of the pending error.
4. The task has ended. Its result or what is left of the failure goes to the one who closes.

A close is not a second way through the output. So the code of a body has nothing for it except at two places:

- **Handlers.** A handler around a wait begins with a test. A marked failure goes on to the next handler or finalizer further out.

      let failure = 'failed_1: { … };
      if failure.closing { …releases…; return Err(failure); }

  Handlers without a wait inside have no test.
- **Finalizers.** They run as always. An error that a finalizer raises takes the mark of the failure that waits: `next.after(&pending)`. So it passes the handlers further out as well (R7).

**A finalizer that leaves in another way.** `finally { return 1; }` and `finally { break; }` end an error, but not a close. `closed` is a variable of the body, which exists only if a finalizer around a wait has such a way out. It is set when a marked failure is dropped there.

| Way | What follows |
| --- | --- |
| `return` | the result is released, and the body ends with a marked failure |
| `break`, `continue` to a loop around the wait | The body goes on without a mark, and its handlers work as always. It cannot wait again: that is CLOSE01. At its end the result is released, and the body ends with a marked failure. An error of its own gets the mark. |

So the body around it, which is being closed too, never gets a result.

**In a wait for another task** (`t.wait()`) the mark closes `t` first, completely. If `t` fails while it is closed, its error goes on with the mark. **In the future of a crate** the mark drops this future. That is how Rust ends one. A result that comes later is dropped by the crate.

| State | Close |
| --- | --- |
| a sequence that was not asked | the frame is stepped with the mark and releases its inputs |
| waits for a task that is awaited in place | part of the same frame |
| waits for a task with a block | closes it completely, then the cleanup of the body |
| an item that nobody took | releases it, then the cleanup |
| waits at a `yield` | the cleanup |
| ended | releases a result that nobody took |

- **Always by a step.** To drop a frame that has nothing to clean up is allowed by Rust and saves 6 of 27 ns (R8). It would be a second form with a proof of its own, so there is none.
- The queue and the inbox can still name a head that was closed. `close` takes it out of the queue. The inbox counts as a `Waker`, so the block stays until the entry is handled.
- A chain of tasks in which each one has the next closes by nested calls, because each close runs a body. At a great depth the native stack ends, and with it the program. Such a chain arises only if a program puts each task into the next one, as in `t = link(move(t))`.
- CLOSE01 of the shared compiler guarantees that no cleanup waits. If a frame still waits after the step, this is an internal error, and the program ends.

## 7. Sequences

    export function* numbers(n: owned<uint32>): Sequence<uint32> {
        for (let i: uint32 = 0; i < n; i += 1) yield i;
    }

A scalar synchronous producer with one loop and yields only at iteration
ends has one resumption point. `emit/control/cursor.ts` checks the verified
body. Inputs and locals are owned numbers or booleans. A temporary loan
cannot cross a yield. The setup, loop and step have no failure, user
release or finalizer. `printer/cursor.ts` writes a struct with the scalar
state and a start flag. The first step runs setup. Every later step
performs the delayed update before reentering the loop. A step returns
`None` at the end, `Some(None)` for a skipped iteration and
`Some(Some(value))` at a yield. The concrete `next` skips empty
iterations and returns `Option<T>`. End consumes the cursor. The erased
owner adds the ordinary success result and remembers exhaustion.
Closing the state does no work. No producer operation runs at construction.

For a direct call, `Frames.inside` establishes placement and `Stays.holders`
identifies every slot that must use the same inferred concrete type.
A manually managed holder or escaping call uses the ordinary sequence
handle. It boxes this same cursor once. Both paths call the cursor directly
without a task, a waker or an item channel transfer.

Other producers retain the general frame, including multiple resumption
points, `finally` and fallible close. A direct state machine for these
shapes must preserve every verified release and handler edge.

- `Sequence<T>` is a raw pointer to a block with a cell for one item, the mark of a close, and the frame. The body writes into the cell through its own pointer while the owner of the sequence moves, which a `Box` does not allow ([part 3](03-loans-and-releases.md#5-rules-for-loans), G7). `next()` steps the frame. If it stops, the cell has an item. If it has ended, there is none, or the error.
- `yield x` is `items.give(x).await?`. It puts the item into the cell and stops once. The synchronous general frame uses a no-op waker and requires no running event loop.
- **Nothing runs before the first request.** In the general frame `Start` is `items.check()`, which gives the marked failure if the sequence is closed before it was asked. So the inputs are released by the plan of the body, also if they are planned.
- **`Advance`** in a loop:

      let mut rows = numbers(3);
      loop {
          let Some(row) = rows.next()? else { break };
          …
      }

  After the end or an error the frame is gone and `rows` is empty. On another way out `rows.close()?` stands in the list of releases. The sequence is then a planned value whose flag `Program` keeps.
- **`yield*`** is a loop over the inner sequence that gives each item on by a move.
- R10 measures the handwritten loop baseline. Check the generated loop separately. An erased cursor uses one indirect call per item.
- `gen` blocks of Rust are not stable. When they are, they give no advantage here: they have no close with an error either.

## 8. Async sequences

`AsyncSequence<T>` has the same block. Its frame can also wait, and it does so as a part of the task that asks:

    while let Some(row) = rows.next().await? { … }

- `next()` steps the frame with the `Waker` of the task that asks. So the wait inside of the sequence knows that task, and closing this task reaches the wait like in every other frame. Then the sequence has ended, and nobody closes it again.
- **Items that are ready at once** are a loop in the caller. 100,000 of them need no growing stack.
- An item is asked for only by an `Advance`, so the next one is never prepared early, and a second request while one is open cannot be written.
- Leaving the loop closes the sequence at its `yield`, by the mark in its own block.
- An error while closing goes to the one who closes.

A pending async advance owns its producer. A closing poll consumes that
producer before returning the close to the enclosing frame. A failing
producer close replaces the payload and retains the closing flag. Even
an advance with no ordinary failure path takes the verified close route
through each finalizer. A manual sequence slot is advanced in place.

## 9. Results from outside

Everything that ends later ends outside of the program: a descriptor, a time, another thread. An external function that gives a `Task<T>` is an ordinary function of Rust that gives a future:

    // sleep.ts:    export declare function sleep(ms: uint32): Task<void>;
    pub async fn sleep(ms: u32) -> Result<(), Failure> { wait::sleep(Duration::from_millis(ms.into()))?.await }

    // names.ts:    export declare function lookup(name: string): Task<string[]>;
    pub async fn lookup(name: Text) -> Result<Vec<Text>, std::io::Error> { wait::work(move || addresses(&name))?.await }

The adapter invokes the native function under the panic guard while its input loans are live. It moves the returned future into the task. Polling and converting its output take place there. The reader checks capture bounds as specified in [part 6](06-libraries.md#5-forms), and Rust checks the `'static` task boundary.

| `tsonic_runtime::wait` | What it does |
| --- | --- |
| `readable(descriptor)?`, `writable(descriptor)?` | ends when `read` or `write` would not wait, and also when the other side has closed or there is an error, which the next call then reports |
| `interrupt(descriptor)?` | Detaches both keys immediately and wakes the old registrations on the next turn. A waiter checks its state again. Old dispatch or cancellation cannot remove a replacement. |
| `sleep(duration)?` | ends after this time |
| `work(f)?` | runs `f` on a thread of the pool and gives its result. `f` and the result are `Send`, which Rust checks. |
| `answer::<T>()?` | a `Sender<T>` for another thread and a future for its value. A sender that goes away gives the error `The operation ended without a result`. |
| `Signal::new()?`, `signal.wait()`, `signal.wake()` | one local waiter, with a task number instead of an external wake token |
| `timer(duration, handler)?`, `register(handler)?`, `timer.refresh(duration)`, `timer.cancel()` | calls a handler on this thread, without a task. The handler gives the time until its next call, or `None`. |
| `finish(future)?` | runs the loop until this future has ended, for programs that are written by hand |

- Each of the calls with `?` begins with `Loop::current`, so on a thread without a loop it fails and registers nothing.
- **The rest is written in Tsonic.** A socket needs a few native functions that do not wait, and `readable`.
- `watch(fd: RawFd, writable: bool, handler)?` registers a local
  `FnMut() -> Result<bool, Failure> + 'static`. True keeps the watch.
  False or an error removes it. Dropping a handle leaves the watch
  active. Before closing or replacing the fd, cancel the watch, drop
  the readiness future or call `interrupt(fd)` for both directions.
  This also applies to unpolled futures and implicit owner destruction.
  A failed deregistration during drop reports a loop failure at `watch`
  with the descriptor and OS error. Raw numbers cannot prove ownership.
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
affect liveness. Only background tasks extend a completed entry.
During shutdown the loop closes any tasks detached by cleanup before
it releases the thread-local loop.

- A cloned `Signal` shares one pending notification. A wake before
  the wait is retained, and multiple outstanding wakes coalesce.
  Dropping a pending wait releases the slot. A concurrent second wait
  or use on another loop fails. A local wait alone cannot keep a
  stalled loop alive.
- **A handler** can own a function value of the program. It is ended once, on this thread, after a call that is running has returned: after its last call, a failure, `cancel` from a handler or the end of the loop. `cancel` from outside puts it aside for the next turn. A failure of its end goes the way of an uncaught error.
- `work(f)?` checks the loop and reports failure to start a first worker
  before returning a future. Its output is exactly the return type of
  `f`, including an I/O result. A later thread creation failure leaves
  the job with the existing workers. The pool never joins on loop exit.
- `answer::<T>()?` returns a consuming `Sender::send(self, value: T)`
  and a future with output `Result<T, Failure>`. Both paths use one
  result slot. Waking a waiter and dropping a discarded result happen
  after unlocking the slot.
- **The pool** belongs to the process and has at most 4 threads, each started when there is work and all others are busy. Work that runs when a loop ends is not waited for: its thread drops the result.
- **State of a library** is a `thread_local!` or a `static` of its native file, as in every crate. If it has to be released before the loop ends, because it owns function values of the program, the file registers `wait::at_end(f)`. These functions run at the end of the loop, the last one first.
- **Crates with a runtime of their own.** `tokio` and what is built on it want their own loop in the thread, and their futures panic without it. A native file can run such a crate on a thread of its own and send results with `answer`. Our libraries use crates that work without a loop, or the calls of the system ([libraries](../../libraries.md)).

**Who has a result.**

| | First the result | First the close |
| --- | --- | --- |
| a descriptor, a time | nothing to own | the registration is taken back |
| `work`, `answer` | It lies in a block that the sender and the future share. The step takes it. If the task is closed before, it is released on the thread of the loop. | The future marks the block. The sender sees the mark, in one step with its store, and drops the value on its own thread. The value is `Send`. |
| the loop is gone | | as for a close |

A sender never has a pointer to a frame.

## 10. Threads

The language starts no thread. A native file or a crate does. `Shared`, `Atomic` and `Mutex` work between threads.

- **A task stays on its thread**, from its first statement to its release, and so do both kinds of sequence. So a frame needs no lock, and no future of the program has to be `Send`.
- **What may go to another thread** is decided by the shared compiler (`Sendable`, `Shareable`). Rust asks for `Send` again where a function of a crate has this bound, and it answers no for a struct with a raw pointer. For a free native parameter use a private `Sent<T>` only at a proved transfer. The generated implementation covers that closed representation after the checks in [part 6](06-libraries.md#7-links-and-calls). There is no blanket `Send` for raw pointers or user types.
- To do work on another thread, a program sends the inputs and starts the task there.

## 11. An entry that waits

The signature of the entry determines whether it gives a task. In ordinary functions an await consumes exactly one task. A nested task remains a task, and an object with a method named `then` remains an ordinary object.

| `main` | `main.rs` |
| --- | --- |
| `main(): void` | `start::run(\|\| { main(); Ok(()) })` or forward the fallible call's result |
| `async function main(): Task<void>` | `start::run_task(main())` polls the generated Rust future |
| Ordinary function returning `Task<void>` | `start::run_task(async { main()?.wait().await })` omits `?` for an infallible call |

The ordinary function runs inside the future so its first call already has a loop. The signature determines task ownership even with a type alias or `Promise<void>`. The async modifier chooses only the Rust calling convention.

A program in which no task can be started, no handler registered and no hook installed has `start::plain`, which makes no loop.

1. The loop of the first thread is made. The entry runs. A task that it gives is waited for.
2. **After a normal return** the loop goes on while a background task is left. These can start others. Apply the same rule when a worker or thread loop returns normally. A timer, a descriptor or a listener alone does not keep the program running.
3. **After an error** the background tasks are closed.
4. The end of the loop: handlers end, the functions of `at_end` run, and the block of the loop is given back. A failure of one does not stop the others, and the last one counts.
5. **An error that nobody caught** is written as `Error: <text>` with its place to the error output, and the exit code is 1.

If the loop fails while `main` waits, because of a handler or because nothing can end the wait, the task of `main` is closed with all of its cleanup, and then the failure is reported. If the cleanup fails too, its error is reported instead.

**Events of the program.** `tsonic_runtime::events` has two hooks for the library, each installed once on the first thread:

| Hook | Called |
| --- | --- |
| `on_uncaught(f)?` | for an error of the entry, of a handler, of a background task, or one that a library reports with `unhandled`. `true` accepts it, and the program goes on. An error is offered once. |
| `on_ending(f)?` | first with `before`, when nothing is left to do after a normal return, then once more for the exit with its code, also after an error |

The callbacks are `Fn(&Failure, bool) -> Result<bool, Failure>` (true
for background) and `Fn(bool, i32) -> Result<(), Failure>` (true for
before exit). Both are thread-local and static. Registration returns
a failure for a second dispatcher or a library host. Each independent
failure is offered once, including multiple failures from one turn.
`start::unhandled(error)` reports a handler or release failure.
`events::unhandled(error)` reports a library task without a receiver.
The library tries rejection listeners for a task before uncaught listeners.
A replacement failure of the hook is already offered.

Call before-exit once after normal completion or acceptance of an error.
Work started there receives no further turns. Call exit once even after a
failure. Pass the explicit status if present, otherwise 1 on failure or
0 on success. A failure of an ending phase replaces the earlier error.
Save the resulting status, release the hooks and close remaining tasks,
handlers and library state. A later cleanup failure takes precedence.
Report a remaining failure with code 1. On success apply the low byte of
the saved status. `exit_now(code)` sets the status, runs only exit, then
terminates. A nested exit terminates directly. Worker loops have independent
queues, return failures to the Rust caller and never inherit program hooks.

**An exported async function** gives a future whose output is a `Result`. A program in Rust awaits it using `start::finish(future)` on a fresh loop, or in a task on the active loop. Polled on a thread without a loop, it gives the failure of section 5. If it is dropped before its end, it is closed, and an error of the close goes to `unhandled`, because `Drop` cannot give one.

The caller evaluates the arguments in order before the public entry captures
them in a `move` closure. On its first poll, `start::checked` checks the loop
at the entry's source position. Pin the asynchronous invocation of the
closure and poll it once to start the child. This keeps the same poll
boundary when the Rust compiler emits a separate child poll. The pinned
invocation can retain space for the captured inputs across a suspension.
Calling the closure passes ownership from the captured inputs to the child. Dropping
an unpolled entry or failing the loop check releases the inputs without making
the child. The entry returns the checked future directly unless it has to
convert the result for Rust. A suspended child still gets its closing poll
before its frame is dropped.

## 12. Tests

| Proof | Group |
| --- | --- |
| the text of a wait, a task with a name, a generator, a handler and a finalizer around a wait | output |
| results, errors, order and closing of tasks, generators and async generators; background tasks | cases: `concurrency`, `loops`, `failure`, `background` of the shared compiler |
| the same in Miri, where the case needs no system call | memory |
| 1,000,000 awaits of ended tasks without a growing stack; 1,000 tasks inside each other; a function that awaits itself; a result from a library, an error from it, a sender that goes away | programs: `tasks` |
| every state of the table in section 6, with and without an error in the cleanup; a finalizer with `return` and with `break` in a body that is awaited in place and in one with a block | programs: `closing` |
| an entry that fails before it waits, fails later, fails and closes a task that fails too, waits for something that nothing can end; a `Waker` that a crate drops on another thread | programs: `early`, `latefault`, `closing`, `stuck` |
| each function of `wait` and an exported function on a thread without a loop; two threads with a loop each | programs: `loops` |
| a panic of a crate on the first thread, on a second one, on a thread of the crate and in its future, with the dev profile and the release profile | programs: `panic` |
| waits for a pipe, a closed one, a number of a descriptor that is used again, 200 results of threads, work that is closed while it runs, handlers that fail, end themselves or are cancelled in a call | runtime: `turns`, `wait` |
| `wake` from 4 threads while the task is closed, with the thread checker | runtime: `task` |
| idle time | runtime: `poller` |
| items of a sequence, 12 nested awaits, start and close, bytes for each waiting task | cost |
