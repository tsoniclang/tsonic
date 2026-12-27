# 5. Tasks, sequences and threads

The language fixes ownership, suspension safety and the background transfer in [part 9](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/09-concurrency.md). [Part 15](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/15-iteration-and-async.md) gives the loop and entry rules. This target uses the event loop and native promise resolution of Node.

## 1. Files

The shared verifier supplies `reached` separately from `completes`. No JS_ASYNC01, JS_ASYNC02 or JS_ASYNC03, observer or background work comes from an operation the verifier never enters. A reached call without a return still runs.

Use `Verified.nextReached(start)` for the plan. A block writer asks `Verified.reached(id)` and stops at the first unreachable operation. Only structural walks that need every row use the bound `allOperations`.

Paths begin at `src`. One place makes each decision.

| Files | Responsibility |
| --- | --- |
| `selection/diagnostic`, `selection/async`, `selection/exports`, `selection/links` | target errors for the selected closed bodies and their boundaries |
| `selection/native`, `selection/conversion` | actual changes to the representation of an item or result, independent of ownership |
| `tree/{expression,routine,statement}`, `printer/{code,module}` | native function forms, await, yield and iteration syntax |
| `emit/body`, `emit/operations/{build,call,closure}`, `emit/control/suspend` | the body, the call site, immediate wait and background transfer |
| `emit/control/closing` | synchronous generator close only |
| `emit/releases/{release,unwind}` | discharge the indicated owner, including an exceptional loss of a task |
| `emit/adapters/convert`, `runtime/async/{library,iterable}.mjs` | observe an owned promise, convert an actual payload, release an abandoned result |
| `project/{start,emission}`, `runtime/{catalog,files}` | await the entry directly, include only used helpers |

Remove `runtime/async/task.mjs`, `runtime/async/sequence.mjs` and `runtime/async/promise.mjs` from the output and catalog. No task driver, separate request object, item tag, start wrapper or adapter between a task and a promise remains. Synchronous generators keep their own close mechanism.

## 2. The frame

| Form in the program | JavaScript |
| --- | --- |
| async function or method | `async function name(…){…}` with the ordinary inputs, including the receiver of a method |
| async arrow | `async (…) => …` with its lexical captures and any release on the function value |
| ordinary function returning a task | ordinary function returning the original promise |
| async generator | `async function* name(…){…}` with no priming |
| synchronous generator with owned cleanup at Start | make a generator and advance it once to a first empty yield inside the cleanup region |
| other synchronous generator | `function* name(…){…}` |

For an ordinary function that hands back a promise, a synchronous throw stays a synchronous throw. An async function runs its prefix during the call. A throw from its body rejects the promise even before the first wait.

## 3. Where a frame lies

The JavaScript engine owns frame storage. The verified scope exits still govern every user-visible release.

## 4. Await

`Await` is `await`. A fulfilled promise also resumes in a later microtask. Do not add a scheduling step. A single direct call immediately consumed by the await needs no rejection observer. There must be no intervening failure, suspension or alternate consumer.

Storage includes an owned argument, field, element, captured value, conditional result or named local. In `await both(fails(), waits(20));` both arguments are stored even though the outer result is immediately awaited. The first may reject while the callee awaits the second. A promise stored for later can reject before the program awaits it. Observe the rejection at creation with `task.catch(ignore)` and keep the original promise. The callback returns normally. A later await still sees exactly the original value or failure. Do this on a transfer into storage too when the producer is external. A write directly to the return slot passes responsibility to the caller and needs no observer.

`Background` gives the task to Node. A direct call to a known async body creates a fresh promise. With no result cleanup emit that call alone. Other calls can return a promise already observed during storage. Use `task.then()` in that case so that a rejection reaches Node on the new promise. If the result needs release, use `task.then(release)` in either case. Never install a rejection handler on the background result. A failure of release also has no receiver. A stand-alone `move(t);` is an ordinary release. It is subject to JS_ASYNC01. The statement does not wait. The common compiler has checked persistence and completion.

## 5. The loop of a thread

Node runs background work after an ordinary return from the entry. A promise alone cannot keep Node alive if nothing can settle it. Timers, sockets and other active handles obey the platform. An explicit exit does not wait. An uncaught entry failure follows the native process path.

## 6. Closing

**JS_ASYNC01.** “Await this task, hand it on, or call it as a statement to run it in the background.” Point to the ordinary release and relate the creation of the task. Visit the existing verified exit lists and the previous owner of a write. Include ordinary fallthrough, jumps and returns. Follow both arms of an `Either` and respect ownership flags and known live parts. An absent field, a consumed slot or a collection that might contain a task is insufficient evidence. Exclude failure, failed release and close edges. Use the existing facts, without another flow analysis. A background transfer consumes the slot before the scope ends.

A whole owner without a cleanup hook also gives up a task if its cleanup releases a required task field. Follow only field parts of the existing cleanup, including nested whole owners without hooks. A union arm or a field that has been moved out does not establish that the task will be released. Name the field and point to the owner. Relate the declaration of the field when it is in the same file. Explain how to await the task first or move it out of a nullable field and restore the field.

A release cannot cancel a promise. On an error path or where the owner is only known dynamically the work keeps running. For a late owned result attach `task.then(release, ignore).catch(ignore)`. Without result cleanup observe the rejection only. No caller waits or gets the late failure, including an error of cleanup. This is distinct from an explicit background transfer. The ordering of other releases stays that of the verified plan.

**JS_ASYNC02.** “Promise resolution would unwrap this value. Put it in a record before returning or yielding it.” Check the closed type of an async result, an async item and the value received by an await. Reject a task and any known callable `then`, including a function field of a class or record, an interface table entry or a reachable such alternative. A method emitted as a separate function leaves the instance without that property and is safe. Apply after type substitution and include external descriptions. An opaque external value with an undeclared callable `then` follows native resolution. No wrapper is synthesized to conceal assimilation.

**JS_ASYNC03.** “Consume this async sequence or pass it on before its inputs need cleanup.” Use the ordinary release and the known generator's Start obligations. Before its first request a generator runs no body or cleanup on return. A visible unstarted owner with cleanup is refused. An exceptional loss before first use can leave that cleanup undone.

## 7. Sequences

`Sequence` remains a synchronous generator. The loop reads the result's `done` independently of `value`. An early exit calls `return()` once. For owned inputs the first synthetic yield lets return reach the cleanup without running source statements.

A close passes the handlers surrounding a synchronous yield. Mark a yield only when a finalizer or release between it and a handler can throw. A handler inside that cleanup still works. A jump out of the closing finalizer clears the mark on arrival at the destination, after the loop for a break and at the step for a continue.

## 8. Async sequences

A yield is a native yield. Use `for await` when the verified loop maps to it. Each round owns exactly one item. End that item before the next request. A continue to this loop does not close it. Break, return and escaping failure trigger iterator return once. The loop waits for it. When both the body and the return throw, the body's error wins.

Only a distinct exit plan that cannot be expressed by this syntax can require an explicit `await iterator.next()` and one `await iterator.return()`. Never add a second close or spell out iteration to reverse JavaScript's error priority. For a sequence released outside iteration, `returnIterator` calls the optional return method once. A waiting body awaits its result and receives any failure. Elsewhere observe a returned promise without waiting. An export is an async iterable. Requests from JavaScript queue, including return behind a pending next. They may wait indefinitely. This target does not synthesize a busy error or cancel the pending operation.

## 9. Results from other threads

A library delivers a promise or invokes its callback on the program thread. A worker message also arrives on that thread. Preserve the native promise and iterable when the payload representation agrees. [Part 6](06-libraries.md#values-of-a-native-file) gives the conversion rules.

## 10. Threads

Without `worker` in `tsonic.json` the program has one thread. An `Atomic` is a field, and a `Mutex` is an object with the value and the mark `held`. There is no fixed size requirement. The common rules for a payload still apply. A loan cannot escape into a mutex (ORIGIN02), and a value that has to be finished cannot be stored there (FINISH02). A `Shared<Mutex<T>>` is how several owners change one value: a cache, or a list of listeners. A lock never waits, because a guard does not live across an `await`.

With `worker` values can be posted to workers that load the same output. The program itself runs on the main thread as without `worker`: `Atomics.wait` works there on every version of Node that is supported, so it can wait for a lock like any other thread. The word of a lock holds `threadId + 1` of its owner, because the main thread has the id 0. What code outside of the program can have is then kept in shared memory, if it fits there: the count of a `Shared`, an `Atomic`, and a `Mutex` with a value of a fixed size. Everything else is as without `worker`. The table of the three ways is in [part 2](02-values.md#9-shared-weak-atomic-and-mutex).

**Posting.** A posted value is copied by the structured clone of the platform. A copy of shared memory is the same memory, so a posted `Mutex<int32>` is one mutex in both workers. A copy of an ordinary object is another object. Two threads would then each have a lock of their own without any message. So an object that code outside can have and that has to stay in its thread is marked with `markAsUncloneable` when it is made (`keepLocal`), and posting it, or anything that contains it, is a `DataCloneError` at that place. The mark is no field, and only output for a worker has it.

What may change its thread is decided by the shared compiler. A task stays on its thread.

## 11. An entry that waits

`start.mjs` calls `main`. If its signature says `Task<void>`, the module waits for `main()`, so its end and its error are those of the module. An error that nobody caught has the message and the place of the failure, and Node ends with the code 1. With `worker` the start is the same. The file is in [part 1](01-output.md#9-files-of-a-build).

## 12. Tests

1. `test/emit/control/suspension.test.mjs` and `test/runtime/async` exercise the target checks, native output, synchronous closing, stored early rejection, a late release that fails, background rejection, a return queued behind a request and failure priority in a loop. See [part 8](08-tests.md#3-shared-cases) for ownership of the tests.
2. `test/project/start.test.mjs` runs programs with each form of `main`.
3. `test/runtime/sharing/worker-locks.test.mjs` and `test/runtime/sharing/shared.test.mjs` use several threads. `test/runtime/sharing/mutex.test.mjs` has several owners of a list, a map and functions in one thread, with and without `worker`.
4. 100,000 items and tasks that are ready do not grow the stack.
