# 5. Tasks, sequences and threads

Use P0 “Where targets may differ”, “Results” and the suspension rows with P24 frames and guards.

## 1. Files

Use `reached` independently of `completes`. Ignore unreached operations for refusals and observers. A reached call without a return still runs.

Walk reached operations and their checked actions. Keep the originating body, operation, action and context for a refusal. Locate the actual use with `site(origin)`, or the owning declaration for an entry mismatch.

| Files | Responsibility |
| --- | --- |
| `selection/diagnostic`, `selection/async`, `selection/exports`, `selection/links` | target errors for the selected closed bodies and their boundaries |
| `selection/native`, `selection/conversion` | actual changes to the representation of an item or result, independent of ownership |
| `tree/{expression,routine,statement}`, `printer/{code,module}` | native function forms, await, yield and iteration syntax |
| `emit/body`, `emit/operations/{build,call,closure}`, `emit/control/suspend` | the body, the call site, immediate wait and background transfer |
| `emit/control/closing` | distinguish generator requests, synchronous priming and unstarted async input ends |
| `emit/control/step` | synchronous frame eligibility and direct iterator construction |
| `emit/releases/{release,unwind}` | discharge the indicated owner, including an exceptional loss of a task |
| `emit/adapters/convert`, `runtime/async/{library,iterable}.mjs` | observe an owned promise, convert an actual payload, release an abandoned result |
| `project/{start,emission}`, `runtime/{catalog,files}` | await the entry directly, include only used helpers |

Use native promises and iterators. Include an observer or forwarding adapter only when an actual use requires it.

## 2. The frame

| Form in the program | JavaScript |
| --- | --- |
| async function or method | `async function name(…){…}` with the ordinary inputs, including the receiver of a method |
| async arrow | `async (…) => …` with its lexical captures and any release on the function value |
| ordinary function returning a task | ordinary function returning the original promise |
| async generator | unprimed `async function*` with the section 6 guard only for retained input ends |
| synchronous generator with owned cleanup at Start | make a generator and advance it once to a first empty yield inside the cleanup region |
| verified counted step of [§34](../lowering.md#34-synchronous-step-objects) | private iterator class and ordinary factory |
| other synchronous generator | `function* name(…){…}` |

For an ordinary function that hands back a promise, a synchronous throw stays a synchronous throw. An async function runs its prefix during the call. A throw from its body rejects the promise even before the first wait.

## 3. Where a frame lies

Use the JS activation for `frame(start)`. Keep each proved crossing in stable JS storage through its last use or end on every delivery, failure and close. Retain its backing object, parent right and saved path, including each evaluated index or current entry. Reproject only from those saved values. Never repeat a getter, check or transfer. Restore support before positions and inner items. Preserve actual waiting and closing links. Keep the item through its finalizer on a pending jump. Use `live(operation)` only as a union. Apply part 9 “What lives across a suspension” equally to a local, a temporary, a capture and a loop item. Shared proves support and exclusion. Do not grant or refuse a crossing from its spelling.

| Suspension | Native event and supplied delivery |
| --- | --- |
| Start | first next gives Request |
| Yield | next gives Request. `ready` is the single item home, even for a constant |
| Await | fulfillment gives Value, rejection Error |
| Advance with waiting Produce | done gives Exhausted, otherwise Value, rejection Error |
| all other Advance | no suspension by P0 `Advance` |

Follow the delivery start or `frame.close`. A pending wait owns `outstanding` at the operand id. Its source slot is vacant. Restore the producer only on successful item delivery. Neither outstanding nor ready is an extra live root.

**First action on closed.** End the outstanding holding, including an unread answer. At Yield use `RunEnd` with `IfReady` for an item duty. Claim and end test and clear the same home before transfer. Keep its id. No second occupancy bit. Native yield can fuse claim and delivery. A held forwarded item needs its actual home.

On failure follow `FailedEnd` with closing active. Keep remaining ends and skipped handlers. A later failing file end supersedes an unread item error. No closed route starts a wait.

Act at actual close. A queued return cannot interrupt an await or next. Never dispose a delivery that resumption has consumed.

## 4. Await

`Await` is `await`. A fulfilled promise also resumes in a later microtask. Do not add a scheduling step. A single direct call immediately consumed by the await needs no rejection observer. There must be no intervening failure, suspension or alternate consumer.

Observe stored promises on acquisition, including external transfers, before intervening work. `task.catch(ignore)` preserves identity and never converts. Capture a provider rejection only at the delivering await per part 4. A message changed from early to late before delivery yields late. Reuse an existing observation within the program.

Include fields, elements, captures, conditional results and owned arguments. In `await both(fails(),waits(20))` observe the first promise before the second call. At `async function both(a,b){ await b; await a; }` observe a on entry. A direct return transfers observation.

Use the selected publications for entry from JavaScript, including re-exports. Observe owned Task arguments before body work, in the outer routine before priming or guarding a generator. Do the same for owned promises received in a callback adapter after converting its arguments. Keep the original promise. Attach one nonconsuming rejection handler per owned argument on each entry. No registry is needed when the same promise crosses the boundary again. Internal functions need no extra entry work.

At `Background`, attach one thread-owned continuation. End a delivered owner once. Send rejection or result-end failure to the thread’s uncaught path per P0 “Results”, even after main. Throw from a host microtask outside the caller’s catch. Never turn that throw into another rejected promise.

## 5. The loop of a thread

Use Node handle lifetime and P0 “Background, entry” including listener, status and error line. A promise alone cannot keep Node alive. Explicit exit does not wait.

## 6. Closing

**JS_ASYNC01.** “Await this task, hand it on, or call it as a statement to run it in the background.” Read the action guard and live parts. Report certain ordinary task loss at the disposal site, including a field, overwritten owner, detached element or lost result. Relate creation if in the same source. Use the actual route, Waiting and closing context. A waiting owned return keeps its prepared slot occupied. A guarded end of that same slot on an ordinary replacement is certain. For `try { return save() } finally { return save() }` report the second return. Other unknown guards stay unknown. Read `arrival` after a jump. A clean active close is still closing.

For `const t = start(); if (p) return; await t` the ordinary return is refused. On a throw, on active close and on statically unknown disposal observe without joining or cancelling. In `async function* g(){ const t=start(); yield 1; await t }` clean close at yield takes this observation path. A later ordinary loss after a jump out of that close again uses the ordinary rule.

Attach a consuming fulfillment handler only to the abandoned owner. Release a late value once on its owning thread. A late failure or failure ending a late value has no waiting caller. Observe the resulting promise too. The earlier rejection observer alone consumes no owner. An unread answer already held on close belongs to the first action in section 3.

**JS_ASYNC02.** “Promise resolution would unwrap this value. Put it in a record before returning or yielding it.” Refuse a known task or callable `then` at affected returns, yields or provider results. Use actual deliveries. Check a task result from a provider at its Call, even in `outer()` as a statement. For an async body use the result reaching Caller, including a resumed return, and locate the returning Leave. A body that only throws delivers no result. Check the actual JS shape. A free function or `$mN` is safe. Opaque external shapes use native resolution.

**Unstarted async producer.** Generate `guardInputs` only if `Start.closed` can owe input work. Otherwise keep the native generator byte for byte, with no added adapter, branch, helper or request. Keep guarded inputs outside the lazy body. Moves and calls transfer that same guard. The producer handles a single close. Its guard ends unopened inputs or delegates to the started iterator.

On unread loss mark closed, detach each duty before its checked end and execute synchronously on the owner thread, even on throw. Follow `FailedEnd` to the last error. `returnIterator` invokes the guard’s private synchronous end so failure propagates directly. Public return resolves done or rejects the last end error. The guard needs no optional throw method. Later closes have no work. First next instead transfers inputs once before entering the body. Forward every request to that same native iterator and preserve its queue.

## 7. Sequences

A synchronous sequence uses the [step form](../lowering.md#34-synchronous-step-objects) when eligible and a generator elsewhere. Use [§27](../lowering.md#27-synchronous-requests) for consumers. Check done separately from value. For a retained input end at Start, prime exactly once at a private empty yield inside its protection, before the first user operation. That yield implements Start. It never becomes an item. A generator without such work needs no priming. Early close uses return once. If a body error and a synchronous close error must leave by the close error route, write the checked next loop with explicit close in finally. Do not silently use native for-of precedence.

A native yield starts with no escaping error. Return enters finally. The sequence contract covers `next` and `return`. Programs cannot rely on `throw` of a native generator. Leave the generator unwrapped. Use [part 4](04-functions.md#8-control-flow) for each transfer, including a failed end on close. No search from yield to enclosing handlers or loops.

## 8. Async sequences

For waiting Produce use `for await (const x of s) { use(x) }` when implicit return implements the supplied source end. Use the Advance source for the iterator. Expand the request as in part 4 when a rejected next must select outer work before the body can run. Run remaining actions in order. Exhaustion and failed next consume the producer. Continue finishes the round. Close once on early exit, after the item end.

For this native async iterator action only, if the body and close both fail, bind the body error to the failure route's error slot. On break or return use the close error. Keep later cleanup, loss of any pending result and the destination. A subsequent failure has its own route. Even with explicit iteration keep this same precedence.

Otherwise use the [explicit loop](04-functions.md#9-loops-over-values). Await return on early exit from a waiting loop. A queued return may wait indefinitely. After opening, nonwaiting release calls `returnIterator` once and observes without waiting. Never force cancellation. On unread foreign iterables use optional return without opening.

Convert items with an async generator and a native for-await loop. If the source has return, reuse the input guard for unread close. Public return waits and retains a rejection. The private end never waits. Opening transfers requests to the native generator. The loop closes on conversion failure.

## 9. Results from other threads

A library delivers a promise or invokes its callback on the program thread. A worker message also arrives on that thread. Preserve the native promise and iterable when the payload representation agrees. [Part 6](06-libraries.md#values-of-a-native-file) gives the conversion rules.

## 10. Threads

Node runs one activation on its owning thread. Use [part 2](02-values.md#9-shared-weak-atomic-and-mutex) for native storage. With workers the lock word holds `threadId + 1`, with zero free. Atomics wait and notify across workers. SharedArrayBuffer preserves a shared word when posted. A structured clone of an ordinary lock would duplicate it. Mark such a local object uncloneable. A task is never posted as a native promise.

### Checked transfer and thread providers

The shared compiler owns callableOnce, threadBound and threadQualified.
Keep the checked identity of every type through selection. ThreadBound
forbids both thread capabilities. Sendable and Shareable on a function
or interface retain the checked guarantee. Use the ordinary callable,
object or interface representation. Emit no marker, tag, runtime test
or extra wrapper for these facts. Part 4 §6 owns consuming invocation.

Follow the writer contract of common/LLD-tasks.md. The dedicated start
thread.spawn takes the owned consuming job at input zero and returns
the sole thread.handle owner. thread.join consumes that receiver and
delivers its result or failure. The pool start task.spawn takes the
same job and returns a task with fallible start, delivery and close.
Both forms include a void result.

JavaScript has no provider for these three operations. At their first
reached use return JS_PROVIDER from selection/library through the
ordinary runtime-key check, including when a function value is taken.
Use the same demand site in command/links and direct emission. An unused
declaration or unselected arm is harmless. Never start a Node worker or
evaluate the job on the caller as a substitute. Exercise both start
forms, join and a program containing only an unreached use.

### Scoped bodies and condition notifications

Use the bounded parameter evidence of shared part 14 section 4 and the
execution rules of part 9 sections 6 and 7. Select an ordinary native
module and export. Use the checked parameter to determine the calling
convention. Neither the package name nor the declared spelling confers
a privilege. There is no compiler operation number for these calls.
For an explicit native import, `binds` preserves the reader identity
in the checked external id. Use that id for the ordinary native link.
In the command and direct emission, inspect the checked bound on each
written input, skipping the receiver. Use the same refusal and demand
site in both paths, before any lookup of an unavailable operation.

For Fresh pass the ordinary synchronous callback without retaining it.
The provider invokes it once with a new opaque group and propagates
its failure unchanged after body cleanup. A nested invocation has its
own group. No outstanding job can survive in a selected JavaScript
program. Refuse a reached Receiver handoff at the demand site with
JS_PROVIDER. Never invoke the job inline or extend a captured loan.

For ExclusiveGuard refuse a reached call with JS_PROVIDER before emission.
There is no synchronous provider capable of parking and recovering the
same guard. Never grant access to an unlock primitive or synthesize a
wait. An unused declaration needs no implementation. Preserve every
shared guard and payload check.

Expose the native functions `scope` and `condition` from the package
subpath `@tsonic/javascript/threads`. Keep this provider beside the
mutex, separate from the private lock operations used by generated
code. The factory consumes one evaluated mutex argument by read and
returns a distinct condition with `signal` and `signalAll` methods.
Neither a loan nor an owner is retained. Only a wait could inspect the
binding and register a waiter. With no admitted wait the association
and queue are unobservable. Both notifications leave the lock and
payload alone and return void. Adding a wait provider requires the
stable identity, registration and reacquisition of shared part 9.

Exercise nested scopes, failure across cleanup, independent conditions
on one mutex, notification under lock, and both reached and unreached
uses of the two unavailable operations. Check the native exports and
the absence of any unlock operation on this interface.

## 11. An entry that waits

Call the selected main once on the first thread. Await a returned Task even from an Ordinary body. Deliver failure per section 5. Libraries need no launcher.

## 12. Tests

Call `both` from JavaScript with a rejected first argument and a pending second. Catch the returned promise at once. Resolve the second argument in a later turn. Require the first error at delivery and no early unhandled rejection. Delay the first request of a producer the same way. Check that the original promise still gives the error at delivery.

1. `test/output/emit/control/suspension.test.mjs` and `test/runtime/async` exercise the target checks, native output, synchronous and async yield close with a failing finalizer inside an enclosing catch (only the closer gets that error), stored early rejection, a late release that fails, background rejection, a return queued behind a request and failure priority in a loop. See [part 8](08-tests.md#3-shared-cases) for ownership of the tests.
2. `test/programs/start.test.mjs` runs programs with each form of `main`.
3. `test/runtime/sharing/worker-locks.test.mjs` and `test/runtime/sharing/shared.test.mjs` use several threads. `test/runtime/sharing/mutex.test.mjs` has several owners of a list, a map and functions in one thread, with and without `worker`.
4. 100,000 items and tasks that are ready do not grow the stack.

## 13. Completion on the Node loop

Use the checked runtime keys of shared part 9. The runtime catalog
maps a key to one export, for selection and emission alike. Bind both
task.suspend signatures to suspend in async/suspension.mjs. Keep the
ordinary Promise result. Retain the callbacks only for this subscription.

Register synchronously. Accept the first signal, even during entry.
Deliver by queueMicrotask after successful registration. A throwing
register invalidates the signal and releases all callbacks without
calling detach. Retire the entry before detach on delivery or close.
Closing a pending task also suppresses a queued result. End all owned
callbacks once. Preserve the incoming failure on delivery unless cleanup
replaces it. A second resume or a recursive close does nothing.

Use one set of pending subscriptions on the owner. At Node beforeExit
ask each still pending question. Omission means true. On a throw offer
the failure through the same resume. Recheck membership after each
call. Give newly queued work its turn before deciding again. When no
claim remains close the pending subscriptions. A false answer alone
never closes a wait while another claim remains.

While idle with a claim, reference one quiet MessagePort. Release this
claim on the next asynchronous callback with a temporary before hook.
Only beforeExit may ask again. Run no user code in the hook. Remove
the hook, reference and listener when empty. Do no polling or periodic
wake. A referenced Node operation keeps its own claim throughout.

Use the existing background observer for task.background. Return an
idempotent stop that invokes the pending suspension's own close. Use
the same close on abandonment. Preserve the native Promise limits in
§6. Observe late errors and never cancel an independent host operation.
Use the existing thread failure path for task.uncaught. Schedule
task.microtask with queueMicrotask. Release the callback on all exits.

Run the shared six suspension programs in fresh projects. Check exit
status, exact trace and timeout. Check registration failure, duplicate
and reentrant signals, close before delivery, release failure, a change
on a later unreferenced turn and two independent subscriptions.

### 13.1. Reentry at the last turn

If registration fails, clear the staged result and owned references
before ending the callbacks. Preserve that original failure even if
a release fails. If registration succeeded but releasing register
fails, close the subscription and apply ordinary cleanup precedence.
A late resume must have no route to the old continuation.

During the idle decision a question can close itself or another wait.
If the snapshot changes, recheck the remaining waits after queued work
has run. Request one new turn only for an actual membership change.
Do not drop the other claims. Test an unreferenced timer changing a
claim after the loop went idle, and one question removing another
without scheduling any work.
