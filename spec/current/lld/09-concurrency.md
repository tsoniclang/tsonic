# Low-level design, part 9: tasks, sequences, locks, threads and external operations

This part covers `async`, `await`, `function*`, `yield`, `Task`, `Sequence`, `Shared`, `Weak`, `Atomic` and `Mutex`, `using`, the check of what may go to another thread, and calls of external operations with their contracts.

See [target coverage](../../../docs/handbook/reference/targets.md#which-features-can-i-use) for platform support.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| typing/resources/suspension | Whether `await` and `yield` are allowed here, their operand and their type | What lives across them |
| typing/resources/resources | Creating `Shared`, `Mutex` and `Atomic`, and the members of the library types | Loans, releases |
| typing/branches/guards | The local of `using`, and where the name of a guard may be | Whether the lock is held already |
| typing/calls/externals | `unsafe(() => …)`, and what a contract says about the inputs of a call | Choosing the overload |
| lowering/expressions/suspension | `Start`, `Await`, `Yield` and the copies of inputs for an async body | Rules |
| lowering/expressions/resources | Built-in calls, and the step into the payload of a `Shared` or a guard | Rules |
| verify/releases/suspension | The third walk, for bodies with a suspension. The per-operation heads extend only as far as a recorded crossing. A missing head means an empty chain. The walk finds values that live across one, and a suspension while the body is being closed | Loans |
| verify/effects/suppliers | The one body, or external operation, that a function slot is known to hold (section 4) | |
| verify/obligations/fallible | Which releases of a body can end with an error, and at which scope and operation one does | Where the error goes |
| verify/obligations/threads | What a body does that ties it to its thread, over all bodies, and the demands that wait for the answer | Which types have the capability |
| verify/effects/callers | For each row the calls of it, for the two solvers that go from a body to its callers | |
| verify/effects/crossings | The loans inside of owned inputs that each slot holds at a suspension | Whether the slot is needed later |
| program/rows/externals | The external operations that bodies use, each with its type arguments, in the order of first use, and their rows in the program | The provider |
| program/types/contents | Everything that a value of a type owns, each type once | What the answer is for |
| program/search/workers | Every supply of a foreign function input, including incoming calls, owned captures and the closed types crossing with it | Solving the thread graph |
| program/templates/bonds | Demands from definitions, templates, type arguments and transferred functions. Supply the solver with the exact arrow and capture position proved by search | What a body does |
| program/targets/reliances | The methods that a type with a capability relies on, for the type arguments that need one | What a method does |

`signatures/types/threads` derives `Sendable` and `Shareable` of a type and `signatures/inputs/external` checks a contract against its declaration. Both exist and stay.

**Entry points in files of other parts**

| What is added | Where |
| --- | --- |
| an `await` goes to `AwaitSite`, a call of the core operation `unsafe` to `acknowledged` | typing/choices/operands, typing/expressions/calling |
| `yield` goes to `YieldSite`, `using` to `GuardSite`; the result of an async body is the argument of its `Task`, the one of a generator is void | typing/bodies/check, typing/statements/assignment |
| a member of a library type goes to `ResourceUse.member`, `new` of one to `ResourceUse.construct`; a chosen external operation goes through `ExternalUse` | typing/calls/calls, typing/calls/application |
| the change of a `mut` input is that of the contract, at both ends of the call | typing/calls/externals, typing/expressions/spine |
| `Payload` in each walk over places: what is known, narrowing, captures, coalescing, transfers | typing/rows/paths, typing/places/places, typing/rows/known, typing/closures/captures, typing/choices/coalesce, typing/places/transfers, typing/closures/callables |
| the variants of section 2 | typing/rows/expressions, typing/rows/statements |
| the thread bounds of a type argument, and the demands that follow from them | typing/inputs/callee, signatures/types/threads |
| the new variants, the first operation of a generator, the step into a payload | lowering/expressions/expressions, lowering/statements/lower, lowering/places/places, lowering/places/pins |
| the form of a body, and the result type of its header | program/types/declarations, program/applications/translation |
| an external operation gets its id | program/applications/demand, program/applications/targets |
| the ids of a template become those of the closed program | program/applications/instantiate, instances/relocate |
| the answers about an external operation | program/applications/sites |

## 2. Data

| Type | Fields | Meaning |
| --- | --- | --- |
| `Awaiting` in typing/rows/expressions | task | The expression has the type of the result |
| `ResourceCall` in typing/rows/expressions | operation, type, first, count, input | A built-in operation of this resource. A receiver is the first input. `input` is an optional Arrival with the type and optional view of the incoming value. |
| `Payload` in typing/rows/expressions | base, rights | The value inside a `Shared`, read only, or inside a guard, which can be changed. Nothing can be moved out of either. |
| `Yielding` in typing/rows/statements | value, element | The element type is that of the sequence |
| `FunctionModifier` in syntax/tokens/modifier | word, star | The places of `async` and `*`. `program/types/declarations` computes the form from these marks and stores it in `Instance.form` or `Closure.form` ([part 15](15-iteration-and-async.md#2-async-methods-and-arrows)). |
| `BuiltIn` in types/builtins/operations | label, family, inputs, effect | The built-in operation that was selected. Typing, core and the evaluator use the same constant ([part 18](18-text-and-maps.md#5-how-the-frontend-does-it)). |
| `Crossing` in verify/releases/suspension | point, earlier | This value was present at each suspension in the chain. Entries are sorted by point. Equal chains share a row, so paths meet by content. |
| `Closing` in verify/releases/suspension | protect | On some path the body is being closed, and this is the region whose finalizer ran first |

`Selected` stands for an external operation too: its header has the slot of the contract. A call that is acknowledged is the same `DirectCall`, with the whole `unsafe(…)` as its node. So there is no new expression for it, no closure and no operation in core. `using` is a `Declaration` of a local with the type `Guard<T>`.

The checker projects the following questions from the selected bodies, types and contracts. Only the [checked program](program/checked-program.md) is delivered.

| Question | Answer |
| --- | --- |
| `form()` | whether the body waits, and whether it gives a sequence |
| `settles(type)` | a task of this type can end with a value |
| `mayFail(external)`, `executionMayFail(external)`, `closeMayFail(external)`, `independent(external)` | Entry, later execution, close and independence from the contract. Unknown applicable failure remains possible. |
| `keeps(target, input)`, `replaces(target, input)` | from the contract or the built-in, for either end of the call |
| `supplied(constant)` | the body or the external operation of a function constant |
| `unreliable(type)` | a type-level possible failure from a task, sequence, function, interface value or fallible external cleanup |
| `doubtful(type)` | the release depends on an unresolved type |
| `conceals(type)` | it owns a function or an interface value, so nobody knows what its release runs |
| `hooks(type)` | the cleanup methods that its release runs |
| `obliged(type)` | the class that somebody has to finish in a value of this type |
| `stores(target)` | the call puts its inputs into new shared storage: the constructor of `Shared`, `Mutex`, `Atomic` or of a `@reference` class |
| `guard(type)` | it is a `Guard` |

**How the program answers.** `program/types/layouts` follows owned storage already for `finishes` and `releases`. It reads `unreliable` and `doubtful` from `signatures/relations/releases`. That search follows owned fields and nonempty elements, including owned type arguments. A local cleanup method has its own body effect. The separate fact `conceals` starts at a function or interface value. A `Shared`, a `Weak`, an `Atomic`, a `Mutex`, a `Guard`, a `Task` and a `Sequence` have a release of their own, and their payload is in the walk. A `Weak` and a `Guard` do not own the payload, so no fact goes from it to them. `hooks` collects the cleanup methods below a type along the same owned edges.

## 3. Tasks and sequences

1. A function, method or arrow with `async` or `*` is an ordinary function for a caller. A call gives an owned `Task`, `Sequence` or `AsyncSequence`. It cannot fail and always completes: an error of the body arrives at `await` or at the advance. `Effects` answers this from the form of the body.
2. `await` takes an owned `Task<T>` and gives a `T`. A name needs `move` (BODY04). `await` can fail. After an `await` of `Task<never>` nothing is reached.
3. `yield` takes an owned value of the element type. It is a statement.
4. SUSPEND02 is at the `await` or the `yield`, with the function or the arrow around it, if the form does not allow it. It is at the operand of `await`, with the word `async`, if that is not a task.
5. The signature rules SUSPEND01 are in signatures already.
6. A body of the form sequence begins with `Start`, after its inputs are owned. Its origin is the function with the role `roleSuspension`, which stands for the `*`.
7. The result slot of an async body has the type of the argument of its `Task`. The header that is published has the `Task` itself.

For the facts of typing, an `await` is a call without arguments, and `await` and `yield` have a second way out: the body is closed. `flow/routes` gets `routeClosed`. It passes handlers, enters each finalizer around, and goes on after it. Without it a finalizer would not know what holds at a `yield`, which cannot fail:

    v = 4;  try { yield 1; } finally { see(v); }

`Start` needs no enclosing typing region. Its checked before-first-step close still has a destination and a disposition for each input.

## 4. Closing and failing releases

`verify/checks/forward` checks the closed starts and the starts of failed actions in [part 0](program/checked-program.md#5-control-releases-and-failure).

**Closed.** Start, Await, Yield and Advance with Produce and waits can close at a pause. Skip the handlers around the pause. Close the outstanding work first or test IfReady at Yield. A failure uses the action’s FailedEnd, never the failed delivery. Preserve closing until a checked arrival ends it. A new handler inside a finalizer can still handle its own error.

FINISH02 needs no new code: an exit of the `closed` edge lists what is still owned. It is at the suspension, with the declaration of the owner. For `Start` it is at the `*`, with the parameter. When the duty depends on a type argument, apply [the closed-instance rule](03-ownership.md) with this suspension or start as the related site.

**Failure of cleanup.** Check the actual occupied parts, hooks, task and producer close effects and unknown dynamic payloads. At each fallible action follow its own FailedEnd under the active waiting and closing context. This includes actions executing on an error path and before arrival at a jump. An escape replaces the error after accounting for any displaced value. A failed end can reach a handler to which no ordinary operation fails. Do not group these transfers by operation.

Here `start()` supplies a task whose close can fail. When all possible suppliers have infallible close, leaving this scope does not lose `k`. The same rule applies to a sequence and to a task owned by a closure.

    const k = new Ticket();
    { const t = start(); }        // FINISH02: closing `t` can fail, and then `k` is lost
    move(k).end();

Count every possible supplier of a function at the use or release, including the input on entry, a later assignment and an indirect write. Prove an effect absent only when all possible suppliers exclude it. Otherwise use the full declared effect. See the [checker method](details/03-checker.md#7-suppliers-and-suspension).

    function swap(g: owned<() => void>): void { g = () => {}; } // ending the first value can fail
    function go(g: owned<() => void>): void { g(); g = () => {}; } // the first value was called

In `verify/effects/effects`, `Effect.escaped.written` records failure by a source operation in this body or a callee. DROP03 asks for it. `Effect.escaped.fails` includes the releases. Both come from one walk along all edges ([part 8, section 5](08-failure.md#5-effects)): a `throw` in a handler that only a release leads to is a written failure. A body that catches the error of a release, or that only passes the value on, does not fail by it.

The errors of a task or a sequence stay inside of it, so nothing of this passes from such a body to its callers.

## 5. What lives across a suspension

**Loans** (SUSPEND03). At every possible suspension check the actual incoming grants needed after it. A grant may cross exactly when all four conditions hold on every applicable path. Check a named local, a temporary, a loop item and a loan carried inside a value by the same rule. Assignment count and the spelling of the holder are irrelevant. Even an immediately ready result has a suspension point.

1. **Support.** Keep every actual backing owner and every required parent right through the last dependent use. The frame owns the backing or a checked [retention contract](#9-retention) guarantees it. Follow through wrappers, captures, alternatives and retained inputs.
2. **Exclusion.** Prove that preparing and starting the operation, callbacks, reentry, other users and execution before the next poll cannot conflict with or revoke the grant. A reserved right remains in effect even if an address is formed later.
3. **Identity after movement.** Preserve the owner, path, evaluated indices or cursor, authority and required stability interval. Keep stable storage or project again from the retained owner before use. Never repeat a getter, source expression, check, transfer or other source effect.
4. **Every exit.** Apply the same proof through the last use or end on immediate and delayed delivery, error, loss, cancellation and close. Retire each loan and end each owner once in the prescribed order. A prepared input that never reached the call still belongs to its preparer.

The loan analysis establishes support and exclusion with the same simultaneous observations as for a call. The suspension walk keeps each crossing through its final use, including cleanup. Publish the saved paths, rights, live storage and actions for each outcome. A target chooses stable storage or reprojection using that evidence. It cannot grant another crossing.

Keep the independent checks for guards, mandatory finish, close, escape, mutation and thread transfer. A synchronous guard always excludes suspension. A dead loan needs no crossing. Use the following sites when proof fails.

| Held | Finding | Related |
| --- | --- | --- |
| in a temporary that holds a loan for a pending operation | at the suspension | where the temporary was filled |
| in a value with a release, which the `closed` edge runs | at the suspension | the declaration |
| in a named value or an input that is used later | at that use | the declaration |

    async function f(x: Counter): Task<int32> { const y = await pause(); return x.n + y; } // SUSPEND03 at x.n
    async function f(x: int32): Task<int32> { const y = await pause(); return x + y; }     // accepted: x is a copy
    return add(n, await pause());                                                          // accepted for add(a: int32, b: int32)
    return read(new View(x), await pause());     // SUSPEND03 if x is an unsupported caller loan
    using g = m.lock();  return await pause();                                             // SUSPEND03 at the await
    return use(new P(1), await pause());                                                   // accepted
    return use((): int32 => 1, await pause());                                             // accepted
    return use((): int32 => z, await pause());  // check the actual support for z
    const local = new P(1);
    return use(local, await pause());             // accepted with the same proof as new P(1)

### Loops that wait

    async function all(paths: owned<string[]>): Task<uint32> {
        let sum: uint32 = 0;
        for (const path of paths) {
            const count = await size(path);
            sum += count;
        }
        return sum;
    }

The frame owns `paths` and saves its loop cursor. A call cannot change the list while the read is live. Reproject the same item for a later use, including a use in a finalizer reached only by close. Finish the round before ending its source. Apply the four conditions to every derived loan, including a pattern binding, a named local outside a loop and a value containing a view.

For `rows[index()]` save the evaluated index once. A constant index and a loop cursor are also sufficient when they identify the same live element. A slice, borrowed receiver or item returned by an Indexed method has to carry proof of its actual backing and authority. The loop alone proves neither. A caller loan without a retention guarantee fails even if the source variable is never reassigned.

For a failed proof of the loop source report SUSPEND03 at the suspension once per affected loop. Do not duplicate the finding for each path through that source. Relate the source and suggest ownership where that supplies the missing backing. For independent failures use the sites above. A new assignment creates new grants. For several invalidations of one grant use the first invalidating operation.

For each suspension supply every part needed by a later use or by cleanup on any way out. Keep backing, indices, unfinished duties and waiting transfers. A dead view with no end needs no slot. Preserve the MOVE02 check for a partial owner that cannot be released on close. In `use(new P(1),await step())` the frame still owes the first temporary if the wait fails or closes. See the [checker method](details/03-checker.md#7-suppliers-and-suspension).

On paths that actually suspend, omit an owner from `Frame.live` if only its storage remains to be reclaimed and it has no later use. Reclaim the storage by the suspension. A later plain end for that occupant records the discharge of the obligation. It reads no dead slot and reclaims nothing twice. A path that bypasses the wait still performs the ordinary end, even at a shared exit. A later use, a backing requirement, a mandatory finish or an observable end, including an end of a nested owner, requires the live entry.

**Closing twice** (CLOSE01, same walk). When a finalizer runs for a `closed` edge, the body has the fact `Closing`. A join keeps it if one path has it. A suspension that is reached with it is CLOSE01, with the whole `try`. This includes one after the finalizer:

    while (ask()) { try { yield 1; } finally { break; } }
    yield 2;                                                 // CLOSE01

A handler enclosing the suspension is bypassed by close. Its retry can therefore suspend on ordinary paths. A local handler in a closing finalizer remains subject to the no-further-suspension check.

The walk runs only for a body with a suspension, after the other two, and only if the loans are in order. It uses `Forward` with its own `Rule`.

## 6. Threads

### Executor wait

The installed compiler runtime names the readiness broker in its [runtime metadata](21-command.md#6-collecting). Resolve it against that exact installation. Bind one wait set per executor. Use the same contract for Rust, Mojo and .NET. The executor owns the set, deadlines, registrations and one nonblocking close-on-exec wake pair. A registration holds the endpoint lease and borrows the descriptor until removal is complete. The wait never owns that descriptor. Use a separate identity and generation for each read or write interest. Register, change or remove one direction without discarding the other. Serialize these transitions on the executor. Fail or retire a cancelled registration exactly once before reuse.

Sleep in one platform wait for registered readiness, the wake reader and the earliest deadline. A post, cancellation or change from another thread publishes its work before signalling the writer. Coalesce writes when a wake is already pending. On waking, drain the wake reader and recheck queued work before sleeping again. On interruption check cancellation and recompute the remaining timeout. Capture all reported directions before dispatch. Reject a stale generation, including when a descriptor number was reused. Report readiness, hangup and errors without reading from the endpoint. The waiting operation retries its own access and may register again. Never consume data to test readiness.

**Executor entry points.** The [selected broker](21-command.md#6-collecting) owns the single wait set. Acquire `handle(): Wake` on the owner, publish it under the queue lock and allow only `wake(handle: Wake): void` off the owner. Publish work before signalling. A short guard protects retirement without waiting on sleep. Follow the ordinary thread and ownership checks. The binding itself grants no thread permission.

Write one byte on the nonblocking wake pair under the retirement guard. Retry an interrupted write. Would-block means a wake is already pending. If any other failure prevents delivery, including exhaustion of system buffers or memory, terminate through `failure.damaged` with an explanation on the signalling thread. The owner may already be asleep and there is no second delivery path. A wake never throws back to a poster. A post after retirement does nothing.

**Common loop.** For Rust and Mojo the [selected driver](24-native-targets.md#runtime-providers) binds ordinary functions from the same loop. Obtain `port(): Port` on the owner. Register a pinned frame with `enter(resume: owned<() => boolean>, end: owned<() => void>, main: boolean, independent: boolean): uint64`. The returned ticket identifies the frame. Use `stop(ticket: uint64): void` on its owner. Only `post(port: Port, ticket: uint64): void` may cross threads. Publish a result before posting. Drive the owner with `run(): int32`. Common owns listener registration, the offer and the decision to accept a failure. Dispatch before-exit work at quiescence and resume the loop if it admits work. Dispatch exit once. Preserve an unaccepted report through shutdown under the [ordinary cleanup precedence](08-failure.md). It leaves `run` through its failure exit. Generated main alone prints the [uncaught error](program/checked-program.md#results) on standard error and exits with status 1. On success use the returned status. The target retains the typed result. A worker retains only the thread-safe post capability and ticket for waking this frame.

For a reached `task.spawn` obtain the running frame's ticket with `current(): uint64` on its owner. Once the worker owns a cell and owes the frame a post, call `worker(): void` on the owner before yielding pending. This marks the running frame as a producer while the worker can wake it. Never mark a rejected start or a completed poll. Publish the outcome before `post`. The loop accounts for the mark until the frame resumes or retires. A late post cannot revive a retired frame.

For a reached `task.suspend` use `current(): uint64` on the owner and `subscribe(register: owned<Register>, detach: owned<Action>, referenced: owned<Poll | null>, deliver: owned<Deliver>): uint64`. `Action` and `Poll` are the end and resume signatures of `enter`. `Deliver` consumes `owned<Error | null>` and returns void. `Register` consumes an owned `Deliver` and returns void. Transfer the actual question, or null when omitted. The generated completion publishes that outcome before posting the frame ticket. Use `cancel(id: uint64): void` on the returned subscription ticket, never the frame ticket or a broker endpoint. For a microtask or an uncaught report use `microtask(action: owned<Action>): void` or `uncaught(error: owned<Error>): void` on the same owner. Only the common loop decides queue order, live questions, detachment and handling of the report.

The owner reads cumulative idle nanoseconds with `idle(): int64` for `loop.idle`. The owner calls `readyWhile(port: Endpoint, writing: boolean, referenced: owned<() => boolean>): Task<void>` to register a wait, `cancel(port: Endpoint): void` after logical close and `shutdown(): void` after quiescence. Post a foreign close to the owner. Cancel only that endpoint's tickets, even when another endpoint has the same descriptor. Release a lease only after removing its interest. Use the same [suspension](#a-completion-on-the-same-executor) and live reference decision as every other wait. Pass the owned question through to suspension. The ordinary two-input `ready(port, writing)` calls this entry with an always-true predicate. Only `readyWhile` is in the plan.

Call `wait(timeout: int32, readyDepth: uint32): boolean` without the queue lock. False means there was nothing armed for this wait or an immediate poll was deferred for one ready turn. True means recheck work and deadlines under the lock. After a poll allow the prior ready depth and newly signalled work a turn each before the next immediate poll, subtracting the current turn for zero timeout. When an immediate poll delivers no signals, allow at least 32 ready turns including the current one. Thus a single continuously ready task skips 31 probes and the next turn polls again. This bounds the delay while avoiding a system call on every await. Apply no minimum after a poll that delivered signals. Saturate the count. A nonzero timeout bypasses that budget. Capture the entire batch and remove reported interests before invoking any resume outside the guard.

**Waiting without endpoints.** The common Rust and Mojo executor arms the wake pair before publishing the handle to posting threads. While the pair is armed, the same wait can sleep on the wake reader and the earliest deadline alone, including after removal of the last endpoint ticket. Use the outstanding deadline for a timer and an indefinite wait for a live worker without a deadline. Recheck the queue under its lock before sleeping. A post after the check and before sleep must still wake this wait. Keep the pair armed until posts have stopped and the executor is quiescent. The pair itself contributes no claim to liveness. Do not poll an empty set or create another wait service. The .NET executor keeps its own scheduling and the broker returns false with no endpoint registrations there.

Test an empty immediate poll at depth one, the next 31 turns and the first eligible probe, a larger depth, a signal batch and blocking with credit left.

Test a timer alone, a worker posting between the final check and sleep, removal of the last interest before a worker post, and shutdown with only the wake pair armed. Require progress without a periodic timeout, one close of the pair and the unchanged .NET answer for an empty set.

**Wait operations.** The broker alone imports `WaitSet` from `common:executor/wait`. Its constructor acquires the set. Each copy names the same state. The synchronous methods read the receiver. Inputs are read for the call. Results are owned.

| Operation | Contract |
| --- | --- |
| `new WaitSet()` | Acquire one empty set with its own wake pair. Unwind partial acquisition on failure. |
| `change(fd: int32, input: uint64, output: uint64): void` | Replace the pair of interests atomically. Each nonzero token names a distinct generation of a direction. Zero disables that direction. Both zero removes the descriptor. Keep the original pair on failure or retire the whole set before releasing affected leases. |
| `discard(): void` | Clear all descriptor interests, preserving the wake registration. |
| `arm(): void` | Enable elapsed time sampling for subsequent blocking waits. |
| `elapsed(): int64` | Return the elapsed nanoseconds of the last completed wait, zero for an unmeasured wait. |
| `sleep(milliseconds: int32): uint64[]` | Minus one permits an unbounded wait. Zero checks immediately. A positive timeout bounds this sleep. Return each ready token once, including directions needing a retry after hangup or error. Zero reports a drained wake. An empty batch reports timeout. |
| `wake(): void` | May run concurrently with the wait. Never block on the waiter. A full pair already signals a wake. |
| `close(): void` | Close the set and wake pair once after quiescence. Leave borrowed descriptors with their owners. |

Only wake may run on another thread. No token reuse while an earlier notification can survive. Include the whole generation in each lookup. On token exhaustion retire the set before starting a new token space. For a regular file unsupported by the kernel set, report immediate readiness through the same batch. Never lose a concurrent wake when delivering an immediate batch. Keep the absolute deadline across waits, clamping and rounding up the remaining milliseconds and rechecking the clock after return.

Keep registrations across waits. Use a persistent kernel set for many connections, with epoll on Linux and kqueue on macOS. A poll implementation of the same persistent registrations may supply the initial wait. No timer polling or worker per endpoint. At shutdown first stop new posts, wake the executor, detach registrations and finish pending callbacks before releasing leases and closing the wait and wake pair. The order holds through failure. Check a post racing sleep, two directions in one batch, timeout and cancellation together, descriptor reuse, a full wake pipe, a regular file, watch, child, pipe and socket. Ensure no first byte disappears.


### Scoped threads

`scope` from `common:threads` is a library use of the
[bounded callback contract](14-descriptions.md#bounded-native-inputs).
Its body is synchronous and returns `void`.
Call it exactly once with a fresh, unnameable group token. A token is a
non-owning capability tied to that invocation. It has the single operation
`spawn(job): void`. The token is usable only as that receiver in its
declaring body. A nested scope has its own token and cleanup. Check the
binding, including imported aliases, before granting these rights.
No constructed token, storing, returning, capturing, suspending with it
or passing it elsewhere is valid. Report an escaping token at the use
(ORIGIN02). The scope and each launch can fail.

A job is a synchronous function from no inputs to `void`. Give the worker
exclusive use for one invocation. A plain arrow can borrow, including a
write loan. `move` transfers its owned captures. For each captured path,
prove the backing outlives the join, any borrowed read is `Shareable` and
any exclusive access or transferred owner is `Sendable`. Apply these
requirements to the referent of a slice, its element operations and
cleanup. Check the reachable worker calls and releases. A guard, a
thread-bound value or unproved worker operation gives SEND01. The scoped
rule cannot justify a return containing a loan or retention in an
unscoped worker.

Use [the existing split proof](17-arrays.md#9-split) at each launch.
Keep each borrowed region live from handoff to join, including on loop
backedges, catch paths and conditional launches. Refuse an overlapping
access (LOAN02), relocation or destruction of backing, and storage that
can die before join. A second launch on the same mutable half conflicts
even if the first worker might have finished. A distinct half remains
accessible. No copying of elements, partition by address comparison or
additional bounds check follows from launching.

**Forwarding a job.** A helper can receive or capture the function value
that will become a job. This grants no extra right to forward a group
token. For the selected program, seed the job convention at the bounded
receiver's job input. Follow whole function values in both directions
through moves, copies, loans, widening, writes, actual and formal input
pairs and construction of captured environments. Use body and slot
identity. Never group two inputs by signature, source spelling or set of
named function alternatives. A named constant can enter independent
chains with different conventions. An ordinary call of a marked slot uses
its job convention. A separate ordinary slot keeps its own convention.

For the supplier proof walk only towards origins. Check every incoming
edge, including recursive forwarding. Keep the body of each closure build
and the actual supplying value and use site of each named function.
A missing edge, an unresolved outside caller or an untracked projection
cannot prove a supplier. Do not treat the root of a field as the field.
Preserve the restrictions on lifetime, worker effects and one handoff.

**Exposure.** A job can reach an owner solely by a captured loan. Seed
the selected program’s [exposure graph](program/checked-program.md#bounded-inputs)
from all worker grants before the choice of storage. A read of a borrowed
`Shared<Mutex<T>>` requires synchronized counts and locking even if no
owned argument crosses a thread. Apply the same rule to weak counts,
atomics and the native storage of wait sets. A local choice requires a
proof over all selected paths.

**Execution and failure.** Evaluate the scope argument once. Create the
group before invoking the body. For each launch evaluate the receiver,
then the job, once. Reserve registration before handing off. A failed start
has no started job, ends its prepared inputs exactly once and raises at
the launch. After handoff the group is responsible even if the job finishes
before `spawn` returns. The worker finishes its owned inputs before
publishing its outcome. Never retry a possibly started job.

On normal completion or failure of the body, join every registered worker.
Local cleanup inside the body is ordinary cleanup. A loan into a local
whose cleanup precedes the join is invalid. Join is synchronous and does
not invoke the language task executor. Completion synchronizes with the
caller before ending the loans. No catch outside the group can run first.
Preserve the first failed worker in registration order, regardless of finish
order. Settle and release all other outcomes under [part 8](08-failure.md).
The group has one failing cleanup result. It replaces a pending body error
by the ordinary cleanup rule. Without a failed worker resume the pending
body result or error. Release the parent environment after joining. Refuse
a reached scope or launch on JavaScript without a thread provider
(`JS_PROVIDER`). Never simulate a launch by running the job inline.

Test a split at zero, at count and in the middle, bad bounds before
launch, overlapping writes, a parent failure after launch, a failed second
start, reverse completion of failing workers, late cleanup and nested
groups. Check that all writes are visible and every owner ends once.

### Qualified values

A qualified value has one interface or function type and a nonempty set
drawn from `Sendable` and `Shareable`. Normalize order and repetition.
The set participates in type identity, substitution, inference, overload
selection, union arms, aliases and published type queries. Preserve the
underlying call signature, passing modes, result origins and interface
members. There is no extra runtime box for qualification.

At delivery to a qualified interface check the ordinary interface
conversion and demand each specified capability of the concrete supplier.
Include reachable methods, release and generic requirements through the
same demands as an explicit type argument. At delivery of a function
check every possible implementation, its captures, their grants, reached
calls and cleanup. Sharing cannot grant exclusive capture access. A
captured loan cannot outlive its owner. A successful conversion preserves
the guarantee for later uses including separate compilation. The writer
reads it from the checked type. This is separate from requests made by
native bounds.

A qualified source can supply the same type with a subset of its guarantees.
A plain erased value cannot regain a guarantee by assertion or by inspecting
its layout. A fresh concrete implementation can supply a guarantee when
it is first erased. Check every return, assignment, argument, field and
element, including callbacks nested in aggregates. Invariant storage stays
invariant. A generic bound may use the retained guarantees. Preserve
the separate foreign callback contract for a transfer by a native library.

`implements ThreadBound` makes either thread proof fail for that class,
including all generic applications. A containing type uses the existing
field rules. Report CAP03 for a contradictory checked or trusted claim
on that declaration in either order. The marker does not affect local
moves, copying, representation or release. It cannot serve as a generic
bound or a positive capability.

Test qualified arrays and aliases, both orders, forgotten guarantees,
failed attempts to regain them, thread-bound handles behind wrappers,
hidden calls, callback captures and disposal on every exit.

### Class claims

The unit of a decision is a class declaration and one of `Sendable` and
`Shareable`. Neither implies the other. Use the ordinary binder and the
[capabilities pass](01-source-to-signatures.md). There are three cases.

| Clause for C | Proof |
| --- | --- |
| Absent | Derive C wherever required, with the requirements of that use. |
| `implements C` | Require the existing proof at the declaration using the class's own arguments. A missing field, native or parameter guarantee gives CAP03 at C. Require the corresponding methods at C through the ordinary demand list, even on an unused class. A tied method gives SEND01 there with its reason. |
| `implements Unsafe<C, ...conditions>` | When all conditions hold, accept C for the entire class under the responsibility of its author. Stop that proof here, including its field, method and release dependencies, even for known negative facts. |

For a `declare class`, the author must state each positive guarantee
as `Unsafe<C>` with any conditions. Reject a checked thread claim on
a declaration without a body with CAP03 and point to this form.
The native reader supplies the facts for declarations it translates.

A checked claim must hold for every legal application. `T extends Sendable`
can discharge a demand on T. Without the bound, storing T alone does not
justify a checked `Sendable` claim. An unconditional promise also applies
to every legal argument. Neither kind of claim imposes a new binder bound.

The optional conditions are pairs (class parameter position, thread
capability). For `Unsafe<Sendable, Shareable<T>>` demand shared access to
the actual argument of T. For `Unsafe<Sendable, Sendable<K>, Sendable<V>>`
demand transfer for both arguments. A second promise has its own set.
Intern each set in first occurrence order. Empty means unconditional.
A missing promise means normal derivation. When a condition fails the
claim fails, even if the fields would pass on their own. Follow the
actual arguments through the same work list and collect their method
obligations, in open definitions and closed instances alike.

In `signatures/types/threads` consult the class promise before native facts
and field projection. In `program/targets/reliances` follow the promise's
conditions in place of class methods and fields for that pair. Keep both demands behind `Shared` and
`Weak`, and only transfer behind `Mutex`. Compare the [effective conditions](13-modules.md)
of paired classes, discounting requirements already met by binder bounds.
Only the selected file contributes bodies. Outlines supply headers alone.

The promise covers the class as a unit. Do not grant a capability to a
field type, skip a separate call or callback check, change release or
ownership, or extend a lifetime. No package, field kind or target has
special standing. Publish [each promise](program/checked-program.md) from that same table.
A target emits its required representation of a promise on a local class.
If a platform cannot perform a transfer, report the operation requiring it.

**Types.** `signatures/types/threads` answers for a type and collects the methods that it relies on. A function type, an interface, a loan and a guard have no capability by themselves.

**Caller storage.** A synchronous input loan gives no right to retain its backing across a suspension. Other code on the same thread can change or end it while the task waits. Apply [section 5](#5-what-lives-across-a-suspension) to carried rights even in a capture, interface value or cleanup-only use. Apply [section 9](#9-retention) to what an owned input hides.

**Bodies.** A body is tied to its thread if it, or anything it calls, does one of these:

| Operation | Related position |
| --- | --- |
| a call of an external operation that is not `independent` | the call |
| a call through a function value that is not known, or through an interface | the call |
| a release of a value with a function that is not known, or of an interface value | its declaration |
| an operation of a list or a map that releases elements of that kind: `clear`, `resize`, `set` | the call |
| a function that is not known goes to an external operation, also if the operation is `independent` | the call |

A handler does not help, because the operation has run. A release runs the hooks of its type, so they count as calls. For a target deciding whether the release of a native value can start a task, follow the [retained program code](24-native-targets.md) at the boundary. This does not make an operation independent or allow a callback on another thread. A loan releases nothing. An operation that releases elements of a list or a map runs the hooks of the element, also behind a loan. The body of an arrow does not count for the function that makes it. It counts where the function is called, and where it is given to an external operation, because that one calls it on this thread, now or later, also if the external operation is reached through a value that is known. A function that the library calls on another thread, or about which nothing is stated, cannot be given (LINK10). Of the operations of the language only `replace` and `replaceAll` of a text take a function. What such an arrow has taken over is released there too. A call of an async function or a generator counts as a call of its body, because its first part, or its end, runs here.

`verify/obligations/threads` adds each body after it is verified: its calls and its own reason, the first one in the source, whether an operation or a release gives it. `solve` runs once at the end. It goes from the bodies with a reason of their own to their callers, breadth first and in the order of the reasons in the source. So the reason that is reported is one with the fewest calls between, and of several such reasons the first one in the source. When several methods are required at a single site, compare their positions in that same breadth-first order before reporting once. For example, if the first method calls a helper that calls a tied operation and the second calls the operation directly, cite the second method. Preserve the order of the sites.

**Demands.** A demand is a site and a body. It comes from a type argument or a bound that relies on methods. SEND01 is at the site, with the reason. Signatures and bodies put the type arguments that they accept in one list, so each place in the source asks once, however many instances there are. A closed type is answered by its own methods. `A<N>` is accepted if the methods of `A<N>` have no reason, also if those of another `A` have one. An open type, and a method with type parameters of its own, is answered by the definition: a reason in its template, or behind a call that the template makes, is a finding, whether somebody uses the generic function or not. `program/templates/bonds` adds these definitions to the graph of the closed program. They have no body there, only calls and reasons. The demands of a body come from its typed rows after the body was accepted. So an overload that was not chosen, a round of a loop and a trial of an arrow leave none.

    function send<T extends Sendable>(x: T): void {}
    send<Handle>(h);       // SEND01 at Handle, with the call of the external operation in its hook

**Process storage.** The [process slot](16-our-libraries.md#process-storage) passes the shared owner across threads. Require both `Sendable` and `Shareable` for the closed payload, including the methods on which these bounds depend. The factory is consumed synchronously by the caller and never sent to another thread. Executor shutdown cannot retire the process owner.

**Native bounds.** When publishing an external class or operation, record only the closed type arguments at positions with an explicit `Sendable` or `Shareable` bound. Keep the two requests independent. An implication from a numeric bound, a payload reached by the check, or an unselected operation adds no request. A forwarded parameter uses the actual in the closed application.

The existing check proves the bound at the application or through the generic definition and its substitutions. Only after the final check of bodies and methods succeeds can `Program` answer yes for a recorded pair. An open type or missing proof answers no. This query starts no new checks. It gives no permission to transfer a loan and makes no claim about the platform representation.

### Where the check ends without a word

`signatures/types/threads` names every kind of type: those that cannot go, those that depend on what is inside, and those that anybody can have. A kind that is in no list stops the compiler. For the rest:

| Place | Why nothing is lost |
| --- | --- |
| a class of a file for all targets that is not in force | no program has a value of it. Each target asks about its own file |
| a static method, and the constructor of the type | a value does not lead to them. Who calls them on the other thread is asked itself |
| a method of a class from a library | what it does with threads is stated: about the class as a whole, and by `thread` at each operation for the body that calls it |
| the methods of a type that has to be read only, and that change it | with a loan for reading nobody can call them. Behind `Shared`, `Weak` and `Mutex` all methods count |
| the release of a sequence or a task that came from elsewhere | whoever made it called its body, on this thread, and counts as caller of it |
| the release of a value of a type parameter, in the definition | a value of this type comes from an input, so the caller is on this thread and knows the type. Or it comes from the object, and then the type parameter has to be `Sendable` itself |
| a call that is worked out while compiling | it does not run in the program |
| an operation that is not reached | it does not run |

### A task stays on its thread

The frontend, JavaScript and [Mojo](https://github.com/tsoniclang/tsonic-mojo/blob/main/docs/design/lld/05-tasks-and-threads.md) implement this rule. The C# and Rust designs require the same scheduling and transfer checks. A callback invoked on another thread is a separate case covered by [part 14](14-descriptions.md#11-what-is-built-and-what-a-target-needs).

**The rule.** A task runs on the thread that started it, from its first statement to its release. The same holds for the body of a `Sequence` and of an `AsyncSequence`: every step runs on the thread that made it. Whoever awaits, asks for an item or closes is on this thread too, because these three types are never `Sendable` or `Shareable`.

```ts
export async function size(path: owned<string>): Task<uint64> {
    const stats = await stat(path);            // Stats is a native handle and not Sendable
    await log(move(path));                     // the body owns `path`. A `path` that was lent would be SUSPEND03
    return stats.size();                       // the same thread
}
```

**What need not be `Sendable`:** what lives across an `await`, a `yield` or a step of `for await`, the result of a task, an item, and an error or a result that waits for a finalizer. A body with a task may use operations that are tied to the thread of the program before and after an `await`.

**Where something goes to another thread.** Core has no operation that starts a thread. So SEND01 is at exactly these places:

| Place | Checked |
| --- | --- |
| a type argument for a bound `Sendable` or `Shareable`, also of a library that starts threads: `run<T extends Sendable>(input: owned<T>, …)` | the type and the methods that it relies on |
| a claim or a type that asks for it, such as `Mutex<T>` in something that is shared | the same |
| a single owned function a library can call on another thread ([part 14](14-descriptions.md#9-use-of-the-answer)) | every source of the callable, its captures, body and releases |

**One transferred operation.** An owned callable is a value with a particular implementation. Its unqualified type alone gives no thread guarantee. For example, a helper can forward an owned `(x: owned<I>) => R` to a worker when `I` and `R` satisfy `Sendable`. A thread bound alone imposes no value use on a result parameter. Allow `void` there when no value crosses. Retain every independent value, transfer and method requirement.

In `program/search`, check the closed calls before solving thread demands. Start at the foreign input. Follow unique whole-value supplies through moves, copies and ordinary forwarding. For a forwarded input require proof at every incoming call, including recursive calls. A public entry, an escaping function with unknown callers or an indeterminate supplier is no proof. Record each body and input once. Use the same source information as for fixed function arguments. An unknown path is SEND01 at the transfer. Do not infer a property of unrelated calls from one successful transfer.

For a named function demand its body. For an arrow require owned sendable captures, demand the methods and releases that their types rely on, and demand the arrow body. Follow a captured callable to its own source. Use the existing thread graph for direct and indirect ties to the program thread. A program-only operation anywhere on these paths prevents the transfer. A target receiving a function cannot assume the proof for a different function.

A failed start ends the staged work and request once. A successful start gives one owner of the join result or failure. Resume only on the original executor. Closing the waiting task does not wait for the worker. Retire a late result there once without re-entering the closed task. Propagate the original failure report. Use the same checked transfer for blocking file work in the three native targets.

To do work on another thread, a program sends the inputs and starts the task there. The result comes back by the library that started the thread.

**What a target guarantees.**

- **The thread.** Everything that the body of a task does, up to its closing and its release, happens on the thread that started it. What waits for something outside goes on there too, also if the result arrives on another thread.
- **How it does this belongs to the design of the target**: whether the platform keeps a task on its thread by itself, or a queue does, who runs it, and what wakes it. A target uses what its platform has for this.
- **The order** in which tasks go on is that of the platform, and a program must not rely on it. For example, an `await` of a task that has ended goes on at once on .NET, because .NET does so. JavaScript keeps its own order, in which other tasks can run in between.
- **A result from another thread.** Only something for which the library says so changes the thread. A value of the language that is not `Sendable`, such as `Stats`, is made, used and released only on the thread of the task. If a target cannot do that for an operation, it leaves the operation out.

### Background tasks

A call standing alone as an expression statement that produces an owned `Task<T>` transfers that task to the background on the same thread. This applies to a function, method, arrow or library call. Parentheses preserve statement context. A conditional passes it to both arms recursively. Only the selected arm runs. A call in that position transfers its owned task, while a mere read of a place creates no owner. `move(t);` alone is a move followed by ordinary release. A declaration such as `const pending = save();` has a named owner and does not start background work. Neither a sequence nor a container holding a task is a task.

    import { setTimeout } from "node:timers/promises";

    async function handleRequest(): Task<void> {
        saveReport();
        await setTimeout(100);
    }

Evaluation of the call can fail before transfer. After transfer apply the Background [results in part 0](program/checked-program.md#results). A result that must be finished is FINISH02. A loan that cannot be stored persistently is ORIGIN02.

**One decision.** Lowering of an evaluation statement in `lowering/expressions/expressions` uses the owned result only when the expression itself is a call. The core operation `Background` takes that slot before the expression scope ends. A result whose type is still open keeps the statement context until substitution. Only an owned task becomes a transfer. The verifier applies the existing persistent-storage check in `verify/releases/retention` and the existing completion obligation to the closed result. The operation consumes the task, gives no value and adds no suspension or synchronous cleanup failure. It escapes the caller for frame placement. All targets read the same operation, including for an already completed task. None infer it from the shape of a call or a discarded temporary.

**Lifetime.** The thread owns its background tasks across returns, including a return from a worker entry. Apply the [entry and lifetime rules](program/checked-program.md#where-targets-may-differ). These rules require no transfer to another thread or particular loop implementation.

**Shared tests.** Check output before and after the caller returns, normal entry completion before the task, an uncaught failure, release of a result, an escaping loan, a mandatory result and 10,000 starts from one loop. Include a method, a library call, an arrow, a parenthesized call, the arms of a conditional and a plain read. Test unused and moved names in the targets. End an idle handler whose captured owner starts save() on drop. Require the delayed mark on normal shutdown and closure of that work on entry failure. Repeat with a handler registered during that end.

### A stop function for background work

A library that needs to stop its own background operation uses one private declaration from `common:tasks`.

```ts
export declare function background(task: owned<Task<void>>): () => void;
```

Evaluate the argument once. The operation consumes this already started task. On failure before transfer end the input and propagate the failure with ordinary cleanup precedence. On success use the same thread owner, lifetime and uncaught failure route as [Background](program/checked-program.md#results). This declaration adds no core operation. The writer returns an independent function that identifies just this registration. It holds no loan, keeps no completed frame alive and confers no right to take the outcome. Releasing the function leaves the task running.

Calling the function requests immediate close on the owning executor. Retire the stop right before starting close. If the task is executing its own callback, record the request and close at the first safe boundary without reentering that frame. A second invocation, a late invocation and shutdown cannot close it again or affect another registration. Once completion has won, finish reporting its outcome even if a stop arrives before reporting. A failure of background cleanup follows the same thread listener route as any other background end. Preserve the [target task disposal rules](#ending-ownership-of-a-task) for pending host operations. Never claim cancellation of a host action that can still complete.

Check dropping the stop function, stopping before the first wake, stopping from the current callback, stopping twice, stopping after a failure, failure while closing, concurrent shutdown and delivery to an installed listener. Include a reused slot and an unrelated operation that must keep running.

### A completion on the same executor

The private runtime module `common:tasks` supplies one operation with two overloads for a notification on the same executor. Apply the same contract on JavaScript, C#, Rust and Mojo.

```ts
export declare function suspend(
    register: owned<(resume: owned<(error: owned<Error | null>) => void>) => void>,
    detach: owned<() => void>
): Task<void>;
export declare function suspend(
    register: owned<(resume: owned<(error: owned<Error | null>) => void>) => void>,
    detach: owned<() => void>,
    referenced: owned<() => boolean>
): Task<void>;
```

The writer uses the existing task and resumption mechanism. The result belongs to the caller on the current executor. The caller assigns the identity of this wait before entry and supplies independent owned callbacks. For a shared cell, detach captures a weak reference and this identity. Registration returns no value. Its type permits storing the owned resume function without inferring a dependency of detach on resume ([part 6](06-closures.md)).

Take the supplied callbacks and call `register` once during entry with an owned completion function for this wait. Hold no guard over a callback. A registration that throws must undo any partial subscription. Invalidate its completion function, end detach and any reference predicate without invoking them and propagate the original failure. If registration signalled before throwing, retire that pending signal without delivery. After successful registration retain detach until delivery or close.

The first `resume(null)` requests success. The first `resume(error)` instead transfers that failure unchanged. Accept just one outcome. Queue delivery on the owner after registration returns. Never run the waiting continuation inside registration or notification. Complete the detach call once before delivering. A failure of detach follows the ordinary cleanup replacement rule. An invocation after the first signal or after retirement ends its incoming payload without another delivery.

Closing a pending task invalidates its continuation before calling detach. Retire only this subscription, including a queued outcome. Leave its producer and other waiters alone. A close during detach cannot start another detach. End the owned callbacks and any remaining outcome exactly once. Preserve the ordinary close failure. No polling, platform signal, cross-thread wake or independent queue. Test early and late completion, failure, throwing registration, cancellation, a duplicate signal and two subscribers.

**Keeping the program alive.** Without the third input the pending wait counts as referenced. Otherwise keep the owned predicate after successful registration. For example, `suspend(register, detach, () => socket.isReferenced())` asks about the current flag. Only the owning executor calls it, serially, outside any guard and before deciding whether to keep waiting for work. Never snapshot a Boolean at registration. Reconsider the answer after a turn that could change it and recheck queued work before sleeping or ending. Do not poll to keep the executor alive.

A false answer removes only this wait's contribution to liveness. It does not cancel the task, lose a notification or make a pending result ready. Work that is independently live, including a caller waiting for a result, retains its own claim. While other work keeps the executor running, a later true answer counts again. Once no work keeps it alive, use ordinary shutdown and close. A later change cannot restart the executor.

The question must not throw through the executor. A predicate is a synchronous read returning a Boolean. If it fails, offer the failure as this wait's outcome through the same first-outcome and detach rules. End the predicate once when the wait stops being pending. Never ask after a signal, during detach or after close. Recheck identity after a callback that signals or closes the wait. Use the ordinary owning task and queue on every target.

Test both overloads on each target. Cover an absent predicate, false from entry, true becoming false with no other work, false becoming true before other work ends, an independently live caller awaiting an unreferenced task, owner-only calls and no escaping exception. Observe one detach and no calls after retirement.

### Listener errors and microtasks

The private `common:tasks` module gives libraries access to two existing duties of the program executor.

```ts
export declare function uncaught(error: owned<Error>): void;
export declare function microtask(callback: owned<() => void>): void;
```

**Dispatch to the registry.** The common free function `offer(error: owned<Error>, task: boolean): void` transfers the report to the program's event owner. Pass true for an unhandled task failure. The common executor calls it directly. An executor in the target uses the [selected entry](24-native-targets.md#runtime-providers) only when the registry is reached. Return to the current listener turn after saving an unhandled failure. Observe that failure before the next wait, including after a live question, and at shutdown.

**Reporting a listener error.** Transfer the complete owned error to the executor. Offer its [original report](16-our-libraries.md#5-common-source) once on this thread as an uncaught exception, with the task flag clear. Use [exclusive access](14-descriptions.md#offering-a-failure) to mark it offered before entering the handler. Lend the marked report only for dispatch. Reentry is possible. Hold no guard during user code. Return to the dispatch loop without throwing through the other listeners. If nobody accepts the failure or the handler itself fails, give the unhandled report to the existing thread failure path. Keep the owned report with its place, detail and offered state through the final failure exit. End an accepted report once after dispatch. Never offer the escaping failure of the handler recursively.

**Queuing a microtask.** Transfer one callback to the executor. If admission fails, release the staged callback and propagate the entry failure. Never call it inline. After the current invocation returns, run queued microtasks in insertion order before the next timer callback, even one already ready. Append a microtask submitted by another microtask behind those already queued. Remove each entry before invocation. End each callback once after use or on shutdown if uncalled. Apply ordinary failure replacement on release. Report any escaping failure as an uncaught exception on this thread. Use the executor's microtask queue or the corresponding phase of its existing loop. Ordinary task resumption and a zero-delay alarm do not guarantee this ordering.

Check a throwing listener followed by another listener, acceptance, refusal and a failing uncaught handler. With a ready timer and microtasks A and B where A queues C, require A, B, C, then the timer. Cover entry failure and shutdown with outstanding callbacks.

### Ending ownership of a task

A task has one owner. Awaiting it takes its outcome once. Moving it hands the duty to its next owner, including the background. Otherwise the verified release ends ownership. That event and cancellation of the running body are distinct. A platform may have no operation that cancels an async function. A program that needs the result, the error or the effects of cleanup before going on must await the task.

**Common checks.** Every target gets the same exits, including `closed` and the FailedEnd of each applicable action, outstanding obligations, live places, execution thread and possible failures. Checking a close is necessary even on a target that cannot force one. A close on another target must be safe and a running body must never retain a caller's loan. In particular CLOSE01, FINISH02, MOVE02 and SUSPEND03 apply on every target. A possible failure of cleanup still counts in the analysis of a handler and in the effects of the body.

**JavaScript.** A task is a promise. Apply the task disposal rule in [part 0](program/checked-program.md#where-targets-may-differ). A stored task that fails early remains available to its eventual await. [The target design](https://github.com/tsoniclang/tsonic-js/blob/main/docs/design/lld/05-tasks-and-threads.md) specifies the checks and the observations of promises.

**Immediate close on Mojo, C# and Rust.** Closing runs on the thread of the task. If an operation outside has not ended yet, exactly one of two things happens:

| First | Then |
| --- | --- |
| the result arrives | The task owns it. If the task is closed before it goes on, closing releases the result. |
| the task is closed | The task goes on with its closing and does not wait. The program never sees a result that arrives later. It is released once, on the thread of the task, or on another one if its type can change its thread. |

Closing a stored task that has completed successfully releases its unread value once. A task that has already failed has no value to release. Its execution error ends with it. An error from releasing an unread value or closing a pending frame still reaches the closer. A background task reports its error to the thread listener.

In the C# design, runtime async starts on the owning thread. A private exception resumes the innermost wait on close. It bypasses source handlers and runs each required release. The last failure reaches the owner. Both the entry loop and worker loops drain background work on normal return.

**Where a task can be started.**

- `main(): Task<void>`: the program runs its task until it has ended.
- `main(): void` ends the ownership of its local values on exit. Background tasks already belong to the thread. The platform determines which work can keep running. See [part 15](15-iteration-and-async.md#a-main-that-waits).
- A function of the program that a library calls on a thread on which tasks cannot go on: such calls are LINK10. When they are supported, the library has to provide for it, or its contract has to say that the function must not start a task.
- An exported async function that code of the platform calls needs a calling thread on which the target can go on with it. If there is none, the call ends with an error that says so, before anything of the body runs. It never goes on on another thread.

**Not chosen.** (1) Tasks that can move, with everything across an `await` `Sendable`: most handles of native libraries, `Unknown` and unqualified values of an interface could not be used around an `await`. (2) A decision for each task by the types in its frame: a small change of a type in a library would change the order of effects in a program. (3) A function of a library, such as `spawn<T extends Sendable>(input: owned<T>, call: …)`, that starts work on another thread fits on top of the rule at any time.

## 7. Shared ownership and locks

| Written | Core | Can fail |
| --- | --- | --- |
| `new Shared<T>(v)`, `new Mutex<T>(v)`, `new Atomic<T>(v)` | `Call` of the built-in, the value is owned | no |
| `s.value`, `g.value` | a place with a `PayloadStep` | |
| `s.weak()`, `w.upgrade()` | `Call`, the receiver is read. The result of `upgrade` is `Shared<T> \| null`. | no |
| `m.lock()` | `Call`, the receiver is read and the loan stays in the guard | yes, if this thread holds it already |
| [Atomic operations](#ordered-atomic-access) | `Call` with checked order and operands | no |

- A payload must not depend on anything: `keeps` is true for the input of all three constructors, so `verify/releases/retention` gives ORIGIN02. A store through `g.value` goes to a persistent place, by the same rule as a store into a `@reference` object.
- A payload that has to be finished is FINISH02 at the `new` ([open ownership](05-generics.md#open-ownership)).
- `s.value` is read only (FIELD06 for a store) and nothing can be moved out of it or out of `g.value` (MOVE01).
- Another member is FIELD04. A member that is not called is BODY05. A wrong number of arguments is CALL02.
- RESOURCE01 for `Atomic` is in signatures. The constructor asks the same function.

The payload has the region of field 0 under the region of the `Shared` or the guard, so a test of `g.value` narrows it, and `g.value.n` lies below it. A store to a field below the payload leaves its fact, as in any object. A store to `g.value` itself leaves none.

An arrow that does not move borrows the `Shared` and not a part of its payload: the captured path ends before the payload. An arrow that moves takes the `Shared` if it is owned. A parameter that was passed by read is ARROW02 at the whole path.

**Guards.** `using g = m.lock();` is the only place where a lock can be taken. LOCK01 is at another initializer, with the declaration, and at any other call of `lock`. The walk over an expression keeps two nodes for this: the call that may take the lock, which only the initializer of `using` sets, and the receiver of the member that is being read. Use a guard name only before `.value` or as the direct [exclusive guard input](14-descriptions.md#bounded-native-inputs) in its declaring body. Otherwise report LOCK01 at the name with the declaration.

The source of a loop is held in the same way until the loop is left ([part 15](15-iteration-and-async.md#how-the-frontend-does-it)): a change of it is LOAN02 at the change. A suspension is SUSPEND03 unless the loan satisfies [the rule for loops that wait](#loops-that-wait).

A guard is a slot that is released at the end of its block. Its payload is storage of this slot. So a loan of `g.value` cannot leave the block: that is ORIGIN02 with the declaration, from the rules of part 3.

While a guard lives, a change or a move of the mutex is LOAN02 at the change, with the declaration of the guard. It is not reported at the end of the block, because the release is certain. LOCK02 is at the declaration of the second guard, with that of the first: the loan of the new guard has one entry, and a guard that is held has the same region as its only entry. A copy of a Shared still reaches the same payload. Keep a known mutex identity through this copy and field projections, including field zero. In `function f(m: Shared<Mutex<int32>>): void { const q = copy(m); using a = m.value.lock(); using b = q.value.lock(); }` the second lock is LOCK02. Where equality is uncertain, check at run time and fail only on actual reentry.

### Predicate waits

The library factory `condition<T>(mutex: Mutex<T>): Condition<T>` creates a fresh empty wait set tied
to the mutex identity. Several predicates on one mutex can use separate
sets. The condition is an owned synchronization object, usable by read
loan or through `Shared`. It can be sent and shared. It has no public
constructor, no access to T, and holds neither a payload loan nor an
owner of T. Preserve the binding through a move of the mutex. A recycled
address cannot identify a previous mutex. Use stable identity only where
required. A mutex without a condition needs no extra wait set.
Reserve zero as unbound. On first binding obtain a fresh nonzero 64-bit
number and install it once by compare-exchange. Concurrent factories use
the installed number. Never wrap to a used value. Fail before binding on
exhaustion. Neither side retains the other object.

`Condition<T>.wait(g): void` is synchronous. Its only argument is the live
local guard of a `Mutex<T>` in this body. This is the sole extra use of
the guard name under the exclusive input rule. Check the exact type, then check the actual mutex identity
while the guard is still held. A wrong identity fails with the guard held.
Evaluate the condition once before the argument. Refuse a non-guard or
a guard from a different body with LOCK01 and a type mismatch with BODY02.
Check an exclusive use of the whole guard payload, including implicit
uses by cleanup. A surviving loan at the call is LOAN02. Invalidate
narrowing and value facts under the payload on both continuations.

Publish writes, register as a waiter and release the mutex atomically
with respect to a notifier acquiring that mutex. A signal after registration
and before the actual park must be observed. Sleep without polling. On
wake, including spurious wake, remove the registration, reacquire the same
mutex and refresh its payload before executing any continuation. Repeat
an interrupted native wait or reacquire before propagating its failure.
Do not run user code while unlocked. Retain the guard's original single
unlock obligation throughout. A wait cannot suspend a task, transfer a
guard, release another lock or permit recursive locking.

`signal(): void` chooses at most one registered waiter, exactly one if
there is one. `signalAll(): void` selects all waiters registered at the
notification. Neither transfers the lock. A program changes the predicate
under the mutex and rechecks after each wait. Keep the set alive through
the last operation. The condition can outlive the mutex without granting
access to dead storage.

Exercise two conditions on one lock, notification at the release boundary,
a late waiter, competing waiters, payload replacement, a mismatched guard
caught while holding its original lock and one final unlock on every exit.
Reject a live payload borrow and stale narrowing. JavaScript refuses
a reached factory, wait or signal without a condition provider at target selection
(`JS_PROVIDER`). Unused declarations need no provider.

### Ordered atomic access

`Atomic<T>` accepts booleans, integers through 64 bits and the admitted `pointer.Pointer` role with one `Plain`
element argument. Resolve aliases first. Test the registered declaration,
never its spelling or representation. A raw pointer as payload does not
make raw pointers static arguments. Use the same payload predicate for
named types and construction. Keep the scalar static-bound check separate.
Refuse floats, records, optional addresses, references and an unproved
open type with RESOURCE01. Reject 128-bit integers on every target at
compile time. Recommend `Mutex<int128>` or `Mutex<uint128>` respectively.
A 16-byte layout alone supplies no portable indivisible operation. Never
hide a blocking lock to emulate a wide integer cell.
Moving a cell preserves identity. A read
loan of the cell suffices for every operation. Copying the payload
neither copies the cell nor shares ownership of any pointee.

| Member | Values before the order | Result and effect |
| --- | --- | --- |
| `load` | none | T observed |
| `store` | T | void, replace |
| `exchange` | T | previous T, replace |
| `compareExchange` | expected T, desired T | previous T, replace on equality |
| `fetchAdd` | T, integers only | previous T, add modulo `2^width(T)` |

Read the receiver and then each value once in source order, including
desired on a mismatch. Use the ordinary conversions to T. Complete
preparation before the effect. Failure leaves the cell unchanged and
uses the existing release route. A read-modify-write observes the
immediately preceding value in that cell's modification order, even
when the result replaces it with equal bits. Comparison is strong.
Mismatch is a load. There is no spurious failure. The observed value
never narrows a later read. No intermediate read or write is visible.

An order is an ordinary constant expression in the `uint8` domain.
Use [static evaluation](07-evaluation.md#values-required-by-types).
The names in the table are examples. Equal constant values have the
same meaning regardless of name, qualification, import or alias. Resolve
an open static term when its instance closes. Reject a dynamic expression
and an unknown value at the order argument. Retain only the checked order
in the call. A library can use the same constants as ordinary arguments.

Omit the trailing order for sequential consistency. For compare-exchange
the first order governs success. Derive an omitted failure order by
dropping the release part (Release gives Relaxed, AcqRel gives Acquire,
SeqCst stays SeqCst). A second explicit order must be in the last column.

| Example constant | Value | Load | Store | Successful update | Failure orders allowed on comparison |
| --- | --- | --- | --- | --- | --- |
| `Relaxed` | 0 | yes | yes | yes | Relaxed |
| `Acquire` | 1 | yes | no | yes | Relaxed, Acquire |
| `Release` | 2 | no | yes | yes | Relaxed |
| `AcqRel` | 3 | no | no | yes | Relaxed, Acquire |
| `SeqCst` | 4 | yes | yes | yes | Relaxed, Acquire, SeqCst |

A cell has a single coherent modification order consistent with
happens-before. Relaxed gives atomicity and coherence alone. Release
publishes preceding actions. Acquire observing that release, or a member
of its release sequence of contiguous read-modify-writes, synchronizes
with it. AcqRel combines both halves on an update. SeqCst accesses and
library fences with that order additionally participate in a single total order consistent with
strong happens-before and coherence, as in the C++20 atomic and fence
rules. A release fence before a write can supply the release side and
an acquire fence after the observing read can supply the acquire side,
including when both sides use library fences. Two fences alone transfer nothing.
A target may strengthen orders. It cannot split an update, invent a
weaker order or implement a process-wide order with independent cell
locks alone. No operation promises lock freedom. An exclusive implementation
must synchronize all accesses to the same cell, preserve the total order
and run no user code inside the operation. Only the [single-thread
proof](24-native-targets.md#4-structure) permits ordinary storage when
no externally observable synchronization remains.

`Atomic<Pointer<U>>` synchronizes address values only. Compare by address
within the target's address space and preserve the actual pointer read,
including provenance. A target may carry the address as one word where
public platform conversions preserve usable pointer identity and
provenance. Refuse the reached operation if the representation cannot
preserve these guarantees. No pointer arithmetic, implicit pin,
dereference or new access rights. The cell can be sent and shared.
This grants no independent transfer capability to Pointer. Allocate,
publish, retire and reclaim under the obligations of [part 30](target-access/30-memory.md#3-raw-addresses).
Equality cannot prove allocation identity after reuse.

```ts
import { Pointer } from "@tsonic/pointers";
import { Atomic } from "lang:threads";
const AcqRel: uint8 = 3;

function detach(cell: Atomic<Pointer<uint8>>, empty: Pointer<uint8>): Pointer<uint8> {
    return cell.exchange(empty, AcqRel);
}
```

`types/builtins/operations` owns operation identities. `typing/rows/offers`
selects the available family and `typing/resources` checks domain,
operands and order once. Publish [checked call facts](program/checked-program.md#atomic-call-facts).
No member for the domain gives FIELD04, wrong arity CALL02, wrong
operand BODY02 and an illegal order ORDER01 at the argument. For example,
with `a: Atomic<int32>`, reject `a.load(Release)`,
`a.store(0, Acquire)`, `a.compareExchange(0, 1, Release,
Acquire)` and `a.load(5)`. A constant alias of `Acquire` is valid for load.
A runtime `uint8` parameter is invalid there. Reject `fetchAdd` on a
boolean or pointer and `new Atomic<float32>(0)`. Test every row, default
and explicit ordering, signed boundaries, failed preparation, one winner
under contention, publication through a release sequence and fences,
and address exchange without dereference.

## 8. External operations

Read the [contract of part 14](14-descriptions.md#4-facts). Keep the receiver distinct from the numbered inputs. The two changes, retention, callbacks and any condition apply to the indicated place.

| Fact | Used by |
| --- | --- |
| entry failure | `outcomeOf`, `scan` |
| failure of execution or close | `executionMayFail` and `closeMayFail` for the returned work |
| change `None`, `Contents`, `Replace`, for each of the two ends | typing: facts of the place after the call and at the handler. verify: `replaces`, for either end |
| kept | `verify/releases/retention` |
| independent | `verify/obligations/threads` |
| condition | `ExternalUse.permitted` |
| reentry and repetition | Check their form. Use the conservative case for the program. A target may keep its own facts by operation id as in [part 14](14-descriptions.md#4-facts). |

After `Contents`, what is known about the place itself stays and what is known about anything below it ends. After `Replace` both end. After `None` nothing changes, although the parameter is `mut`. Both columns start from the facts after the arguments and their moves. A change of a value that a test has narrowed leaves the tag around it.

**Acknowledgement.** A call with a condition on the operation, receiver or input must be the direct body of `unsafe(() => …)`. A [device barrier](25-kernels.md#checking-the-closed-instances) permits this acknowledgement independently.

| Finding | Where | Related |
| --- | --- | --- |
| UNSAFE01 | a call or a construction without it, or the name used as a value. The reason names every condition: the text that was stated, or that an input must not be the smallest number of its type. One of an input begins with the name of the input. | the name in the declaration |
| UNSAFE02 | `unsafe` around something other than a direct call, construction or [single access](target-access/28-access.md); or the inner call or construction, if its operation has no condition. A [condition on a checked body or interface method](14-descriptions.md) applies at the selected call or construction too. | the name in the declaration, if there is one |
| UNSAFE03 | an input that is known to break a condition | the parameter |

An `Invocation` therefore has two nodes: the one that gets the result and the call, which owns the arguments and has the findings. They differ only here.

For the call and construction forms, `acknowledged` unpacks the arrow: no parameters, no written result, an expression that is a call or a `new`. It is typed at this place, by the usual selection, with a mark that belongs to its request and not to its arguments. So `unsafe(() => abs(abs(x)))` is UNSAFE01 at the inner call, and only the constructor that was selected gets the permission in `unsafe(() => new Port(open()))`. A function of the program with the name `unsafe` is an ordinary function.

UNSAFE03 uses the values that typing knows. If the value is only known in an instance, `instances/checks` finds it like a shift that is too large. For this the call and its arguments keep their own origins. Only the result has that of the whole `unsafe(…)`.

**Facts at the two ends.** The change of a `mut` input is applied when the call is finished. From the facts after the arguments, the column for an error is applied and goes to `routeError` if the operation may fail. Then the facts are put back and the column for success is applied. A call of an external operation that cannot fail is no edge of failure.

**An operation that ends later.** Its result can be or contain a task or a sequence. Apply the separate entry, execution and close effects of [part 14](14-descriptions.md#4-facts). Two duties hold for every such operation of a library and of a native file, on every target:

- It gives a result or an error once: once for each task, and once for each step of a sequence that is waited for. Beside that a sequence has one close, also when a loop leaves it early. An error at the call itself is an error of the call, and one that comes later is an error of the task.
- It keeps no loan of an input after the call. What it needs later is an `owned` input or a copy. Nobody can check this in a native file, so it is a duty of its author. If a type of the platform shows such a loan, the reader leaves the operation out.

[Ending ownership of a task](#ending-ownership-of-a-task) governs late results and cleanup. A library may offer explicit cancellation. The loss of an owner alone makes no portable promise that the external operation stops.

**In the program.** A template is read with its own demand, so its external operations have ids of their own. When an instance is formed, each one is looked up in the demand of the closed program. `ProgramRows.externals` has one row for each application of an operation that is used, in the order of first use: module, name, signature, contract. An external operation as a value is a `CallableConstant` with this id. Evaluation refuses an external call unless it is an [ast operation](07-evaluation.md#7-what-may-not-run), and refuses a lock or a call of a suspended body. `evaluate/control/call` keeps the trail for CONST03.

## 9. Retention

- A generator keeps all of its inputs from `Start` on. An input whose type has a loan field is ORIGIN02 at the parameter, with the `*`. For a function or an interface value the caller gets the finding, as for any input that is kept.
- An async function keeps an owned input if a loan that came inside of it is still needed after a suspension. The loan can be in the input itself, or in a local, a temporary, a list, a sequence or another value into which it was moved. `verify/checks/loans` notes for each suspension which slots hold such a loan, and `verify/releases/retention` compares that with the slots that live across it. For a function, an interface value or a value whose type is a type argument, only the caller knows what is inside, so the caller gets ORIGIN02. A loan that the declaration of the input shows is ORIGIN02 at the input, with the suspension. An input that ends before the first suspension is not kept.
- A call of which only the type is known keeps every owned input that can hold a loan, unless its result names this loan.

      async function serve(handler: owned<(request: owned<Request>) => Task<void>>): Task<void> { … }
      serve(async (request: owned<Request>): Task<void> => { … });       // accepted
      serve(async (request: owned<Request>): Task<void> => { log(n); }); // ORIGIN02 at the arrow, which borrows the local n

- A value that is yielded, and the result of an async function, must not depend on anything. `yield new View(p.n)` with a local `p` is ORIGIN02 because the value can outlive the sequence.

## 10. Rules

| Code | Rule | Where |
| --- | --- | --- |
| SUSPEND01 | the result type and the inputs of an `async` function or a generator | signatures/inputs/type-syntax, signatures/types/results, typing/closures/arrows |
| SUSPEND02 | `await` and `yield` only in the function they belong to | typing/resources/suspension |
| SUSPEND03 | no guard or loan across a suspension except the loans allowed by section 5 | verify/checks/loans, verify/releases/suspension, verify/obligations/blame |
| CLOSE01 | no suspension while a sequence or a task is closed | verify/releases/suspension |
| LOCK01 | a lock is taken in a `using` | typing/branches/guards |
| LOCK02 | no second lock of the same mutex | verify/checks/loans |
| SEND01 | what goes to another thread can go there | signatures/types/threads, verify/obligations/threads |
| ORDER01 | dynamic, unknown or incompatible memory order | typing/resources |
| RESOURCE01 | the types that `Atomic`, `Shared` and `Mutex` accept | signatures/types/named-types, typing/resources/resources |
| EXTERNAL01, EXTERNAL02 | a contract fits the declaration | signatures/inputs/external |
| UNSAFE01 to UNSAFE03 | an acknowledgement stands at the call that needs it, and no condition is known to be false | typing/calls/externals, instances/checks |
| FINISH02 | a value that has to be finished survives no closing | verify/releases/release, verify/obligations/unfinished |
| CONST03 | tasks, locks and external operations do not run in an evaluation | evaluate |

Apply the following diagnostic rules.
- The two programs above with `break` in a finalizer and with a yielded view are refused.
- A value that has to be finished must not be lost if a release fails (section 4).
- A local initialized with one function and then assigned another has no single known function, even if both are known. A `let` assigned just one known function in total has a known function.
- What lives across a suspension need not be `Sendable`, and a task and a sequence never are (section 6).
- An operation that ties a body to its thread is the one with the fewest calls between, not the last one found.
- LOCK02 also holds for a lock through a local loan of the same mutex.
- After an error, a local whose initializer failed is not LOCAL01 as well.

## 11. Tests

- `test/cases/corpus/concurrency`: one case for each row and example of sections 3 to 9. Include the reference probes listed in [part 12](12-cases.md#6-whole-projects).
- `test/verify`: hand-written bodies for `closed` and FailedEnd on each kind of exit, with nested finalizers that end normally, fail, return and jump; for chains over branches and loops; and for `verify/obligations/threads` with bodies in both orders and in a cycle.
- `test/evaluate`: every kind of body with a suspension stops the evaluation with its trail.
- Random bodies with suspensions, compared with the reference. A second implementation by enumeration of paths gives `live`, CLOSE01 and the releases of `closed`.
- The interpreter does not run tasks. Every backend runs the emitted programs for completion, error, ownership and locks. Test input cleanup before first request on every target, including a failing end and an exceptional departure. Test immediate close at each suspension and its failures on each target with immediate close. JavaScript tests its refusals, late outcomes and native iterator closing. See [the JavaScript test design](https://github.com/tsoniclang/tsonic-js/blob/main/docs/design/lld/08-tests.md#3-shared-cases).
- Loops that wait: each kind of source and each owner; a source that is moved or gets another value in the loop, directly and through an arrow; an owned list on which another view exists; a loop in a loop, with the cursor of the outer one as the index; closing at the `await` and an error there, with a release that reads the item. The release runs once, after what the round made, and before that of the source.
- 1,000 suspensions with 1,000 locals, of which few are used later, with the work that is charged.

Methods and arrows with `async`, generators and `for … of` follow the same rules for suspensions, threads and lifetimes. [Part 15](15-iteration-and-async.md) has what is special about them.

## Required results

- Each type argument that relies on a method tied to its thread has its own SEND01.
- SEND01 is related to the first reason in the source, whether an operation or a release gives it. If a method releases an input that is a function and then calls a function, it is the declaration of the input.
- A value that has to be finished and lives across several points where a sequence can be closed has a finding at each of them, as in an async function.
- A yielded value gets the element type as its expected type, like a returned one: `yield 1` is a `uint8` in a `Sequence<uint8>`.
- If the result of an async function depends on a loan in one of its inputs, the finding is at the call that passes a loan of something that ends (ORIGIN02), as for any function that keeps an input.
- A loan that a suspension has ended is SUSPEND03 at the use that needs it, with the whole place, for example `v.n`. If there is no such use, there is no finding.
- An owner of an open type that lives across an `await` carries its [conditional duty](05-generics.md#open-ownership) onto the cancellation edge. For a finish owner still live on that edge, require FINISH02 at the closed application with the `await` as related site. For an ordinary owner check its release on cancellation. For `p.n = await load()` with an unsupported borrowed input p, SUSPEND03 is at the assignment.
- `await` of something that is not a task is SUSPEND02, also if the operand could not be moved. Each lock call at a wrong place has its own LOCK01.
