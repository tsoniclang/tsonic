# 5. Tasks, sequences and threads

[The checked program](../../../shared/design/HLD.md#5-core-program) defines meaning. [The target interface](../../../shared/design/hld/writers.md) supplies target queries.

The checked frame controls execution between suspension points. The selected package controls scheduling and shutdown. [Part 10](10-machine.md#3-driver-and-external-evidence) gives the ABI.

A task with no possible pause runs eagerly to its typed result. A suspending task or producer needs the [selected native activation](writer.md#choosing-a-runtime-frame). Close an outstanding task even if nobody awaits it. The [P34 probes](../measurements.md) do not establish equivalent scheduling and close for a platform coroutine.

For `const t=start(); return` close the pending owner at its checked end. For `start()` as a background transfer, hand off the owner at the background handoff. The two have distinct actions.

Apply the [root frame contract](../../../shared/design/hld/writers.md#pending-frames) once per independently driven task or sequence. A root passed through Background keeps its single registration. Keep a nested await in the parent’s typed child storage. Pass the root wake to the active leaf. Publish the waiting state before enabling it. Invalidate a retired leaf before the next one can signal.

Use the selected frame body and its checked result fields. Poll on the owner and return true at completion, false on an owner wait and null on a foreign wait. Recheck on every poll. Only the Send wake crosses a thread. The package owns liveness, polling order and retirement. End closes pending children or releases the unread answer exactly once, on the owner.

## 1. Files

The selected body supplies canSuspend, initial and each Suspension. A pause names its ready, pending and resume points and the waiting and closing cases. Choose frame fields from the ordered storage answers, then emit the statement and expression tree once. No numbering pass over control or scan of variable mentions.

| File | Owns | Excludes |
| --- | --- | --- |
| `selection/frames` | the name and number of each waiting or yielding body and each selected suspension adapter | the frames |
| `emit/frame/bindings` | native fields for suspended homes and backing | determining lifetime |
| `emit/frame/events` | select the actual outcome using point and context | inferring a resume position |
| `emit/suspension/resume` | preserve a pending request and resume at delivery | polling policy |
| `emit/suspension/close` | unopened and paused close | selecting which owners survive |
| `emit/types/activation` | native frame, step and source entry | repeating the body |
| `emit/types/sequence` | typed dispatch to a generator or native producer | choosing a source |
| `emit/statements/exits` | save and restore a pending transfer across a finalizer | revisiting the finalizer |
| `emit/types/frames` | native dispatch by frame kind to step or close | scheduling |
| `runtime/async/producer` | one native sequence frame with its source and typed step | |
| `runtime/async/frame` | `Base`, `Keep`, one step and the close of a frame, `Task`, `AsyncSequence` | |
| `emit/adapters/driver`, `entry` | selected start, caller and receiver executor arguments | discovering execution services |
| `emit/adapters/runtime`, `emit/adapters/subscription`, `emit/suspension/resume` | registration, typed answers and transfer | package operations |
| `runtime/async/task` | typed result and revocation state | worker policy |
| `project/start` | the start of the program | |

## 2. The frame

Bind the selected owner executor for close separately from the step input. An immediate task uses `NoneType` for its step but can return a task whose unread result needs the owner on close. A proven inline close takes `NoneType` even in a mixed program. Its dispatch includes only frames that can close without a loan. Use the same empty input for a synchronous producer and its visitor when no executor is required. Borrow the executor only for demanding steps, closes and request starts. Where the frame type is erased, pass the generated thin step or close function that dispatches by frame number. Register a wait through the chosen task subscription. The common driver owns scheduling. Follow the active child links iteratively for delivery and cancellation. Close an unread result exactly once before the enclosing cleanup.

Each typed record holds only needed control state, active request or offer, delivery, pending transfer and live fields. Transfer owned inputs once into their homes. A producer waits for its first request. A task begins immediately. A failure reaching the end of an immediate task, including one from cleanup, becomes the failed result of the task. This applies to both ordered and general cleanup. Thread the selected implicit inputs according to Signature.

- **Storage.** Keep a frame local only where its selected lifetime permits that representation. Independent admission or a right needing stable backing uses a stable typed owner.
- **Field selection.** Use Storage.suspended, support and the actual Resumption.live, support, outstanding and offer. Retain the precise live parts and their evaluated coordinates. One field can serve successive activations of one binding only when the previous occupant has left.
- Apply the suspension rules, equally to named, reassigned, temporary and loop loans. For `use(rows()[at],await step())` save the backing, rights and evaluated index. Pin or reproject with the same authority, parents first, without repeating any effect or check. Keep support through the last use or end on immediate or delayed delivery, failure, loss and close.
- A saved function descriptor retains its environment by the native convention in [part 4 §6](04-functions.md#6-function-values).
- Reserve `base`, `step`, `drop`, `Executor`, `StepInput` and `self` before naming frame fields. Each field is also an input to the fieldwise initializer. Mojo 1.3 treats `self` as its receiver even in backticks. A binding with a reserved name gets a free numbered name at construction and keeps it in every step.
- **Storage.** `Keep` holds a whole optional value. Its final native destruction may see only automatic residue. Take any precisely timed owner before that. Follow the supplied actions, flags and live parts for each separately stored occupant under [part 3 §12](03-loans-and-releases.md#12-typed-homes-and-remaining-operations). Build the empty frame first. An unread delivery remains with the outstanding request. The ready home at Yield has a single occupancy.

- At an actual pending edge follow the projected changes for that edge. The physical occupancy of automatic storage can differ from its logical duty. Keep explicit occupancy for a typed field that may be vacant. Never clear a backing ahead of its last dependent use.
- The step produces a wait, an offered item or a completed result, with failure by raises. Use the same terminal contract for the examples in [readings 9 and 14](body-readings.md#9-an-await-in-a-loop). An item is converted to the element type of the sequence before it is offered. The base of a generic frame is addressed with its concrete type, for an offer as for a result.

### Origins of stored fields

Choose origin parameters from the stored homes and the typed result, outstanding request and input fields. Include only origins actually used by those fields. A saved position contributes no reference.

Use the same representation as the field. A scalar read passed by value adds no loan. A reference contributes its actual access and the parameters of its pointee. A mutable reference into an environment adds a change origin even if the environment has no parameters. Follow typed containment from the child to the parent, separately for request frames and unopened records. A traversal using only the unopened record brings no parameter from an absent request cell.

Use the resulting pair of read and change requirements at the declaration and every reference to that type. A step over a concrete frame can use `self` directly. Check a task with a local list and a child that returns a number, a frame storing a real loan and a synchronous generator with different input and step storage. Verify the delivered values and the order of ends.

Use [part 3A](03a-projections.md) for saved loans.

**Points.** Use the identity of the selected continuation and context. A sole pending child can encode the next entry by its presence. More than one site can require a native discriminator. Numeric ordering of event positions never represents source order.

For `try { return make() } finally { await tick() }`, preserve the pending owner and the waiting context of the selected exit. Restore the delivered value or error exactly once. A locally handled failure in tick keeps the return. A superseding error or cancellation uses the corresponding residual end for the pending value. Closing in a finalizer resumes at its closed entry. Shared can list a way into the finalizer that no value takes, such as the failure of a call that cannot fail. The end of the finalizer is then reachable, but not on this way, and the entry has no outcome. The finalizer is not written for it.

**The way back.** Enter only the part of the native control containing the saved continuation. Structure guards around the already emitted blocks. When a producer resumes after its offer, continue at the increment, skipping the earlier test and preparation.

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
            if frame.base.head.closing: return close_at_1(frame, executor)
            resume = 0
        frame.i.at() += 1

On a fresh entry execute the prefix, test and offer. On resume execute only the continuation and then the next ordinary iteration. Preserve a handler's bound error in its own home when that handler can pause. A resumed loop step executes only its remaining work before returning to the test. A source finalizer has one body and a separate saved reason for each active invocation.

**After the end.** A terminal result or failure remains provisional through the selected cleanup. Where terminal paths share their residual suffix the driver calls the consuming close method exactly once before publication. Other paths perform their own distinct work and hand over only the common remainder. An ended activation never runs its step or close again. Retire storage after the last required delivery and end.

For the generator in P11, compare `tasks/P11_s2b` and `tasks/P11_s2d` with the [probe commands](../measurements.md). Each run sums the same values.

| ns for each round, 200 million rounds | |
| --- | ---: |
| plain loop without a generator | 0.64 |
| iterator written by hand | 0.67 |
| written loops with skipping, inlined | 0.83 |
| one loop over states | 1.17 |

Keep structured loops and a resume number. This exposes the loop to native optimization while retaining the exact request boundary. A central dispatch loop over every source operation would also tax runs with no real pause. No second native coroutine path. Historical P11 numbers describe that probe only.

## 3. Tasks and frames by number

At the first pending wait of a retained start, admit one root without
an independent liveness claim. Keep its result or failure for the owner
after retirement. Before a later await takes over, revoke the old wake.
Only the waiting chain may then poll the task. Every child was taken
over before it was linked. A registration left on any member of the
detached chain is an internal fault and aborts before cleanup.

A task returned by a producer can still belong to the caller while
the producer ends. A typical handoff looks like this.

```mojo
var pending = invoke(loop)
try:
    producer^.release(loop)
except failure:
    pending^.release(loop, closeframes)
    raise failure^
```

Before attaching a child, any cleanup at observation or handoff uses
the ordinary saved operand. Both an exceptional end and the successful
attach consume that same home. Only a direct handoff with no intervening
cleanup can use the child link as the sole storage.

When one answer lets the waiter take over another task, a poll
continues down the new branch before it can report a pending leaf.

```mojo
if not head.answered:
    if not head.inner:
        return False
    break  # descend to the new leaf
```

The new child can have a delivered subscription whose notification
went to its former registration. Revoking the registration consumes
that queued turn. The payload still belongs to the subscription.
The current poll follows the link and observes it. A leaf with no
answer returns control to the executor. This needs no recursive step
and no additional notification.

At a successful Call read Invocation.retainsTask. Both direct
and indirect calls and external results pass through the same admission
rule. The two checked callbacks share one owner cell. Publish the frame
only after the selected driver returns both rights. Transfer wake and
stop once, then consume the empty record as for a source unpack. This
also applies when Mojo passes both functions in registers. Clear the
cell and the wake before invoking or ending stop. The selected owner enters poll
and end with their checked executor demand. Never park an executor loan.

On refused retention close the chain inside out, keeping only the root
storage for the failed answer. A failure from close replaces the original.
A background transfer always goes through the frame, even for a ready
answer. Return its stop to a callable user. A statement ends the right
without calling it and gives an admission failure to the selected report
function. Only the common frame handles a failure after publication.

A task makes progress without being awaited. In this example A must go on although `main` waits for B:

    const a = signalAfterTimer(event);       // awaits a timer, then signals
    await waitFor(event);                    // B
    await move(a);

The handle carries the result type, kind and live claim. Dispatch by kind because a single result type can come from a local routine, a method, a closure, a native producer or a subscription. Give each reached producer its own typed entry. Do not inspect a result value to choose a producer.

Use typed storage for parked owners and for successful results. The package alone issues and invalidates tickets. The writer carries the checked stop and wake rights. A handle moves through arguments, returns, lists or interfaces without moving its frame. Never publish an address as identity.

On completion publish the typed outcome before waking the waiter. A task may complete without any waiter. Preserve its outcome until taken or closed. A waiting frame owns one awaited handle and one waiting point. Recheck readiness on entry. Clear the holding on take. A failed body delivers an error at the original await. A failure while closing follows the end route. Never step a terminal frame.

### Background calls

Distinguish the core `Background` transfer from the callable
`task.background`. The former has no failure edge. The common frame body offers a failed admission, its replacing end
or a later task failure on the owner executor. Keep the offer out of
the caller's catch. Take the failed
handle once. On success let its consumed release discard any unread
typed result. The callable operation still propagates an admission
failure to its caller and returns a stop right only on success.

## 4. Await

- Consume the selected task once at Wait. Read Suspension.immediate, turnRequired and cancellable separately. An immediate result still observes a required scheduling turn or cancellation opportunity.
- Preserve the child, live parts, selectors, supports and context before yielding. Apply pending changes only on that edge. A queued resumption skips handoff and earlier evaluations.
- **A branch of an expression that waits.** `a && await b()`, `c ? await x() : y`, `v ?? await w()`, the keys and the guard of a `match` arm run a second time from their start when the frame goes on. So the choice stands in a variable at the start of the step, the test runs only when the step does not come back into the branch, and the branch is entered for the states of its own waits or by the choice. This is the form of an `if` statement with a wait. The result of the expression stands in a `Keep` at the start of the step, or in the variable of the choice for a truth value. Everything behind the join starts a new part of the step. The walk in `selection/flow/order` finds these expressions before anything is written, so a branch without a wait keeps the short form.
- **The item of a yield** stands only in the base of the frame. `EndOffer` ends it there, and only where nobody has taken it: `if self.base.value.there(): self.base.value.take().release()`. The saved operand of the yield has no field.
- At the chosen delivery, take the result or failure once and use the supplied outcome. Keep an early error for its owner. Notification alone cannot consume it.
- Poll from the root to the active leaf. On delivery follow waiter links iteratively to the next pending child or the completed root. No parent resumes recursively.

## 5. The loop of a thread

The selected package owns turns, wake order, waits, idle accounting and shutdown. A native adapter receives only the executor specified in its closed signature. Do not create an independent queue or retain a caller loan in a worker. On the owning executor, associate each pending continuation with its typed holding. Complete or revoke it once. Keep the identity through reentry and never hold a lock across a callback.

### Suspension

At either selected `task.suspend` id take the registration, detach and optional reference predicate. Register once on entry with an owned completion function. A signal during registration is pending until registration returns. If registration throws, invalidate completion, retire any signal and end the callbacks without calling detach or the predicate. The registering code unwinds its own partial work.

Accept the first success or transferred failure. A duplicate or retired signal ends its payload. Deliver on a later owner turn. Invalidate the continuation before detach, call detach once before delivery or on close and apply the usual last-failure precedence. Reentrant close cannot detach twice. Cancel only this subscription and dispose of any undispatched outcome.

A missing reference predicate counts as true. Otherwise query the live predicate on the owner outside any guard before deciding to wait, again after a turn that may change it. Revalidate the ticket after reentry and recheck queued work. False removes only this contribution to liveness. Preserve the pending task, notifications and independent claims. A failing predicate offers its error to the same first-outcome path. End the predicate once when the wait stops being pending. Never poll it or call it after a signal, during detach or after close.

## 6. Closing

Use `Frame.close` on the owning thread. Close and resume are mutually exclusive. After package retirement, disconnect notifications and reverse the child chain once before running user cleanup from leaf to root. Detachment alone consumes no request, item or answer.

| Native state | Entry and first action |
| --- | --- |
| Before first request | Use closed at initial.point. End the held inputs without entering the body. |
| Pending task or sequence request | Revoke and detach. Consume the exact outstanding child in its saved context. |
| Unclaimed offer | Follow the applicable EndOffer. Clear occupancy before ending the item. |
| Claimed offer | No item remains to end. Follow the rest of the closed route. |
| Ended | Never repeat close. Dispose a still-owned result separately. |

During close a failure passes the handlers enclosing the suspension. The resume labels emitted inside the protected body identify that boundary. A handler inside cleanup still receives its own failures. During ordinary advancement the same enclosing handler remains active.

**A deep chain.** Drive child closes iteratively, preserving each parent continuation. A failed end uses the projected residual departure with closing active. Continue through the remaining work and propagate the last escaping failure.

## 7. Sequences

### Consuming a synchronous sequence

The producer ABI holds its input record until the first request. Unopened close uses the closed outcome at SelectedBody.initial.point. A request is a single transfer to the typed producer. Restore its handle only when another request is possible. A producer behind a field, input or choice has the same convention.

On Offer deliver the prepared item once. Keep it in its typed home until acceptance or rejection. The accepting consumer acquires it at the stated delivery point and uses the supplied rights. The unaccepted path follows EndOffer. A normal request resumes at the indicated continuation. A producer entered through a function value has its own selected routine, never a copy of the consumer's statements.

End each round's remaining duties before the next request. Continue reaches request and break reaches the selected close after intervening cleanup. A return in the loop preserves its value through close. A failure from close can displace that value only along its supplied departure. A native producer uses the same request and consuming close contract. See [the synchronous example](body-readings.md#10-a-synchronous-producer).

### Requests

Use a direct next call for a synchronous request and a held child for a pending one. Retain the original typed source, item and checked result. Absence means exhaustion only on the corresponding outcome. A failed request must not be mistaken for exhaustion. A native request with no selected failure outcome cannot introduce a new source failure path.

## 8. Async sequences

An async body can wait for a task or a producer request. Use the actual outstanding case. A task receives a value or error. A producer receives an item, exhaustion or error and may require another request. A queued response restores the same selected context. Detach the actual request on cancellation. Never consult an unrelated task field. Observe the supplied close edge and any required turn even for a ready result.
## 9. Results from other threads

A selected external owns its worker, queue, wake mechanism and any native completion port. Preserve its declared thread, retention, failure phases, callback bounds and transfers at the link. No foreign thread enters a borrowed Mojo frame. For a worker outcome keep one typed success or the original failure including its source, native payload and offered state. Consume it on the owner or retire it once if no longer deliverable.

For a package using a shared publication cell, keep one typed result protected through each test, publish and take. Unlock before notification or cleanup. Publication precedes notification. Keep the submitting claim independent of the worker's right. An early poll leaves it live. A late notification cannot recreate it. A dedicated join retests under the lock. No loan of the result slot spans a condition wait. A worker with no receiver still ends its result. The target selects no job API by name.

## 10. Threads

A thread owns its executor and all frames on it. A job never receives the submitter’s executor implicitly. Preserve the shared thread and region proofs for every supplier and captured value. Send and Sync are evidence at the shared boundary. Do not infer them from native layout.

Pass the scope body by read loan. Its adapter borrows the selected executor
if needed. Keep the adapter and its loans until
every registered worker joins, including on body failure. Use the first
worker failure in registration order before resuming the body exit.
Only the checked caller ends the scope body.

For a receiver-bound job the shared selection names any private entry
in `Invocation.scopedWorker`. Pass the original job and its origins to the
receiver. The transfer for a selected entry consumes the job on the worker
thread and passes it once to that entry. It owns invocation and release on
success and failure. If the receiver refuses the job before entry, the
unstarted transfer still owns its cleanup. With no selected entry use the
direct, executor-free dispatch even when other jobs of that callable type
need an executor. Keep both forms distinct in the module's transfer types.
Do not retain a submitting executor, test demand again or change the
receiver's native signature.

Thread and process slots are package-owned. Preserve the selected native ownership and failure protocol. End the executor before retiring its thread. A pool job ending does not retire thread storage. At true thread exit reject new claims, consume initialized cells in reverse publication order and keep the last failure before handing the outcome to a joiner or reporting it. Retained process roots must remain live for detached readers.

## 11. An entry that waits

Use the selected synchronous zero-argument start exactly once if present. It is the ordinary checked launch of main. A synchronous application without launch demand calls main directly. A library exports only its selected signatures with caller executor loans where required. No second launch, search through main, private driver construction or branch on the source name.

The selected launch body owns draining. If a failure escapes direct main or start after shutdown, the process entry reports the final error once on stderr with first line `Error: <text>` and exits 1. Preserve execution of main, outstanding background owners, a rejected failure, cancellation of remaining work, handlers and cleanup in the order of the selected bodies. The common frame body offers the original detached failure. Do not offer it again after a claim. Preserve shutdown replacements and final status. No target listener table.

## 12. Tests

| Boundary | Native trace and generated source |
| --- | --- |
| Entry | synchronous main without launch, eager async entry, a zero-input external demanding an executor, library export with and without that demand, cleanup as sole demand |
| Subscription | both overloads, synchronous signal, signal then throwing register, throwing predicate, changing reference, duplicate, close before dispatch, detached late reply and two independent waiters |
| Ownership | mixed producers of one result, no waiter, unread success, delivery error, close during detach, stale generation, cancellation while the parent has a pending return |
| Producer | zero requests, eager work only on first request, ready and waiting Advance in a body that also awaits, early break, failed close and deep close chain |
| Threads | plain and fresh jobs, transfer refusal after another operand fails, worker failure and late success after cancellation, thread retirement failure before join |
| Programs | console, streams, HTTP/2, DNS, filesystem promises and bounded workers on the installed command with its runtime. Verify actual entry before attributing a refusal to a worker. |

## 13. Thread jobs and background owners

Supply an owned job once. Retain the original when a later argument has yet to complete, then follow the checked transfer cut. On refusal the responsible owner ends it once. Preserve captures even when the job is never invoked. A close or result callback takes its own claim before reentry. A transferred Background task stays owned beyond the caller’s return. §3 gives its admission and failure paths.

In native queue integrations exercise startup refusal twice, successful execution by a remaining worker, ordered claims, close during submission and single disposal outside the lock. Preserve the package's bounds on scheduled work and its independent completion path. No native policy is implemented by the writer.

A foreign function can invoke a job on a thread of its own. The job then has
no caller that supplies an executor, and the checked program gives it a launch
of its own where it needs one. Another value of the same function type can
still take the executor of its caller. The dispatch of such a type therefore
has a second method, `launch`, without the executor parameter. It holds the
alternatives that need no executor. An alternative that needs one cannot reach
this thread, and its branch reports an unreachable state. `launch` exists only
for function types at an input whose executor is fresh, or at an input bound
to its receiver, whose jobs run on workers of that receiver. All other types keep
the single method `call`.

## 14. Bounded library calls

Use Invocation.suppliers in Call.inputs order, with the receiver separate. An empty set proves absence. Null means unresolved. Preserve each selected invocation and its separate callExecutor and endExecutor. The receiver convention borrows the designated executor for the synchronous callback. A fresh worker starts under its own launch. Preserve admission failure, multiplicity and release at their actual cuts.

Only a registered launch admits a private driver module. Read Facts.driver, the implicit inputs and Invocation.requiresExecutor. Use Invocation.retainsTask at the producer and the pending-frame contract for registration. Neither an adapter nor a worker searches for a supplier.

## 15. Typed frames and workers

This section accounts for the other 70 runtime lines of
[part 3 §12](03-loans-and-releases.md#12-typed-homes-and-remaining-operations).
The additional 14 direct platform calls below are a separate count.
Review of a handwritten file fixes its contents at a revision. Only
an exact boundary decision can admit an operation.

### One owner for each frame

Keep the producer number and the existing typed stores of §3. A
contained frame uses its actual local or field until the checked end.
An independent frame uses the selected typed owner. For a queued
continuation use the package ticket with its kind, slot and generation.
Check all three and liveness before each lookup, including a wake
after reuse. Never reissue a generation that can still be observed.
A stale notification cannot drive the new occupant. A broken internal
link follows the existing fault route. Do not add a second registry or
derive ownership from the ticket.

During a step project the actual typed frame. End the access before
reentry, a wait or a change that can move its storage. Retain the
selected owner and position of [part 3A](03a-projections.md) when the
loan survives. Resume from those fields, including at close. No cast
from a common prefix can establish the frame type. Retire once after
the last stop, delivery and end obligations have been handled. A
revoked ticket cannot invalidate a separately retained outcome.

| Runtime module and lines | Lines | Owner and required form |
| --- | ---: | --- |
| `async/frame` 4, 156, 164, 166, 167, 177, 178, 180, 186, 194 | 10 | Choose typed contained or independent storage once. Construct before exposing it, use the same concrete type at entry and retirement and end only initialized fields. A contained frame has no independent allocation to free. |
| `async/frame` 200–202, 204 | 4 | Transfer the unopened typed record once by §7. Failure or early close consumes only the still-owned inputs. No read after take. |
| `async/frame` 210, 224, 233, 248, 294, 470, 485, 499, 509 | 9 | Recover the typed entry for request, step, close and each waiter link. Detach before cleanup, preserve iterative close, the last failure and the outstanding result. Do not store a borrowed header across a callback. |
| `async/producer` 105, 123 | 2 | Borrow the concrete visitor under §7. Carry its actual context and access through the one dispatch. Neither side converts the context to an erased pointer. |
| `async/pool` 8, 26–28, 52–54, 60–62 | 10 | A typed job contains the owned inputs. Select by its real kind. Transfer once to a successful start or consume the unstarted owner on refusal. The job entry and the unopened end take mutually exclusive paths. |
| `async/pool` 108, 131 | 2 | Protect one optional typed outcome with the same lock for publisher and joiner. A shared claim retains the cell. Only the lock grants mutation. End all projections before waiting. Recheck the predicate on return and take once. |
| `async/pool` 218, 219, 228, 229 | 4 | The pool and its workers hold typed claims on one stable owner. Close admission and detach the unclaimed suffix under the lock. Release it outside the lock. Reclaim storage only after the last worker relinquishes its claim. |
| `async/pool` 354, 360–362, 374, 384, 402, 405–410 | 13 | Use the package thread scope and its explicit open or retiring state. Detach once, prevent recursive reinstallation during retirement, and keep thread and process owners distinct. Never use a key address as a sentinel. |
| `async/pool` 417–419, 431–434, 442, 445 | 9 | The closed type selects its own cell. The package records successful publications in order, including nested initializers. Roll back an abandoned claim. Drain in reverse publication order on true exit with the §10 failure rule. |
| `async/inbox` 5, 25, 26, 34, 52, 53, 61 | 7 | Use an owned sleeping lock and condition with a stable identity. Keep both alive while any waiter can use them. Never allocate guessed native storage, adopt its layout or free it under a waiter. |

### Captures of a suspended closure

A capture that the plan keeps in the frame has a field there. If at least one capture has none, the frame holds the address of the environment in the field `captured`, and each step reads those captures through it. The wrapper fills the field when it creates the frame.

### Replacing the 14 direct calls

Apply [the platform boundary](08a-dependencies.md#platform-boundary)
to each operation. First use a public facility of the pinned Mojo
standard library, including experimental modules, if it implements
the whole contract. Use the common ets implementation for the policy
already in `common/src/threads`, `sync` and `executor`. Only a missing
primitive may go through the shared ets library built for Rust and
used there too. Prefer its existing operation. A new entry needs its
own core row before use, with fixed name, widths, ownership, status,
affinity, failure and release proof. No row here permits a C call.
Remove the corresponding imports, callbacks and representation once
their last uses go. Apply the same rule to platform package helpers.

| Current direct calls | Count | Replacement obligation |
| --- | ---: | --- |
| `async/inbox` 28, 32, 38, 42 · `pthread_mutex_init`, `pthread_mutex_destroy`, `pthread_mutex_lock`, `pthread_mutex_unlock` | 4 | Keep a typed lock owner. Handle creation failure before publication. Preserve exclusion, reentry behavior and one release by the holder. Destroy only after the last use. A spinning lock cannot implement a sleeping wait. |
| `async/inbox` 55, 59, 65, 68, 71 · `pthread_cond_init`, `pthread_cond_destroy`, `pthread_cond_wait`, `pthread_cond_signal`, `pthread_cond_broadcast` | 5 | Bind the condition to the right lock. Enroll and relinquish the grant atomically, reacquire before observing state, retest on every return. Publish before notification. Preserve one versus all and wake every waiter on shutdown. |
| `async/pool` 78, 82 · `pthread_create`, `pthread_detach` | 2 | A successful launch transfers exactly one typed job. Preserve independent progress, scoped join, detached claims, dedicated completion and startup refusal. After launch no later failure can return the job as unstarted. |
| `async/pool` 333, 338, 341 · `pthread_key_create`, `pthread_getspecific`, `pthread_setspecific` | 3 | Select the actual current thread's scope. Isolate threads across reuse of an executor, admit nested initialization, preserve failure and retire even on an external thread's true exit. No per-job retirement of a pool thread. |

A Rust worker can own Rust requests and deliver owned replies to the
submitting executor. It cannot enter Mojo to run an arbitrary Mojo job
or thread destructor. For a dedicated Mojo job that must run while the
submitter sleeps, a reply on that submitter would change progress. If
the pinned native facilities cannot supply the required entry or exit
hook, return that concrete program and missing facility to core. Do not
turn a thread into a synchronous call, drop foreign-thread retirement
or route a callback through an unapproved bridge.

### Completion

Change each producer, storage form, dispatch, close and last consumer
together. Inspect runtime, generated code and package boundaries under
part 8A, including indirect aliases, calls and the separate origin
spellings of part 3 §12. Preserve negative cases and shrink the open
inventory with each removal. Do not count a file approval as a
primitive decision.

After the batch exercise a ready and a parked result, a late wake after
reuse, recursive close with a failing end, a never-started sequence,
an indirect visitor with changing captures, and shutdown during
publication. Include two refused starts and one surviving worker,
an abandoned receiver, multiple waiters, a scoped failure and two jobs
sharing one real worker thread. Verify order, worker identity, balanced
claims, correct retirement and the last failure at both optimization
levels with the host memory check. Measure any proposed hot-path
regression with the same inputs before adopting it.
