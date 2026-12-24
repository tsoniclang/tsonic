# Low-level design, part 9: tasks, sequences, locks, threads and external operations

This part covers `async`, `await`, `function*`, `yield`, `Task`, `Sequence`, `Shared`, `Weak`, `Atomic` and `Mutex`, `using`, the check of what may go to another thread, and calls of external operations with their contracts.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| typing/suspension | Whether `await` and `yield` are allowed here, their operand and their type | What lives across them |
| typing/resources | Creating `Shared`, `Mutex` and `Atomic`, and the members of the library types | Loans, releases |
| typing/guards | The local of `using`, and where the name of a guard may be | Whether the lock is held already |
| typing/externals | `unsafe(() => …)`, and what a contract says about the inputs of a call | Choosing the overload |
| lowering/suspension | `Start`, `Await`, `Yield` and the form of a body | Rules |
| lowering/resources | Built-in calls, and the step into the payload of a `Shared` or a guard | Rules |
| verify/suspension | The third walk, for bodies with a suspension: values that live across one, and a suspension while the body is being closed | Loans |
| verify/suppliers | The one body, or external operation, that a function slot is known to hold (section 4) | |
| verify/fallible | Which releases of a body can end with an error, and at which scope and operation one does | Where the error goes |
| verify/threads | What a body does that ties it to its thread, over all bodies, and the demands that wait for the answer | Which types have the capability |
| verify/callers | For each row the calls of it, for the two solvers that go from a body to its callers | |
| verify/crossings | The loans inside of owned inputs that each slot holds at a suspension | Whether the slot is needed later |
| program/externals | The external operations that bodies use, each with its type arguments, in the order of first use, and their rows in the program | The provider |
| program/contents | Everything that a value of a type owns, each type once | What the answer is for |
| program/bonds | The nodes of the thread graph that no closed body has: definitions of generic functions, the demands of templates and those of type arguments | What a body does |
| program/reliances | The methods that a type with a capability relies on, for the type arguments that need one | What a method does |

`signatures/threads` derives `Sendable` and `Shareable` of a type and `signatures/external` checks a contract against its declaration. Both exist and stay.

**Entry points in files of other parts**

| What is added | Where |
| --- | --- |
| an `await` goes to `AwaitSite`, a call of the core operation `unsafe` to `acknowledged` | typing/spine |
| `yield` goes to `YieldSite`, `using` to `GuardSite`; the result of an async body is the argument of its `Task`, the one of a generator is void | typing/check |
| a member of a library type goes to `ResourceUse.member`, `new` of one to `ResourceUse.construct`; a chosen external operation goes through `ExternalUse` | typing/callee, typing/calls |
| the change of a `mut` input is that of the contract, at both ends of the call | typing/application, typing/spine |
| `Payload` in each walk over places: what is known, narrowing, captures, coalescing, transfers | typing/paths, typing/places, typing/known, typing/captures, typing/coalesce, typing/transfers, typing/callables |
| the variants of section 2 | typing/expressions, typing/statements |
| the thread bounds of a type argument, and the demands that follow from them | typing/callee, signatures/threads |
| the new variants, the first operation of a generator, the step into a payload | lowering/expressions, lowering/lower, lowering/places, lowering/pins |
| the form of a body, and the result type of its header | program/declarations, program/translation |
| an external operation gets its id | program/demand, program/targets |
| the ids of a template become those of the closed program | program/instantiate, instances/relocate |
| the answers about an external operation | program/sites |

## 2. Data

| Type | Fields | Meaning |
| --- | --- | --- |
| `Awaiting` in typing/expressions | task | The expression has the type of the result |
| `ResourceCall` in typing/expressions | operation, type, first, count, input | A built-in operation of this resource. A receiver is the first input. `input` is the type of the value that is given, if there is one. |
| `Payload` in typing/expressions | base, rights | The value inside a `Shared`, read only, or inside a guard, which can be changed. Nothing can be moved out of either. |
| `Yielding` in typing/statements | value, element | The element type is that of the sequence |
| `FunctionModifier` in syntax/modifier | word, star | The places of `async` and `*`. The kind of a body follows from these two and is computed from its function or arrow, not stored ([part 15](15-iteration-and-async.md#2-async-methods-and-arrows)). |
| `BuiltIn` in types/operations | label, inputs, effect | The built-in operation that was selected. Typing, core and the evaluator use the same constant ([part 18](18-text-and-maps.md#5-how-the-frontend-does-it)). |
| `Crossing` in verify/suspension | cut, earlier | A chain: this value was there before these suspensions. It is sorted by operation and equal chains are one row, so two paths meet by content. |
| `Closing` in verify/suspension | protect | On some path the body is being closed, and this is the region whose finalizer ran first |

`Selected` stands for an external operation too: its header has the slot of the contract. A call that is acknowledged is the same `DirectCall`, with the whole `unsafe(…)` as its node. So there is no new expression for it, no closure and no operation in core. `using` is a `Declaration` of a local with the type `Guard<T>`.

Core already has `Start`, `Await`, `Yield`, `PayloadStep`, `BuiltInTarget` and `ExternalId`. `Evidence` gets these questions:

| Question | Answer |
| --- | --- |
| `form()` | whether the body waits, and whether it gives a sequence |
| `settles(type)` | a task of this type can end with a value |
| `mayFail(external)`, `independent(external)` | from the contract |
| `keeps(target, input)`, `replaces(target, input)` | from the contract or the built-in, for either end of the call |
| `supplied(constant)` | the body or the external operation of a function constant |
| `unreliable(type)` | its release can fail: it owns a task, a sequence, a function or an interface value |
| `conceals(type)` | it owns a function or an interface value, so nobody knows what its release runs |
| `hooks(type)` | the cleanup methods that its release runs |
| `obliged(type)` | the class that somebody has to finish in a value of this type |
| `stores(target)` | the call puts its inputs into new shared storage: the constructor of `Shared`, `Mutex`, `Atomic` or of a `@reference` class |
| `guard(type)` | it is a `Guard` |

**How the program answers.** `program/layouts` follows owned storage already for `finishes` and `releases`. Two more facts go along the same edges: `unreliable` starts at a task, a sequence, a function and an interface value, `conceals` at a function and an interface value. A `Shared`, a `Weak`, an `Atomic`, a `Mutex`, a `Guard`, a `Task` and a `Sequence` have a release of their own, and their payload is in the walk. A `Weak` and a `Guard` do not own the payload, so no fact goes from it to them. `hooks` collects the cleanup methods below a type along the same owned edges.

## 3. Tasks and sequences

1. A function, method or arrow with `async` or `*` is an ordinary function for a caller. A call gives an owned `Task` or `Sequence`. It cannot fail and always completes: an error of the body arrives at `await` or at the advance. `Effects` answers this from the form of the body.
2. `await` takes an owned `Task<T>` and gives a `T`. A name needs `move` (BODY04). `await` can fail. After an `await` of `Task<never>` nothing is reached.
3. `yield` takes an owned value of the element type. It is a statement.
4. SUSPEND02 is at the `await` or the `yield`, with the function or the arrow around it, if the form does not allow it. It is at the operand of `await`, with the word `async`, if that is not a task.
5. The signature rules SUSPEND01 are in signatures already.
6. A body of the form sequence begins with `Start`, after its inputs are owned. Its origin is the function with the role `roleSuspension`, which stands for the `*`.
7. The result slot of an async body has the type of the argument of its `Task`. The header that is published has the `Task` itself.

For the facts of typing, an `await` is a call without arguments, and `await` and `yield` have a second way out: the body is closed. `flow/routes` gets `routeClosed`. It passes handlers, enters each finalizer around, and goes on after it. Without it a finalizer would not know what holds at a `yield`, which cannot fail:

    v = 4;  try { yield 1; } finally { see(v); }

`Start` needs no route, because it is outside every region.

## 4. Closing and failing releases

`verify/forward` walks two more edges. Both are described in [part 0, section 5](00-core-and-program.md#5-releases).

**closed.** `Start`, `Await`, `Yield` and an `Advance` that waits leave through `closed`, after `take`, with the state of `failed`. The edge passes all handlers around the suspension and waits at each finalizer. `Departing` gets `closing` beside `failing`. Whatever leaves a finalizer that runs for a closing edge is closing too: an error, a return, a `break`. It passes handlers and waits at the finalizers further out as closing. Only the arrival at a loop ends it. The walk for the facts of a finalizer, which stands for all edges that wait there, is closing if one of them is.

FINISH02 needs no new code: an exit of the `closed` edge lists what is still owned. It is at the suspension, with the declaration of the owner. For `Start` it is at the `*`, with the parameter.

**released.** A release can fail if the type contains a task, a sequence, a function or an interface value. For an unknown type the instance decides. If `verify/suppliers` knows the function, its captures decide. The first walk notes each pair of scope and operation whose list has such a release, and the later walks read this. After such a list the edge `(operation, released)` leaves from the point that part 0 gives for it, as an error does. An edge that is failing or closed already needs no second one. A `break` out of a closing finalizer does, and its error is closing.

    const k = new Ticket();
    { const t = start(); }        // FINISH02: closing `t` can fail, and then `k` is lost
    move(k).end();

**What a function slot holds.** `verify/suppliers` answers for a slot which closure or function constant every call of it runs and every release of it ends. The answer holds for the whole body and not for a point in it, so it is only given if the slot never holds anything else. A slot can get a value in these ways, and there is an answer only if exactly one of them occurs, and only once in the text of the body:

| Way | Counts as |
| --- | --- |
| an input, also the receiver, and a capture | a value that nobody here knows. It is there before the first operation, so a later assignment is always the second one. |
| an operation that fills the slot as a whole, also in one branch or in a loop | one for each such operation |
| an operation that takes a value apart, for a pattern, a list or a split | one for each of its slots. What a part holds is not known. |
| a loan for change of the slot | any number |

The one operation then has to be a closure, or a move, a copy, a loan or a write of a slot or a constant with an answer. A call, an `await`, an item of a loop and a place inside of something else, such as a field, an element or what a loan of an input refers to, have none. In a loop one operation can fill the slot many times. Each closure is then made by the same body, and its captures are slots with an answer of their own.

    function swap(g: owned<() => void>): void { g = () => {}; }     // releases the function of the caller, so it can fail
    go(g: owned<() => void>): void { g(); g = () => {}; }           // calls it, so it is tied to its thread

Whoever needs an answer for a point in the body has to ask the walk and not this file. Without an answer the type decides: the call and the release of a function that nobody knows can do everything.

0.2.0 accepts this. `Effect` gets the field `written`: the body fails by an operation of the source, or by such a failure in something that it calls. DROP03 asks for it. `fails` includes the releases. Both come from one walk along all edges ([part 8, section 5](08-failure.md#5-effects)): a `throw` in a handler that only a release leads to is a written failure. A body that catches the error of a release, or that only passes the value on, does not fail by it.

The errors of a task or a sequence stay inside of it, so nothing of this passes from such a body to its callers.

## 5. What lives across a suspension

**Loans** (SUSPEND03, in `verify/loans`). A suspension breaks every loan, as a change of its place does, with the suspension as the cause. The exception is a loan that came inside of an owned input: it does not refer to the frame, and [section 9](#9-retention) decides about it. A loan of a parameter that was passed by read or for change is broken like the others.

A second exception is an input that is prepared for a call and that has no name: `use(new P(1), await step())`. The frame owns the temporary `P`, nothing else can reach it, and the call that follows is the end of the loan. So the loan stays if all of this holds:

- the loan is in a loan slot, and exactly one operation fills the slot (`Suppliers.temporary`);
- that operation lends an owned slot without a name, or a part of it that is not behind a loan, or passes on such a loan;
- no loan is in the temporary at the suspension. A `View` of something, and an arrow that borrows, have one.

A named local is not a temporary, also if it is lent through one: `use(k, await step())` stays SUSPEND03. The temporary itself lives across the suspension, as a local does.

| Held | Finding | Related |
| --- | --- | --- |
| in a temporary, which is always used later | at the suspension | where the temporary was filled |
| in a value with a release, which the `closed` edge runs | at the suspension | the declaration |
| in a named value or an input that is used later | at that use | the declaration |

    async function f(x: Counter): Task<int32> { const y = await pause(); return x.n + y; } // SUSPEND03 at x.n
    async function f(x: int32): Task<int32> { const y = await pause(); return x + y; }     // accepted: x is a copy
    return add(n, await pause());                                                          // accepted for add(a: int32, b: int32)
    return read(new View(x), await pause());                                               // SUSPEND03 at the await
    using g = m.lock();  return await pause();                                             // SUSPEND03 at the await
    return use(new P(1), await pause());                                                   // accepted
    return use((): int32 => 1, await pause());                                             // accepted
    return use((): int32 => z, await pause());                                             // SUSPEND03 at the await, the arrow borrows z

### Loops that wait

    async function all(paths: owned<string[]>): Task<uint32> {
        let sum: uint32 = 0;
        for (const path of paths) {
            const count = await size(path);
            sum += count;
        }
        return sum;
    }

A third exception is the loan of a loop. A loop over an array, a list, a text, a map or a set can contain an `await` or a `yield` if the function owns the source: a local, an owned input, an owned receiver, a part of one of these, or a temporary such as the result of a call. The loan of the source and what it gives in a round, the item, `key` and `value`, stay. So do names that are parts of an item, as in `const name = path.name;`.

**Reason.** The rule of this section is about the frame of the caller. The source is in the frame of this function, which stays as it is while the function waits. Nobody can change or move it: that would need a loan for change, which is LOAN02 at the change, also through an arrow. So a refusal would protect nothing, and the only way around it, a loop with an index, reads the same list.

The loan stays if all of this holds:

- it is for reading, and exactly one operation fills its slot: a `Borrow`, or a `Write` of a temporary that exactly one `Borrow` fills. The slot of a loop and the local of an item are filled by such a `Write`;
- its place begins at an owned slot of this body, or at the slot of a loan that stays by this rule;
- on the way there is no other loan, no `Shared`, `Weak` or `Mutex`, and every index is a constant or the index or cursor of a loop;
- the loan of the owned slot itself is in the `loopSlot` of a source. All other loans go through it.

What follows is SUSPEND03 as before: a source that was lent to the function, also a slice, `this` without `owned`, and a capture; the item that `at` of an `Indexed<T>` gives, if it is used after the `await`; and a named loan outside of a loop, such as `const first = paths[0];`. A value that has the loan inside, such as an arrow, a `View` or an object with a `borrow` field, is no slot that a `Borrow` fills, so it does not live across the `await` either. The finding stands at the `await`, once for each loop: a loan that came from that of the loop, and one that it came through, are no findings of their own there. Its text says to take the source as `owned<T>`.

`Facts.live` names the slot of such a loan and the slots in its place: that of the source, or of the loan on the way, and the index or the cursor. So everything from which it is made is there. `Fillers.lent(slot)` gives the `Borrow`, and a target makes the loan again from its place after the suspension, before its first use. A finalizer is a use: if closing the task or an error leaves the loop while it waits, and a `finally` on this way reads the loan, the loan is made again before that. No release reads it, because no value has it inside. The source is released after everything that was made in the round. JavaScript needs nothing. In .NET a `ref` cannot be in a frame, and the place is enough to make it again.

A guard holds a loan of its mutex and has a release, so it needs no rule of its own. A dead loan is no finding. A new value of a local is not broken. If several operations have broken a loan, the first one gives the code.

**Values** (`verify/suspension`). The walk has one fact for each slot: the chain of suspensions since its value was stored. A suspension adds itself to the chain of each slot that holds something. A store of the whole slot removes it, and a join has the suspensions of both paths. Equal chains are one row, sorted by suspension. A use follows the chain, writes the pair of suspension and slot into `Facts.live`, and stops at a row that it has seen for this slot. So a use costs only what is new for it. A suspension looks at the slots that hold something. It gets them from the log of `flow/facts`, and each one is charged. A slot without a name, and an owner with a release, live across a suspension as soon as they are there. That includes a result or an error that waits for a finalizer.

An owner that has lost a part cannot reach a suspension: the `closed` edge would release it, and that is MOVE02. So in a body that the first walk has accepted only whole slots live across one.

A backward pass would need a second walk against control, with finalizers and loops, for the same pairs. Here the slot that is used is known at the use, and that is where the finding is.

**Closing twice** (CLOSE01, same walk). When a finalizer runs for a `closed` edge, the body has the fact `Closing`. A join keeps it if one path has it. A suspension that is reached with it is CLOSE01, with the whole `try`. This includes one after the finalizer:

    while (ask()) { try { yield 1; } finally { break; } }
    yield 2;                                                 // CLOSE01, accepted by 0.2.0

A handler is not entered by closing, so `catch (e) { await retry(); }` is allowed.

The walk runs only for a body with a suspension, after the other two, and only if the loans are in order. It uses `Forward` with its own `Rule`.

## 6. Threads

**Types.** `signatures/threads` answers for a type and collects the methods that it relies on. A function type, an interface, a loan and a guard have no capability by themselves.

**No loan of the caller crosses a suspension**, also in an owned input, a capture, an interface value or a value that only a release uses, and also if the `await` has its result already. This is a rule about the frame of the caller and does not follow from threads: while a task waits, other code on the same thread runs and could change or end what the loan refers to. A value that ends before the first suspension is not concerned. The only exceptions are the temporary and the loop of section 5, which are in the frame of this function. For what an owned input hides, see section 9.

**Bodies.** A body is tied to its thread if it, or anything it calls, does one of these:

| Operation | Related position |
| --- | --- |
| a call of an external operation that is not `independent` | the call |
| a call through a function value that is not known, or through an interface | the call |
| a release of a value with a function that is not known, or of an interface value | its declaration |
| an operation of a list or a map that releases elements of that kind: `clear`, `resize`, `set` | the call |
| a function that is not known goes to an external operation, also if the operation is `independent` | the call |

A handler does not help, because the operation has run. A release runs the hooks of its type, so they count as calls. A loan releases nothing. An operation that releases elements of a list or a map runs the hooks of the element, also behind a loan. The body of an arrow does not count for the function that makes it. It counts where the function is called, and where it is given to an external operation, because that one calls it on this thread, now or later, also if the external operation is reached through a value that is known. A function that the library calls on another thread, or about which nothing is stated, cannot be given (LINK10). Of the operations of the language only `replace` and `replaceAll` of a text take a function. What such an arrow has taken over is released there too. A call of an async function or a generator counts as a call of its body, because its first part, or its end, runs here.

`verify/threads` adds each body after it is verified: its calls and its own reason, the first one in the source, whether an operation or a release gives it. `solve` runs once at the end. It goes from the bodies with a reason of their own to their callers, breadth first and in the order of the reasons in the source. So the reason that is reported is one with the fewest calls between, and of several such reasons the first one in the source. Nothing that is not on the way changes it.

**Demands.** A demand is a site and a body. It comes from a type argument or a bound that relies on methods. SEND01 is at the site, with the reason. Signatures and bodies put the type arguments that they accept in one list, so each place in the source asks once, however many instances there are. A closed type is answered by its own methods. `A<N>` is accepted if the methods of `A<N>` have no reason, also if those of another `A` have one. An open type, and a method with type parameters of its own, is answered by the definition: a reason in its template, or behind a call that the template makes, is a finding, whether somebody uses the generic function or not. `program/bonds` adds these definitions to the graph of the closed program. They have no body there, only calls and reasons. The demands of a body come from its typed rows after the body was accepted. So an overload that was not chosen, a round of a loop and a trial of an arrow leave none.

    function send<T extends Sendable>(x: T): void {}
    send<Handle>(h);       // SEND01 at Handle, with the call of the external operation in its hook

### Where the check ends without a word

`signatures/threads` names every kind of type: those that cannot go, those that depend on what is inside, and those that anybody can have. A kind that is in no list stops the compiler. For the rest:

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

Built: the frontend and the JavaScript target. Not built: what a native target has to guarantee.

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
| an input that a library calls on another thread (`calls` in [part 14](14-descriptions.md)) | not supported yet: LINK10 |

To do work on another thread, a program sends the inputs and starts the task there. The result comes back by the library that started the thread.

**What a target guarantees.** Each thread on which tasks are started has one **loop**: a queue of what is ready to go on, and a dispatcher that runs the entries one after the other on exactly this thread, its owner.

- A dispatcher that does not guarantee the owner thread is not enough. On .NET this excludes a `SynchronizationContext` of which nothing more is known: its `Post` may use a thread of the pool.
- Entries go on in the order in which they arrive. A task that ends resumes the one that awaits it on the same thread and needs no entry from outside.
- **An `await` of a task that has ended** goes on at once where the platform does so, as on .NET. On JavaScript it goes on in the order of that platform. Whether other tasks run in between depends on the target, and a program must not rely on it.
- If something that a task waits for ends on another thread, that thread puts one entry into the queue and then wakes the loop if it sleeps. Whoever adds the entry is the one who wakes. The test for an empty queue and the start of the sleep are one step for the queue, so no entry is missed.
- **What the entry carries** can be given to another thread: the native result or error in a form for which the library says so. If there is no such form, the operation is completed on the owner thread itself. A value of the language that is not `Sendable`, such as `Stats`, is made from the entry on the owner thread, and is used and released only there. The backend knows which of the two it is from the type and its link, and leaves the operation out if neither is possible.

**Closing, and what arrives late.** Closing runs on the owner thread. An operation outside that has not ended yet has a record with two owners, the task and the library. Its state changes once, from waiting to either *arrived* or *closed*, and this change decides the race:

| First | Then |
| --- | --- |
| the result arrives | The task owns it. If the task is closed before it goes on, closing releases the result on the owner thread. |
| the task is closed | The task goes on with its closing and does not wait. A result that arrives later finds the record closed. The body of the program never sees it. It is released on the owner thread by the loop, or by the library on its own thread if the type can change its thread. |

**The end of a loop.** After the last task of the thread has ended or was closed, the loop takes no new entries for the program. What is in the queue then has a closed record and is released. A late result for which no loop is left is released by the library on its own thread, if the type can change its thread. An operation whose result can only be released on the owner thread keeps the loop until it has arrived. For the first thread the rules of [part 15](15-iteration-and-async.md#a-main-that-waits) hold as well.

**Without a loop.**

- `main(): Task<void>`: the start file has the loop of the first thread and runs it until the task has ended.
- `main(): void`: every task that it starts is awaited by another one or closed before `main` ends. The loop runs only if a library has registered something, as on Node.
- A function of the program that a library calls on a thread without a loop: such calls are LINK10. When they are supported, the library has to give the thread a loop, or its contract has to say that the function must not start a task.
- An exported async function that code of the platform calls needs a loop of a supported kind on the calling thread. If there is none, the call ends with an error that says so, before anything of the body runs. It never goes on on a thread of a pool. An explicit blocking entry for a host, or a thread with a long life whose inputs and results are `Sendable`, can be added later.

**Cost.** On JavaScript there is none, because there is one thread. For a native target it is not measured yet, and a prototype has to do that before its async part is built. To be measured are: an `await` of something that has ended already, which still has the test and the frame; one that ends outside, with its entry, a wake-up and a change of thread; and the allocations for each. An entry can be a field of the record of the operation, so an allocation for each one is not a consequence of the rule. In return the frame needs no atomic counters for what only one thread sees, and a later Rust target needs no `Send` on its futures.

A program with one loop uses one core for its own code. A server uses several cores by several threads, each with a loop and with its own connections, and gives work over explicitly. If connections are uneven, one core can be idle while another one is busy.

**Not chosen.** (1) Tasks that can move, with everything across an `await` `Sendable`: most handles of native libraries, `Unknown` and values of an interface could not be used around an `await`. (2) A decision for each task by the types in its frame: a small change of a type in a library would change the order of effects in a program. (3) A function of a library, such as `spawn<T extends Sendable>(input: owned<T>, call: …)`, that starts work on another thread fits on top of the rule at any time.

## 7. Shared ownership and locks

| Written | Core | Can fail |
| --- | --- | --- |
| `new Shared<T>(v)`, `new Mutex<T>(v)`, `new Atomic<T>(v)` | `Call` of the built-in, the value is owned | no |
| `s.value`, `g.value` | a place with a `PayloadStep` | |
| `s.weak()`, `w.upgrade()` | `Call`, the receiver is read. The result of `upgrade` is `Shared<T> \| null`. | no |
| `m.lock()` | `Call`, the receiver is read and the loan stays in the guard | yes, if this thread holds it already |
| `a.load()`, `a.store(v)` | `Call`, the receiver is read | no |

- A payload must not depend on anything: `keeps` is true for the input of all three constructors, so `verify/retention` gives ORIGIN02. A store through `g.value` goes to a persistent place, by the same rule as a store into a `@reference` object.
- A payload that has to be finished is FINISH02 at the `new` ([open ownership](05-generics.md#open-ownership)).
- `s.value` is read only (FIELD06 for a store) and nothing can be moved out of it or out of `g.value` (MOVE01).
- Another member is FIELD04. A member that is not called is BODY05. A wrong number of arguments is CALL02.
- RESOURCE01 for `Atomic` is in signatures. The constructor asks the same function.

The payload has the region of field 0 under the region of the `Shared` or the guard, so a test of `g.value` narrows it, and `g.value.n` lies below it. A store to a field below the payload leaves its fact, as in any object. A store to `g.value` itself leaves none.

An arrow that does not move borrows the `Shared` and not a part of its payload: the captured path ends before the payload. An arrow that moves takes the `Shared` if it is owned. A parameter that was passed by read is ARROW02 at the whole path.

**Guards.** `using g = m.lock();` is the only place where a lock can be taken. LOCK01 is at another initializer, with the declaration, and at any other call of `lock`. The walk over an expression keeps two nodes for this: the call that may take the lock, which only the initializer of `using` sets, and the receiver of the member that is being read. The name of a guard is only allowed before `.value` and not in an arrow, else LOCK01 at the name, with the name in the declaration.

The source of a loop is held in the same way until the loop is left ([part 15](15-iteration-and-async.md#how-the-frontend-does-it)): a change of it is LOAN02 at the change, and a suspension is SUSPEND03.

A guard is a slot that is released at the end of its block. Its payload is storage of this slot. So a loan of `g.value` cannot leave the block: that is ORIGIN02 with the declaration, from the rules of part 3.

While a guard lives, a change or a move of the mutex is LOAN02 at the change, with the declaration of the guard. It is not reported at the end of the block, because the release is certain. LOCK02 is at the declaration of the second guard, with that of the first: the loan of the new guard has one entry, and a guard that is held has the same region as its only entry. If the region is not sure, the lock fails at run time.

## 8. External operations

A contract gives, for the operation: may fail, independent, reentrant, a condition in words. For each input: what is changed after success and after an error, whether it is kept, whether a function is called during the call or kept, and a condition on the value.

| Fact | Used by |
| --- | --- |
| may fail | `outcomeOf`, `scan` |
| change `None`, `Contents`, `Replace`, for each of the two ends | typing: facts of the place after the call and at the handler. verify: `replaces`, for either end |
| kept | `verify/retention` |
| independent | `verify/threads` |
| condition | `ExternalUse.permitted` |
| reentrant, called during the call | the row in `Program`. A function that is passed can be called in any case, so no check depends on it. |

After `Contents`, what is known about the place itself stays and what is known about anything below it ends. After `Replace` both end. After `None` nothing changes, although the parameter is `mut`. Both columns start from the facts after the arguments and their moves. A change of a value that a test has narrowed leaves the tag around it.

**Acknowledgement.** An operation with a condition, on itself or on an input, has to be the direct body of `unsafe(() => …)`:

| Finding | Where | Related |
| --- | --- | --- |
| UNSAFE01 | a call or a construction without it, or the name used as a value | the name in the declaration |
| UNSAFE02 | `unsafe` around something that is not a call or a construction written in place; or the inner call or construction, if its operation has no condition. So `new` of a class of the program or of the language is refused. | the name in the declaration, if there is one |
| UNSAFE03 | an input that is known to break a condition | the parameter |

An `Invocation` therefore has two nodes: the one that gets the result and the call, which owns the arguments and has the findings. They differ only here.

`acknowledged` unpacks the arrow: no parameters, no written result, an expression that is a call or a `new`. It is typed at this place, by the usual selection, with a mark that belongs to its request and not to its arguments. So `unsafe(() => abs(abs(x)))` is UNSAFE01 at the inner call, and only the constructor that was selected gets the permission in `unsafe(() => new Port(open()))`. A function of the program with the name `unsafe` is an ordinary function.

UNSAFE03 uses the values that typing knows. If the value is only known in an instance, `instances/checks` finds it like a shift that is too large. For this the call and its arguments keep their own origins. Only the result has that of the whole `unsafe(…)`.

**Facts at the two ends.** The change of a `mut` input is applied when the call is finished. From the facts after the arguments, the column for an error is applied and goes to `routeError` if the operation may fail. Then the facts are put back and the column for success is applied. A call of an external operation that cannot fail is no edge of failure.

**An operation that ends later.** Its result is a `Task<T>`, an `AsyncSequence<T>`, or contains one. No fact says so, because no rule of the check depends on it. Two duties hold for every such operation of a library and of a native file, on every target:

- It gives a result or an error once: once for each task, and once for each step of a sequence that is waited for. Beside that a sequence has one close, also when a loop leaves it early. An error at the call itself is an error of the call, and one that comes later is an error of the task.
- It keeps no loan of an input after the call. What it needs later is an `owned` input or a copy. Nobody can check this in a native file, so it is a duty of its author. If a type of the platform shows such a loan, the reader leaves the operation out.

What the backend guarantees in return, also for a close and for a result that arrives late, stands in [section 6](#a-task-stays-on-its-thread). Closing never waits for the operation and does not have to stop it. A program that has to know that it has ended waits for the task.

**In the program.** A template is read with its own demand, so its external operations have ids of their own. When an instance is formed, each one is looked up in the demand of the closed program. `ProgramRows.externals` has one row for each application of an operation that is used, in the order of first use: module, name, signature, contract. An external operation as a value is a `CallableConstant` with this id. Evaluation stops at a call of it, of `lock`, and of a function that is not ordinary (CONST03, exists).

## 9. Retention

- A generator keeps all of its inputs from `Start` on. An input whose type has a loan field is ORIGIN02 at the parameter, with the `*`. For a function or an interface value the caller gets the finding, as for any input that is kept.
- An async function keeps an owned input if a loan that came inside of it is still needed after a suspension. The loan can be in the input itself, or in a local, a temporary, a list, a sequence or another value into which it was moved. `verify/loans` notes for each suspension which slots hold such a loan, and `verify/retention` compares that with the slots that live across it. For a function, an interface value or a value whose type is a type argument, only the caller knows what is inside, so the caller gets ORIGIN02. A loan that the declaration of the input shows is ORIGIN02 at the input, with the suspension. An input that ends before the first suspension is not kept.
- A call of which only the type is known keeps every owned input that can hold a loan, unless its result names this loan.

      async function serve(handler: owned<(request: owned<Request>) => Task<void>>): Task<void> { … }
      serve(async (request: owned<Request>): Task<void> => { … });       // accepted
      serve(async (request: owned<Request>): Task<void> => { log(n); }); // ORIGIN02 at the arrow, which borrows the local n

- A value that is yielded, and the result of an async function, must not depend on anything. `yield new View(p.n)` with a local `p` is ORIGIN02. 0.2.0 accepts it, although the value can outlive the sequence.

## 10. Rules

| Code | Rule | Where |
| --- | --- | --- |
| SUSPEND01 | the result type and the inputs of an `async` function or a generator | signatures/type-syntax |
| SUSPEND02 | `await` and `yield` only in the function they belong to | typing/suspension |
| SUSPEND03 | no loan and no guard across a suspension | verify/suspension, reported by verify/blame |
| CLOSE01 | no suspension while a sequence or a task is closed | verify/suspension |
| LOCK01 | a lock is taken in a `using` | typing/guards |
| LOCK02 | no second lock of the same mutex | verify/loans |
| SEND01 | what goes to another thread can go there | signatures/threads, verify/threads |
| RESOURCE01 | the types that `Atomic`, `Shared` and `Mutex` accept | signatures/named-types, typing/resources |
| EXTERNAL01, EXTERNAL02 | a contract fits the declaration | signatures/external |
| UNSAFE01 to UNSAFE03 | an acknowledgement stands at the call that needs it, and no condition is known to be false | typing/externals, instances/checks |
| FINISH02 | a value that has to be finished survives no closing | verify/ownership |
| CONST03 | tasks, locks and external operations do not run in an evaluation | evaluate |

Differences from 0.2.0:
- The two programs above with `break` in a finalizer and with a yielded view are refused.
- A value that has to be finished must not be lost if a release fails (section 4).
- A local whose two function values are both known, and which is stored only once after its declaration, is still not known. 0.2.0 does the same. A `let` that is stored once is known, which 0.2.0 refuses.
- What lives across a suspension need not be `Sendable`, and a task and a sequence never are (section 6).
- An operation that ties a body to its thread is the one with the fewest calls between, not the last one found.
- LOCK02 also holds for a lock through a local loan of the same mutex.
- After an error, a local whose initializer failed is not LOCAL01 as well.

## 11. Tests

- `test/cases/corpus/concurrency`: one case for each row and example of sections 3 to 9. The probes of 0.2.0 for this design are among them.
- `test/verify`: hand-written bodies for `closed` and `released` on each kind of exit, with nested finalizers that end normally, fail, return and jump; for chains over branches and loops; and for `verify/threads` with bodies in both orders and in a cycle.
- `test/evaluate`: every kind of body with a suspension stops the evaluation with its trail.
- Random bodies with suspensions, compared with 0.2.0. A second implementation by enumeration of paths gives `live`, CLOSE01 and the releases of `closed`.
- The interpreter does not run tasks. The backend runs the emitted programs: completion, error, closing before the first advance, closing at each suspension, an error while closing, and a lock that is taken twice.
- Loops that wait: each kind of source and each owner; a source that is moved or gets another value in the loop, directly and through an arrow; an owned list on which another view exists; a loop in a loop, with the cursor of the outer one as the index; closing at the `await` and an error there, with a release that reads the item. The release runs once, after what the round made, and before that of the source.
- 1,000 suspensions with 1,000 locals, of which few are used later, with the work that is charged.

Methods and arrows with `async`, generators and `for … of` follow the same rules for suspensions, threads and lifetimes. [Part 15](15-iteration-and-async.md) has what is special about them.
