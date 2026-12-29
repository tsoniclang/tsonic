# 5. Tasks, sequences and threads

[The checked program](../../../shared/design/HLD.md#5-core-program) defines meaning. [The target interface](../../../shared/design/hld/writers.md) supplies target queries.

The checked frame controls execution between suspension points. The selected package controls scheduling and shutdown. [Part 10](10-machine.md#3-driver-and-external-evidence) gives the ABI.

Each async body or generator has a frame. An outstanding task can be closed even if never awaited. The recorded Mojo 1.3.0 [P34 probes](../measurements.md) did not establish disposal of an unawaited coroutine with owned inputs. Some nested awaits also failed to build. Use the single implementation below. See [the upgrade criteria](../HLD.md#when-to-use-mojos-native-async).

For `const t=start(); return` close the pending owner at its checked end. For `start()` as a background transfer, hand off the owner at Background. The two have distinct actions.

Apply the [root frame contract](../../../shared/design/hld/writers.md#pending-frames) once per independently driven task or sequence. A root passed through Background keeps its single registration. Keep a nested await in the parent’s typed child storage. Pass the root wake to the active leaf. Publish the waiting state before enabling it. Invalidate a retired leaf before the next one can signal.

Use the selected frame body and its checked result fields. Poll on the owner and return true at completion, false on an owner wait and null on a foreign wait. Recheck on every poll. Only the Send wake crosses a thread. The package owns liveness, polling order and retirement. End closes pending children or releases the unread answer exactly once, on the owner.

## 1. Files

The shared verifier supplies `reached` separately from `completes`. Only reached suspensions are numbered. An unreached operation adds no frame storage, loop registration or background work. A reached call without a return still runs.

Enumerate selected executable work with nextReached. Keep structural walks separate. Assign a point number only to a reached Start, Await, Yield or waiting Produce with a possible suspension. Do not stop a scan of all written operations at an unreachable sibling.

| File | Owns | Excludes |
| --- | --- | --- |
| `selection/frames` | the name and number of each waiting or yielding body and each selected suspension adapter | the frames |
| `emit/slots/point` | the points of a body in their order, and which blocks and operations contain some | the statements |
| `emit/slots/mention` | where a body uses each slot, before or behind a point | |
| `emit/slots/home` | what stores each slot: a variable, a `Space`, a `Keep`, a field of the frame | when it is filled |
| `emit/control/resume` | the way back to a point: groups of statements and their tests | |
| `emit/control/suspend` | `Start`, `Await`, `Yield`, `Advance` and `Background` | |
| `emit/slots/field` | the names, types and first values of the fields of a frame | what is a field |
| `emit/types/activation` | the struct of a frame, its `step`, and the function of the source that makes it | the body |
| `emit/types/sequence` | typed dispatch to each selected generator or native producer | |
| `emit/values/guard` | the statements around the body of a `try` with a finalizer | the finalizer |
| `emit/control/finalizer` | the ways that lead through a finalizer, and how each goes on behind it | |
| `emit/types/frames` | native dispatch by frame kind to step or close | scheduling |
| `runtime/async/producer` | one native sequence frame with its source and typed step | |
| `runtime/async/frame` | `Base`, `Keep`, one step and the close of a frame, `Task`, `AsyncSequence` | |
| `emit/adapters/driver`, `entry` | selected start, caller and receiver executor arguments | discovering execution services |
| `emit/adapters/runtime`, `emit/adapters/subscription`, `emit/control/suspend` | registration, typed answers and transfer | package operations |
| `runtime/async/task` | typed result and revocation state | worker policy |
| `project/start` | the start of the program | |

## 2. The frame

Bind the selected owner executor for close separately from the step input. An immediate task uses `NoneType` for its step but can return a task whose unread result needs the owner on close. A proven inline close takes `NoneType` even in a mixed program. Its dispatch includes only frames that can close without a loan. Use the same empty input for a synchronous producer and its visitor when no executor is required. Borrow the executor only for demanding steps, closes and request starts. Where the frame type is erased, pass the generated thin step or close function that dispatches by frame number. Register a wait through the chosen task subscription. The common driver owns scheduling. Follow the active child links iteratively for delivery and cancellation. Close an unread result exactly once before the enclosing cleanup.

A waiting or yielding body has a typed record with its control point, active request, delivery, error, inputs and live fields. For `load(name)` move name once into its initialized field. Enter the first step immediately for a task. A generator waits at Start for the first request. Pass the selected executor loan to a demanding step each time.

- **Fixed storage.** Use the shared containment answer for a frame that ends inside its caller. Store an independently admitted frame in a stable typed owner. Do not move a frame with live projections. Frame declaration, opener and resumer must agree on the same placement.
- **Field selection.** Read `frame(start)` only for a possible Suspend. Lay out the union of storage needed across points. Save that point's live places and remaining parts, supports, indices, cursor, persistent flags and bound waiting transfer. Honor stableAddress and pin any additional backing a native pointer needs. Keep outstanding and ready separately from Frame.live. The body can still use ordinary locals within a step.
- Apply the suspension rules, equally to named, reassigned, temporary and loop loans. For `use(rows()[at],await step())` save the backing, rights and evaluated index. Pin or reproject with the same authority, parents first, without repeating any effect or check. Keep support through the last use or end on immediate or delayed delivery, failure, loss and close.
- A saved function descriptor retains its environment by the native convention in [part 4 §6](04-functions.md#6-function-values).
- Reserve `base`, `step`, `drop`, `Executor`, `StepInput` and `self` before naming frame fields. Each field is also an input to the fieldwise initializer. Mojo 1.3 treats `self` as its receiver even in backticks. A slot with a reserved name gets a free numbered name at construction and keeps it in every step.
- **Storage.** `Keep` holds a whole optional value. Its final native destruction may see only automatic residue. Take any precisely timed owner before that. Follow the supplied actions, flags and live parts for each separately stored occupant under [part 3 §12](03-loans-and-releases.md#12-typed-homes-and-remaining-operations). Build the empty frame first. An unread delivery remains with the outstanding request. The ready home at Yield has a single occupancy.

- A frame field can be live at one pause and dead at the next. On actual suspension relinquish whole automatic Storage absent from this start, retaining live backing and indices. Use the pending transfer to distinguish starts inside a finalizer. On immediate delivery do no such work.
- The logical obligation and physical occupancy can differ after a pause. For whole automatic storage in a field or local shared across entry groups, use Keep even under a checked flag. A subsequent plain end empties any residue and tolerates an empty home. Never take an empty payload. Holes and planned cleanup still need their exact actions.
- `step` is generic in nothing. It gives `stepwaits`, `stepitem` or `stepends`, and an error by `raises`.
### Origins of stored fields

Choose the parameters of each frame before emitting any module. Use the slot plan of the step. Count the delivered value inside `Base`, each slot actually stored by `Homes.field`, the real capture loans of a borrowed or embedded environment and each embedded child record. An unopened record includes only its inputs and capture requirements. A header, saved position or request ticket adds no loan parameter. A temporary used entirely within a step cannot contribute a parameter.

Use the same representation as the field. A scalar read passed by value adds no loan. A reference contributes its actual access and the parameters of its pointee. A mutable reference into an environment adds a change origin even if the environment has no parameters. Follow typed containment from the child to the parent, separately for request frames and unopened records. A traversal using only the unopened record brings no parameter from an absent request cell.

Use the resulting pair of read and change requirements at the declaration and every reference to that type. A step over a concrete frame can use `self` directly. Check a task with a local list and a child that returns a number, a frame storing a real loan and a synchronous generator with different input and step storage. Verify the delivered values and the order of ends.

Use [part 3A](03a-projections.md) for saved loans.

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
            if frame.base.head.closing: return close_at_1(frame, executor)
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

At a successful Call use the shared retention decision. Both direct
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

Move the prepared task into the single holding. Check completion at the original point. On a pending result save the continuation before relinquishing control. Resume with the supplied arrival route. A close during this interval takes the checked close route. The immediate and resumed paths use the same result conversion. A waiting Advance uses its own producer holding.
- Enter `waits` only on the initial test for a pause. Apply Suspend changes only on the pending path. A queued resumption skips the handoff. On a completed task continue inline, including in a loop of ready tasks.
- `received` takes the holding once, transfers the value or the original error and consumes its frame. Deliver Value to completed or Error to failed. Store an error that arrives before its await. Never consume it merely to record notification.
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
| Before first request | Start.closed ends held inputs. No body statement has run. |
| Pending Await or waiting Produce, including an unread answer | At closed the first RunEnd uses Frame.outstanding. Its operand id names the native holding. The body slot is vacant. Take that holding once. End the request with its unread answer. No delivery edge runs. |
| Yield with item duty | First RunEnd uses IfReady. Test and clear occupancy of Frame.ready before ending the item. A claimed item skips the end. |
| Yield without item duty | No item end. Follow the actual route. |
| Ended | No closed start to run again. Dispose any still-owned task answer once. An ended producer is inert. |

**A deep chain.** Drive RunEnd iteratively. Retain the parent action and links while closing the held child. Remove its waiter before invoking cancellation. Resume the parent at its exact success or FailedEnd route. Preserve a displaced result until its supplied Lose action.

**An end that fails.** Feed the error into FailedEnd with closing active, never the operation's failed edge. Retain the bound links and follow remaining work through `arrival`. A clean close has no synthetic exception. For `try { yield x } finally { finish() }`, if the unclaimed x and finish both fail, report the latter. A producer close error also wins over an escaping loop body error on Mojo. Deliver Exhausted to a still-open requester even when the closer receives an error. A closing requester has already detached.

## 7. Sequences

### Consuming a synchronous sequence

For an indirect consumer, bind the element and executor types together
on its Walking conformance. Borrow the selected executor at next,
release and every visitor call. A producer without a visitor needs
neither a registration nor an executor slot.

Use suspension liveness. At each reached Produce ask `Frames.walk(body, loop, running)`. Only the synchronous producer's run entry sets running. For unopened program inputs with a positive answer use run when the typed visitor can capture its locals. Check each required outer binding. Omit unused inputs from the visitor's `imm` list. Do not capture uninitialized return storage. Use requests when the required capture cannot be expressed, on a negative answer, for a started handle or a request-only provider. Read handle state once. Never restart a sequence.

Keep one owner and one set of inputs. Evaluate the call and transfer inputs at its checked position. Reach Start, doing no work beyond that gate. A close before the first request follows Start.closed. Only at Advance may a consumer start running the producer. Use the same verified blocks and exits for both entries. Generate only entries that selected uses and the public boundary can require.

- With a positive `Stays.inside(program, call)` a fixed-size input record may stay in the caller through its actual end, even in a recursive run. Use independent storage for an escaping record. For a producer offering run, state zero of Head identifies the unopened record. It holds the capture and arguments, with a typed reservation for request storage only where §2 requires it. It embeds no child frame. Use makerOf and frameBody for the known creator. Storage grants neither transfer nor a proof of state. Take the record once at run, first request or early close. The last two enter the request frame at Start with its entry origins and follow the request or closed edge. Only that frame can have a positive state on handoff.
- With `Frames.traversal(body, call, running)` pass the actual round as a typed function parameter. Use the same running bit as for walk. A recursive run can have this answer without frame containment. Keep the inputs under the rule above. Never use traversal as a storage grant. No run-time choice of producer or round belongs in the item loop. Adding another maker of the same sequence type cannot change that. For a request keep the frame placement of §2.
- For a handle in a field, parameter or choice, dispatch to the unopened producer once per traversal. Pass the typed visitor and its context under part 3 §5. This boundary carries the loop, the item by ownership and a Boolean answer. It carries neither the caller’s exception nor its return type. Do not allocate a closure or an item box. A sequence with an indirect consumer implements Walking with its item type. Lend the visitor to the consuming method for that call only. Select run by state zero and producer number. For any remaining handle repeatedly use the existing next and release methods. Take each item once and set the same stop bit before release.
- A synchronous consumer borrows the actual frame projections for this step only. It returns before the next suspension. Do not copy the frame or save its address. If an outer projection cannot be captured for the whole call, keep the loop in the caller on the request path. Check `concurrency/async/generators:every-form`, where a loop updates a sum in the caller after an asynchronous loop.
- At Yield, deliver the prepared item once. The consumer runs the checked item bindings, body and step, including all local cleanup. True continues at Yield.completed. False takes Yield.closed. Normal producer completion takes Advance.ended. A failure of production takes Advance.failed. A failure during close belongs to the corresponding producer end.
- Only `Frames.relay(body, loop)` names unchanged forwarding. In run, pass the very same consumer through each such producer, even in a recursive call. Each run takes any selected executor and the same mutable stop bit on a relay. The visitor takes the item and any selected executor. Set the stop bit on False before following Yield.closed, so a failing close remains distinct from a failing Advance even across recursive calls. Take the identified Yield.closed at each level. Deliver an inner failed end to its checked route. For `yield x + 1` emit the intervening round. Request entry always suspends at Yield.

For `for (const i of numbers(n)) { if (i == stop) return sum; sum += i; }` the round has this shape.

    def visit(var i: Int32) {imm stop, mut} -> Bool:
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

- The started handle owns one stable frame. Dispatch to its selected generator or native producer. A native source must satisfy the same delivery and close contract.
- Start and Yield wait for Request, which leads to completed. Yield places the prepared item in the exact ready home, including the temporary given for a constant. Keep the home identity after handoff. `takeitem` tests and clears that same occupied home before transferring it. An absent payload is a full home. Claim and IfReady share this one occupancy, without a FlagChange.
- Use the native inline hint for the step method and its body when the producer has no reachable Advance or Await (P35). This applies to synchronous and async sequences. Start and Yield still suspend at the same points. Consume the frame on exhaustion or failure. A delegated item uses the supplied Advance, bindings and Yield.
- A native producer occupies one frame with the ordinary Base, a typed step function and the source. Reserve UInt32.max for it. Dispatch a sole source directly. On exhaustion, failure or early release consume the source by calling close once. A failed close replaces the earlier failure. Free the frame on both paths.

## 8. Async sequences

The checked point chooses the wait. A task body may contain both
`Await` and `Advance`. Only `Await` owns the handle in `awaited`.
For `Advance` retain the checked sequence request and test its
answer in the producer head. A ready item or end continues directly
through `arrived`. Do not read an empty task slot at an advance,
on a wake, or during cancellation. A suspended sequence request
cannot be resumed by a task ticket without its own producer adapter.

On success transfer the item and restore the producer handle. Exhaustion consumes the producer. A pending Advance retains the live source and progress. On cancellation disconnect that request before following the closed route. Preserve the exact failure site and the last error if cleanup fails.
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

## 14. Bounded library calls

Only Fresh and Receiver carry special bounded input forms. Read the checked operand number including the receiver. With Receiver the synchronous callback uses the receiver as executor. Preserve its access, invocation count, region and release on every exit. Use the supplied grant ends and the selected suppliers for bounded handoff. A scoped job keeps its permitted backing through join on either outcome. Never extend it to static storage or let a native callback escape.

Only a registered launch admits a private driver module. Without launch, Targets.job is null and a fresh input passes directly. An executor registration without launch is invalid at admission. With launch, shared closes all suppliers including calls and ends, then chooses one ordinary plain or fresh instance at the input's evaluation. Read `selection.index.target(body, operation, call)`. Plain moves the job and fresh captures it once for launch. Neither invokes it during preparation. Emit only the selected edge. Pass the result unchanged. Close just the executor created by that launch. Preserve the normal end of the prepared input on a later failure.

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
