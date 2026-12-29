# 5. Tasks, sequences and threads

Use the permitted target differences, “Results” and the suspension rows with P24 frames and guards.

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
| `project/{start,emission}`, `runtime/{catalog,files}` | enter the selected application and include only reached helpers |

Use native promises and iterators. Include an observer or forwarding adapter only when an actual use requires it.

## 2. The frame

| Form in the program | JavaScript |
| --- | --- |
| async function or method | `async function name(…){…}` with the ordinary inputs, including the receiver of a method |
| async arrow | `async (…) => …` with its lexical captures and any release on the function value |
| ordinary function returning a task | ordinary function returning the original promise |
| async generator | unprimed `async function*` with the section 6 guard only for retained input ends |
| synchronous generator with owned cleanup at Start | make a generator and advance it once to a first empty yield inside the cleanup region |
| verified counted step of [synchronous step objects](#synchronous-step-objects) | private iterator class and ordinary factory |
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

Follow [Pending frames](../../../shared/design/hld/writers.md#pending-frames)
at independently driven roots. Use the selected frame function and its
caller executor. At admission attach one observer to the root promise.
Store its outcome before calling wake. Pending children use native await
on the same owner. The root poll consumes a ready outcome once and returns
the checked waiting state otherwise. On end revoke the outstanding wait
or release the unread outcome. Observe a late rejection or owned result
even after retirement. The main completion handed to Background by launch
uses this same registration. Pass the hidden executor last, after the
receiver, explicit arguments and any result address.

At `Background` attach one thread-owned continuation. End a delivered owner once. Let rejection or result-end failure leave the poll or end. The selected common frame offers it once on that executor, even after main. Bypass the caller’s catch.

At a reached call, the shared selection's retainsTask(body, operation)
decides whether a pending owned result needs a root. Leave a direct await,
a forwarded return, an immediate background handoff and a proved inline
completion without a new root. A settled rejection can still need the
nonconsuming observer described above.

For a retained result the generated owner holds the native promise and
the stop right together. Move the holder with the value, including through
aggregates. A holder already under observation needs no second admission.
The selected frame takes no independent claim. Both settlement paths mark
readiness and wake the frame. The poll reports readiness without taking
the value or throwing the failure. The original promise keeps either for
its owner. Clear the right before stopping the frame for an await, a
background handoff or an ordinary end. A stale notification cannot revive
a retired root. The public and native interfaces still transfer the
original promise. Never attach fields to a provider's promise or use a
process-wide registry of tasks.

Emit one adapter for the checked task.background role, also when taken
as a function value. Supply the selected frame and pass the caller's
executor last. Use the same observer and handoff as Background. The
explicit call returns the frame's stop right. The statement leaves that
right with the frame. Dropping the right does not stop the work.
If admission fails, clean up the task first. A failing cleanup replaces the
admission error. Keep the failure as the retained task's outcome, report
it to common for a statement, or fail the callable form at the call site.
For a native async function suspended at an await, cleanup keeps the
rejection observer until settlement because the caller cannot close the
function. In `refused-release` admission reports `start refused` with events
`[1]` before the suspended function runs its finally. When a task supplies
a synchronous close, its failure still replaces the admission error.

## 5. The loop of a thread

Node supplies the event loop. The selected package owns waiting, registrations, idle decisions and shutdown. A promise alone cannot keep Node alive. A program with an unhandled failure reports `Error: <text>` and exits with status 1. Preserve executor identity at each continuation.

## 6. Closing

**JS_ASYNC01.** “Await this task, hand it on, or call it as a statement to run it in the background.” Read the action guard and live parts. Report certain ordinary task loss at the disposal site, including a field, overwritten owner, detached element or lost result. Relate creation if in the same source. Use the actual route, Waiting and closing context. A waiting owned return keeps its prepared slot occupied. A guarded end of that same slot on an ordinary replacement is certain. For `try { return save() } finally { return save() }` report the second return. Other unknown guards stay unknown. Read `arrival` after a jump. A clean active close is still closing.

For `const t = start(); if (p) return; await t` the ordinary return is refused. On a throw, on active close and on statically unknown disposal observe without joining or cancelling. In `async function* g(){ const t=start(); yield 1; await t }` clean close at yield takes this observation path. A later ordinary loss after a jump out of that close again uses the ordinary rule.

Attach a consuming fulfillment handler only to the abandoned owner. Release a late value once on its owning thread. A late failure or failure ending a late value has no waiting caller. Observe the resulting promise too. The earlier rejection observer alone consumes no owner. An unread answer already held on close belongs to the first action in section 3.

**JS_ASYNC02.** “Promise resolution would unwrap this value. Put it in a record before returning or yielding it.” Refuse a known task or callable `then` at affected returns, yields or provider results. Use actual deliveries. Check a task result from a provider at its Call, even in `outer()` as a statement. For an async body use the result reaching Caller, including a resumed return, and locate the returning Leave. A body that only throws delivers no result. Check the actual JS shape. A free function or `$mN` is safe. Opaque external shapes use native resolution.

**Unstarted async producer.** Generate `guardInputs` only if `Start.closed` can owe input work. Otherwise keep the native generator byte for byte, with no added adapter, branch, helper or request. Keep guarded inputs outside the lazy body. Moves and calls transfer that same guard. The producer handles a single close. Its guard ends unopened inputs or delegates to the started iterator.

On unread loss mark closed, detach each duty before its checked end and execute synchronously on the owner thread, even on throw. Follow `FailedEnd` to the last error. `returnIterator` invokes the guard’s private synchronous end so failure propagates directly. Public return resolves done or rejects the last end error. The guard needs no optional throw method. Later closes have no work. First next instead transfers inputs once before entering the body. Forward every request to that same native iterator and preserve its queue.

## 7. Sequences

A synchronous sequence uses the [step form](#synchronous-step-objects) when eligible and a generator elsewhere. Use [synchronous requests](#synchronous-requests) for consumers. Check done separately from value. For a retained input end at Start, prime exactly once at a private empty yield inside its protection, before the first user operation. That yield implements Start. It never becomes an item. A generator without such work needs no priming. Early close uses return once. If a body error and a synchronous close error must leave by the close error route, write the checked next loop with explicit close in finally. Do not silently use native for-of precedence.

A native yield starts with no escaping error. Return enters finally. The sequence contract covers `next` and `return`. Programs cannot rely on `throw` of a native generator. Leave the generator unwrapped. Use [part 4](04-functions.md#8-control-flow) for each transfer, including a failed end on close. No search from yield to enclosing handlers or loops.

### Synchronous requests

Choose the native loop only for a dedicated internal iterator when the verified exits have no release of that slot and a failed request has no outer action to select. An exhaustive loop such as `for (const x of numbers(n)) sum += x` takes one step at a time. Never translate the loop to a callback. Keep explicit requests for a foreign source, pending close, early return with work, or a close that can replace a body failure. Use the existing request, delivery and close routes. No extra close follows exhaustion or a failed request.

### Synchronous step objects

Use a private iterator class for a counted pull with one yielding point. For example `for (let i:int32 = 0; i < n; i += 1) yield i` needs two scalar fields. The factory stores the start and limit. It executes no user body. A request returns the current value and advances the private position. The guard proves the increment fits. The step is total and unobservable except on the next request. Exhaustion is permanent. A return stores the limit as the position, making even an unopened iterator exhausted. Return a fresh result for every request and close. The computed method `[Symbol.iterator]()` returns the receiver. No public string can designate this method. Reserve Symbol in generated scopes.

Read the suspension facts at Start and Yield with `Verified.frame(start)`. Both need a single request delivery, no pending wait or outstanding work, and an empty route to the closer. Only Yield can have the ready item. Require exactly the input and induction places that the two frames keep, with no partial owner, address or supporting loan. The live set after Yield includes the counter. Do not derive a second live set. Match the lexical initialization, P24 loop guard, direct delivery of the counter, unit step and completion on the verified body before writing it. Share the counter proof with exact array builds. No speculative emission.

Keep a generator for waits, delegation, other live places, extra work, arbitrary control or any delivery or close this form cannot carry. Use the ordinary iterator convention for both representations. Storing and passing the object must preserve position, independent instances and early close. Measure these uses separately from an immediate loop.

## 8. Async sequences

For waiting Produce use `for await (const x of s) { use(x) }` when implicit return implements the supplied source end. Use the Advance source for the iterator. Expand the request as in part 4 when a rejected next must select outer work before the body can run. Run remaining actions in order. Exhaustion and failed next consume the producer. Continue finishes the round. Close once on early exit, after the item end.

For this native async iterator action only, if the body and close both fail, bind the body error to the failure route's error slot. On break or return use the close error. Keep later cleanup, loss of any pending result and the destination. A subsequent failure has its own route. Even with explicit iteration keep this same precedence.

Otherwise use the [explicit loop](04-functions.md#9-loops-over-values). Await return on early exit from a waiting loop. A queued return may wait indefinitely. After opening, nonwaiting release calls `returnIterator` once and observes without waiting. Never force cancellation. On unread foreign iterables use optional return without opening.

Convert items with an async generator and a native for-await loop. If the source has return, reuse the input guard for unread close. Public return waits and retains a rejection. The private end never waits. Opening transfers requests to the native generator. The loop closes on conversion failure.

### Waiting requests

Keep the forms in [part 5](05-tasks-and-threads.md#8-async-sequences). Wait once per request. Do not prefetch or add a promise round. Keep the first-request guard, the rejection edge and the specified choice of error when both the body and the close fail.

## 9. Results from other threads

A library delivers a promise or invokes its callback on the program thread. A worker message also arrives on that thread. Preserve the native promise and iterable when the payload representation agrees. [Part 6](06-libraries.md#values-of-a-native-file) gives the conversion rules.

## 10. Threads

Use the selected executor type. A selected body receives its hidden executor
when `needsExecutor(body)` holds. Use `needsExecutorValue(type)` for a
function value, `needsExecutorRequirement(id)` for an interface and
`needsExecutorRelease(type)` for an end. For externals read the closed
effects. Insert the hidden argument independently of receiver and source
argument positions. Preserve it in adapters, through an await and through
cleanup on a failed call. Do not infer this need from a promise result.

A receiver callback receives the actual receiver as its executor. For a
fresh callback without `launch`, `Targets.job` gives null. Pass the job
itself. With `launch` evaluate the selected ordinary call at the argument
site. The plain call returns the job. The fresh call returns a once-only
closure moving the job into launch. Pass that result unchanged. A rejected job or failed later input retires that
owner once. The selected launch owns the new executor, including shutdown.
The submitting body does not inherit that executor. Retire thread slots
on thread exit.

Use Node workers only for reached native implementations that preserve
the selected representation and ownership through the crossing. Retain
shared word identity. Diagnose a required raw address, missing executable
link or unsupported cross-agent payload at its first demand, before output.
A library implements job submission and synchronization through its
declared calls and ordinary checked bodies.

### Library entries

A JavaScript library has no second main. The first call that requires an
executor opens the platform Executor once for this loaded output on this
thread. The entry runtime module holds it. All modules of the output import
that one module. Two outputs have independent slot tables, even when both
use slot zero. A supplied executor always wins, including a nested callback
and a job on a fresh executor.

A change on an idle library executor starts a watch with the library's
checked turn. While active, changes wake that watch. At idle stop watching
without ending the loop, retiring its port or closing its executor. Escaped
callbacks, sequences and values released by a later entry retain access to
the same slots. Only the application path completes main and retires its
executor.

A referenced subscription keeps Node alive even with no timer deadline.
A wait without a reference contributes no liveness. A pending main with no
producer still reaches beforeExit and ends with status 13.

## 11. An entry that waits

[Part 10](10-machine.md#application-entry) determines the only entry.
The start module enables source maps before loading that entry. Wait
for the work owned by the selected launch on the current Node loop.

## 12. Tests

Call `both` from JavaScript with a rejected first argument and a pending second. Catch the returned promise at once. Resolve the second argument in a later turn. Require the first error at delivery and no early unhandled rejection. Delay the first request of a producer the same way. Check that the original promise still gives the error at delivery.

1. `test/output/emit/control/suspension.test.mjs` and `test/runtime/async` exercise the target checks, native output, synchronous and async yield close with a failing finalizer inside an enclosing catch (only the closer gets that error), stored early rejection, a late release that fails, background rejection, a return queued behind a request and failure priority in a loop. See [part 8](08-tests.md#3-shared-cases) for ownership of the tests.
2. `test/programs/start.test.mjs` runs programs with each form of `main`.
3. Use a receiver callback and a fresh job with both a plain and an executor-dependent supplier. Test a failed later argument, job rejection and cleanup on the receiving thread.
4. 100,000 items and tasks that are ready do not grow the stack.

## 13. Completion on the Node loop

Each `task.suspend` overload has its own external id. Link the invocation to
`runtime/async/suspension.mjs`. Keep the ordinary Promise result. Keep the
registration, callbacks and revocation state local to this subscription.

Register synchronously. Accept the first signal, even during entry.
Deliver by queueMicrotask after successful registration. A throwing
register invalidates the signal and releases all callbacks without
calling detach. Retire the entry before detach on delivery or close.
Closing a pending task also suppresses a queued result. End all owned
callbacks once. Preserve the incoming failure on delivery unless cleanup
replaces it. A second resume or a recursive close does nothing.
Give the owning executor the pending subscription and its question, when present.
The package decides when to ask and when to close. Return an idempotent
stop for this subscription, also used on abandonment. Preserve the native
Promise limits of section 6. Observe late errors. Never cancel an independent
host operation. An ordinary checked call in the package supplies the uncaught operation.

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

A callback can close its own subscription or another subscription.
Recheck ownership before using any queued delivery. Test that closing one
subscription during a callback leaves the other one's continuation live.
