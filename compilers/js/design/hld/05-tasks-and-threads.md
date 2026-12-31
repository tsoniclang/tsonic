# 5. Tasks, sequences and threads

Use the selected form, delivery and closing contexts. Native async functions and generators are the default.

## 1. Files

Use the selected body and its actual outcomes. Keep a reached call whose normal return is impossible. Locate a refusal at its supplied site, or at the owning declaration for an entry mismatch.

| Files                                                                             | Responsibility                                                                      |
| --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `selection/diagnostic`, `selection/async`, `selection/exports`, `selection/links` | target errors for the selected closed bodies and their boundaries                   |
| `selection/native`, `selection/conversion`                                        | actual changes to the representation of an item or result, independent of ownership |
| `tree/{expression,routine,statement}`, `printer/{code,module}`                    | native function forms, await, yield and iteration syntax                            |
| `emit/body`, `emit/expressions/{expression,calls,closures}`                       | ordinary start, task, capture and invocation                                        |
| `emit/suspension/resume`                                                          | immediate, ready, pending and resumed deliveries                                    |
| `emit/suspension/close`                                                           | unopened input guard and paused close                                               |
| `emit/cleanup/{entries,ends,release,unwind}`                                      | projected work, including displaced and late results                                |
| `emit/adapters/convert`, `runtime/async/{library,iterable}.mjs`                   | observe an owned promise, convert an actual payload, release an abandoned result    |
| `project/{start,emission}`, `runtime/{catalog,files}`                             | enter the selected application and include only reached helpers                     |

Use native promises and iterators. Include an observer or forwarding adapter only when an actual use requires it.

## 2. The frame

| Form in the program                | JavaScript                                                                               |
| ---------------------------------- | ---------------------------------------------------------------------------------------- |
| async function or method           | `async function name(…){…}` with the ordinary inputs, including the receiver of a method |
| async arrow                        | `async (…) => …` with its lexical captures and any release on the function value         |
| ordinary function returning a task | ordinary function returning the original promise                                         |
| async generator                    | unprimed `async function*` with the section 6 guard only for retained input ends         |
| synchronous generator              | `function* name(…){…}` with the same unopened input rule as the async producer           |

For an ordinary function that hands back a promise, a synchronous throw stays a synchronous throw. An async function runs its prefix during the call. A throw from its body rejects the promise even before the first wait.

## 3. Where a frame lies

Use the native activation. Read `SelectedBody.canSuspend` independently of form. For each `Suspension` follow the matching `cases` row. `Resumption.context` selects the outcomes at `point`. Keep its `live`, `support`, `outstanding`, `offer` and pending transfer through that case's deliveries. Preserve evaluated selectors. Resume after the completed child. A native local held by the activation needs no duplicate frame field.

There are only three reasons for assistance with native suspension.

1. `immediate.requiresInlineResume` requires inline completion where native await always queues a turn. Use the supplied producer and inline delivery at this site. A required turn remains a turn even when ready. Use no extra turn for an ordinary await.
2. `cancellable` requires a cancellation opportunity the native operation lacks, or the active delivery/closed path owns an outstanding operation or held offer that native return cannot discharge. Split only at this pause. Register the indicated request, publish the pending state before allowing wake, then consume exactly one allowed delivery or close. Observe a late completion and end any lost owner once. Preserve the selected error priority.
3. `SelectedBody.initial` has a closed path with input work before first request. Guard those inputs as in section 6. Never prime a generator to simulate its first request.

Expect native control throughout ordinary calls, producer loops and waits. The first two exceptions occur only at affected waits or offers. The third applies once per affected producer. Expect none for a scalar generator. These are design expectations, not measured rates. A retained task root or a rejection observer alone does not require a second activation.

On close, apply the current case's closed path. End outstanding work in its prescribed order. A native generator takes a close only after the request received the item, so the item belongs to the caller and EndOffer writes nothing. A close failure follows the named residual entry with closing active, retaining skipped handlers. No close path begins a new body wait.

Act at actual close. A queued return cannot interrupt an await or next. Never dispose a delivery that resumption has consumed.

## 4. Await

Keep a task directly in its await when its only consumer is the wait,
handoff and pending have no emitted work, the wait needs no independent
failure handler and the task has no separate release. Otherwise keep creation
and handoff before entering the wait's handler.

Write `Wait` as `await` except for the two pause-specific cases in section 3. A fulfilled native promise still resumes in a later microtask. The operand of a direct immediate await needs no intervening rejection observer. Preserve all earlier acquired operands through the actual handoff.

The wait owns one completed outcome. When the pending point is the wait
itself, entering suspension does not run that outcome. On fulfillment
establish the supplied result owner before executing its completion,
including for an ignored result. When the observation names the same
point it has already run. On rejection no result owner exists.

Observe stored promises on acquisition, including external transfers, before intervening work. `task.catch(ignore)` preserves identity and never converts. Capture a provider rejection only at the delivering await per part 4. A message changed from early to late before delivery yields late. Reuse an existing observation within the program.

Include fields, elements, captures, conditional results and owned arguments. In `await both(fails(),waits(20))` observe the first promise before the second call. At `async function both(a,b){ await b; await a; }` observe a on entry. A direct return transfers observation.

Use the selected publications for entry from JavaScript, including re-exports. Observe owned Task arguments before body work, in the outer routine before returning or guarding a generator. Do the same for owned promises received in a callback adapter after converting its arguments. Keep the original promise. Attach one nonconsuming rejection handler per owned argument on each entry. No registry is needed when the same promise crosses the boundary again. Internal functions need no extra entry work.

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

For `Start.background` attach one thread-owned continuation. End a delivered owner once. Let rejection or result-end failure leave the poll or end. The selected common frame offers it once on that executor, even after main. Bypass the caller’s catch.

At a call `Invocation.retainsTask`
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
executor last. Use the same observer and handoff as a background start. The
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

**JS_ASYNC01.** “Await this task, hand it on, or call it as a statement to run it in the background.” Read `SelectedBody.taskLoss` once. Report its `site`, optional mandatory `field` and `related` creation or field site, even across modules. A null answer cannot justify a refusal. Do not inspect guards or task-typed fields to reconstruct certainty.

For `const t = start(); if (p) return; await t` the ordinary return is refused. On a throw, on active close and on statically unknown disposal observe without joining or cancelling. In `async function* g(){ const t=start(); yield 1; await t }` clean close at yield takes this observation path. A later ordinary loss after a jump out of that close again uses the ordinary rule.

Attach a consuming fulfillment handler only to the abandoned owner. Release a late value once on its owning thread. A late failure or failure ending a late value has no waiting caller. Observe the resulting promise too. The earlier rejection observer alone consumes no owner. An unread answer already held on close belongs to the first action in section 3.

**JS_ASYNC02.** “Promise resolution would unwrap this value. Put it in a record before returning or yielding it.” Check `Outcomes.delivered` at the return, offer, wait or provider result. Refuse only a delivered layout that JS would assimilate, including a task or a callable `then`. A displaced return with no delivery has no such check. A provider delivering through a promise still needs it when the caller discards that promise.

**Unopened producer.** Read the closed outcome at `initial.point` in the given context. Emit an input guard only if that entry owes observable work. Store those inputs outside the lazy generator. A first request transfers them to the same activation. A first close detaches each duty before its end, synchronously on the owner thread, without entering user code. Pass the last failure to the closer. Further requests see a closed producer.

The synchronous guard implements next and return directly. For an async generator `guardInputs` provides public promise-returning requests and a private synchronous end for `returnIterator`. Opening delegates to the native queue. No early request or hidden empty yield is needed.

## 7. Sequences

Use `function*`. Check done separately from value. Native return enters finally. Keep the selected transfer on a failed end. The sequence contract needs next and return. It does not rely on a generator's throw method.

### Synchronous requests

Use `for (const x of numbers(n))` when the supplied request, delivery and early close agree with native iteration. Preserve independent iterators, one request per round and the observable position after a break. Use [the explicit request loop](04-functions.md#9-loops-over-values) for an incompatible close or failure priority. A sequence of a library is only an iterable. That loop opens it once with `openItems` or `openAsyncItems` at its first request, and the iterator takes the home of the iterable, so an early exit returns the iterator. Never replace a producer with a callback or infer a counted iterator by inspecting its body.

## 8. Async sequences

Evaluate the collection once and complete its source handoff before
opening an iterator or requesting an item. A temporary receiver can end
at that handoff. Preserve the produced collection across this cleanup.
No request can run when the handoff fails.

A native loop can also own an iterator without an ordered region. Inspect
each selected entry for its source scope. Apart from empty entries the only
action must be the infallible end of the whole iterator itself, with no guard,
write, installation or following work. Require silent source handoff and a
request that needs no explicit work before assigning the end to the loop.
JavaScript does not return the iterator when the request itself rejects.
Use the iterable expression once in the header when the loop alone owns it.

For a waiting producer traversal use `for await (const x of s) { use(x) }` when implicit return implements the supplied source end. Use the Traversal source for the iterator. Expand the request as in part 4 when a rejected next must select outer work before the body can run. Run remaining actions in order. Exhaustion and failed next consume the producer. Continue finishes the round. Close once on early exit, after the item end.

The last failure wins, as in every release: if the body and the close both fail, the loop fails with the close error, given by `Traversal.close.failed`. JavaScript's own `for await` keeps the body error instead. So write it only when the body and the close cannot both fail. An awaited rejection counts as a failure on both sides. Example:

```ts
async function* rows(): AsyncSequence<int32> { try { yield 1; } finally { throw new Error("closing"); } }
for await (const row of rows()) { throw new Error("body"); } // fails with "closing"
```

Otherwise use the [explicit loop](04-functions.md#9-loops-over-values). Await return on early exit from a waiting loop. A queued return may wait indefinitely. Never force cancellation.

For an ordinary `AsyncSequence` end use `EndValue.mayWait`. Call return once on the current iterator or, before opening, on the unread iterable itself. Never open it for release. If return is absent, continue immediately without an await. When permitted, await the public return before the next action. A synchronous throw or an awaited rejection takes the supplied failed-end route and replaces any pending error. The iterator close of a loop has the same rule.

In a synchronous body or during an actual close use the private synchronous end where available. Otherwise start return without waiting. A synchronous throw follows the same failure route. Leave a late rejection of return unhandled so Node can report it. Do not attach a rejection observer to that return. Keep the task observers in sections 4 and 6.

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

Distinguish the executor loan of the selected external adapter from the
native signature. Pass the caller's executor to the adapter when
`needsExecutorExternal(id)` holds. Only an explicit native executor effect
adds that argument to the host call. For an ordinary host callback close
over this loan for invocation and retirement independently, even when
all payloads pass unchanged. Host arguments, including extra arguments
and rest elements, cannot supply the loan. A callback with an explicit
executor rule keeps its selected provider. A receiver or fresh executor
must never be replaced by a captured caller.

For every callback read its formal timing, multiplicity, retention and threading, then `Invocation.suppliers` including separate call and end executor requirements. A receiver callback gets the actual receiver as executor. For a fresh callback pass the selected job or launch wrapper at its original argument position. A wrapper moves the job once into launch. A rejected job or failed later input retires the owner once. The selected launch owns the new executor and shutdown.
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
