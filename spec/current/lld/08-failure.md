# 8. Failure and finish

[Design index](README.md) · [Core and Program](00-core-and-program.md) · [Functions](02-functions.md) · [Ownership](03-ownership.md) · [Evaluation](07-evaluation.md)

This part adds `throw`, `try`, `catch` and `finally`, and completes the checks of `@drop` and `@finish` on paths with an error. `using` needs a lock and is in part 9. So are the edges `closed` and `released`.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| types/builtins/faults | Whether a numeric operation can fail, given what is known about its operands | Computing the result |
| flow/routes | The open scopes, loops and protected regions, where each way out arrives, which way out is also a way to a handler, and what waits for a finalizer | Meaning of a fact |
| signatures/relations/releases | Whether the release of a value of a type can fail | Which values are released |
| typing/branches/releases | What a statement releases at its end, and what it leaves in its scope | Where control goes |
| typing/branches/errors | The type `Error`, `new Error(text)`, and which typed expressions can fail | Where control goes |
| typing/statements/failure | `throw` and the error of a handler | Where control goes |
| lowering/frame/errors | The call that creates an `Error` | `throw` |
| lowering/statements/failure | `ThrowExit` and the error of a handler | Releases |
| flow/deltas | What is different now from the facts at an earlier point, and whether two such differences are the same | Joining |
| verify/effects/frames | The open scopes, choices, loops and protected regions of a walk | Going along control |
| verify/effects/waiting | What waits for one finalizer: the edges, grouped by equal state | Decisions of a rule |
| verify/state/recording | Whether a walk writes down findings, facts or both | What they are |

`typing/bodies/check` checks the phases of a loop and of a `try`, and `lowering/statements/lower` builds them, because both contain statements. `flow/routes` has one stack for scopes, loops and protected regions. Two walks use it, each with its own facts: `typing/branches/exits` for the types of places, and `typing/places/installation` for the fields that a constructor has stored. An open loop has one frame for each round.

## 2. Which operations can fail

| Operation | Can fail |
| --- | --- |
| `Leave` with `ThrowExit` | always |
| `Call` of an instance | if its body can let an error out |
| `Call` of a function value whose body is known (part 6) | if this body can let an error out |
| `Call` of another function value, an interface or an open target | always |
| `Call` of a built-in operation | if its constant in `types/builtins/operations` says so, which is the only place that decides it. It can depend on the number of inputs: `find` of a text fails only with a start, and a `slice` of a whole array never. |
| `Call` of an operation of a library | if its contract does not say that it cannot ([part 14](14-descriptions.md)) |
| `Find` of a map, `Split` | if the field `fails` is true: `m[key]` of a map, and `split` with a place that is not known to be inside |
| the step of a sequence (`Advance`) | always ([part 15](15-iteration-and-async.md)) |
| `Compare` of two positions | always, because their texts can be different |
| `Await` | always |
| `Bound` | if the field `fails` is true. Typing skips this operation for a known valid index. An open length keeps the failure edge. After substitution both operands can be known. A valid index clears the flag in the closed body, an invalid one gives INDEX01. |
| `Arithmetic`, `Unary`, `Convert` | what `types/builtins/faults` says |
| `OpenCompute` | if the operation can fail for one member of the bound ([part 5](05-generics.md)) |
| a release: of a value whose scope ends, of a temporary at the end of its statement, of a value that is replaced, of the elements that a list, a map or a set loses | if the release of its type can fail, see below |

`Arithmetic`, `Unary` and `Convert` in core get a field `fails`. Typing decides it, because only typing knows the constant locals, and lowering copies it. Verify reads it. A target can leave out the test of a divisor if `fails` is false. The interpreter treats a fault of such an operation as a fault of the compiler.

| Operation | Cannot fail if |
| --- | --- |
| any with a known result | the calculation has a result |
| `/` and `%` on integers | the divisor is known and not 0. A checked signed `/` also needs a divisor other than -1. |
| `<<` and `>>` | the count is known and less than the width. A checked `<<` also needs the count 0. |
| other arithmetic | it is not `checked` |
| float to integer | the operand is known and in range |
| integer to integer | it is not `checked`, or the target has every value of the source |

    const two = 2; const tx = new Tx(); share = n / two; move(tx).commit();    // accepted
    const tx = new Tx(); share = n / m; move(tx).commit();                     // FINISH02 at n / m

**The release of a type.** `signatures/relations/releases` has the one answer. Typing, the ways out, the ends of a body and verify all read it. An answer stays, and a type that contains one with an answer takes it over instead of opening that type again. This holds for a type argument and for a field whose type names no type parameter. So a chain `Box<Box<…>>` that grows by one costs the same at each step. An answer is kept only when its search has ended, so a type that contains itself never reads an incomplete one. Each part that is looked at for a program is a unit of work.

| Type | Answer |
| --- | --- |
| a task, a sequence, a function type, an interface | can fail. For the last two nobody knows what they own. |
| a type parameter `T` | can fail, unless `T extends ImplicitlyCopyable`: a type with this bound has no release. Verify asks again for each instance, and only that answer counts for the instance. In the template it makes no finding out of it, and [an instance](05-generics.md#what-an-instance-takes-from-its-template) counts it as possible. |
| `F<T>` with an open `F` | can fail, also if `T extends ImplicitlyCopyable`. The bound says nothing about what `F` puts around `T`. Verify asks again for each instance. |
| a class with `@drop` | as far as its method can. Typing takes the method like every call: it can fail. Verify knows its body. |
| a class, a union, a list, a map, a set, an array that is not empty, `Shared`, `Mutex`, `Atomic` | what its owned parts answer. A type argument counts only if the class owns something of this type. |
| everything else, also a loan, `Weak`, a guard and `Error` | cannot fail |
| `Slice<T>` | cannot fail. A slice owns nothing, whatever its elements are. Writing `s[i] = value` through it releases the old element, and then the type of the element answers. |

**The function in a slot.** `verify/obligations/fallible` asks `verify/effects/suppliers` what filled the whole slot. It follows a single write, move, copy or loan to a named function, a function made by `code` or an arrow. A named function and a function made by `code` have no captures. For an arrow the same question applies to its owned captures. Only when the whole release cannot fail does verify publish the supplier in [the facts](00-core-and-program.md#which-releases-can-fail). This is the same decision that selects the failed-release edge. A slot filled on two branches, a replacement, a loan for change, an input, a capture at entry to a body, a field and an element have no such proof.

Check the slot and its type before walking captures. An unowned slot or an infallible type ends the question. Only a supplied closure with captures needs a work list. Mark the root as seen before following its owned captures. Keep the proof of the supplier only after every such capture has passed.

So `clear` of an `int32[]` cannot fail and does not make a handler reachable, and `clear` of a `Task<void>[]` can.

## 3. Typing

`Throw { value }`, and `Protect { body, handler or null, finalizer or null }` with `Handler { error, body }`. `error` is a `Local` that is owned and can be assigned, or null for `catch { … }`.

- The operand of `throw` has the type `Error` and is owned. Another type is BODY02 at the operand, related to the statement. An `Error` in a place needs `move`, as in every other owned position (BODY04). A `throw` has no next statement.
- `new Error(text)` takes one string. It is a call of the built-in operation `create Error` and cannot fail.
- `error.message` is a call of the built-in operation `error text` with the error as its receiver. Its result is a new owned `string`, so the error is only read, and no loan remains. It cannot fail. It is no place: an assignment to it is refused like one to the result of another call. Another name after the point is FIELD04.
- The text of a language fault belongs to its `Fault` in `types/domains/operators`. A backend takes it from there, or a test compares each of its texts with this file. `faultReentry` and `faultGroup` are for a lock and for a match, which no evaluation has.

**Exits.** `flow/routes` has a stack of open destinations: the step and the end of each loop, each handler, each finalizer. A destination collects the state of every path that arrives. A state is whether control gets there, and the facts of the walk. A `Route` is the kind of a path: `next`, `break`, `continue`, `return` or `error`.

| Function of `Routes` | When |
| --- | --- |
| `go(route)` | A path branches off here. For an error: after what the operation does to its inputs, also to those that it can change, and before its result is stored. For each expression that can fail by section 2, with every call taken as one that can. |
| `leave(route)` | the same, and control does not go on here: at `break`, `continue`, `return`, and after the operand of `throw` |
| `openLoop`, `step`, `closeLoop` | around a round of a loop |
| `openGuard`, `handler`, `finalizer`, `closeGuard` | around a protected region, and between its parts |
| `openScope`, `closeScope` | around a block, around the head of a `for`, and around a `for…of` with what it owns: its sequence, or the list that its source has made |
| `hold` | The innermost scope has got a value whose release can fail. |

**Releases are ways out too.** A scope that holds such a value releases it on every way out. So each way that crosses it is also a way to the handler or the finalizer around it, with the state at that way out: the end of the scope, `break`, `continue` and `return`. Only `flow/routes` says this. An error and the closing of a suspended body need nothing more: the first goes to that handler anyway, and the second passes handlers also if a release fails.

    try { for (const item of one()) { v = null; break; } } catch (e) { see(v); }    // v can be null: closing one() can fail
    try { items.clear(); return 1; } catch (e) { }                                  // BODY01 if a release of an element can fail

`typing/branches/releases` decides once for each statement, after it was checked, and `TypedRows` notes two things:

- *leaks*: something that the statement itself releases can fail. These are its temporaries, also a result that nobody takes, and the old value of an assignment. The error goes out with the state after the statement. For the test of an `if` or a loop it is the state after the test, and for `return` the state before it leaves.
- *holds*: the statement has declared a local whose release can fail. For an arrow it is asked what the arrow has taken.

A local counts until the end of its scope, also if it is moved before. A value that was moved there needed a call or an `await`, which can fail with nearly the same state, so this refuses little. The type of the place decides about an old value, also if it is known to be `null`: a caller can have lent the place, and verify does not know what it holds. The first store to a field in a constructor has no old value, and only `typing/places/installation` knows which store is the first.

`typing/branches/endings` and `typing/places/installation` read these notes and do not ask about types.

An operand that never returns ends the path too. What follows it in the expression cannot fail. The other arm of a choice is not affected.

    function f(b: boolean): int32 { stop() && b; }    // accepted
    function f(b: boolean): int32 { b && stop(); }    // BODY01

A path that crosses a finalizer waits there, one state for each route. When the finalizer has ended, each waiting state goes on to its destination, changed by what the finalizer did. If the end of the finalizer is not reached, nothing goes on.

    while (true) { try { break; } finally { return 1; } }    // no BODY01: the break never arrives
    try { return 1; } catch (e) { }                          // no BODY01: nothing in the body can fail

The finalizer is checked once, with the join of all waiting states. So an expression in it has one type. For a place that the finalizer changes, by an assignment, a move or a call that can change it, a waiting path takes over the fact at its end. That includes a place about which the join had no fact. For a place that it only tests, both facts hold. If no value fits both, the fact of the finalizer holds. No path goes there when the program runs, but the finalizer is built only once, so its end is reached for every way that waited: `v = 3` before `finally { if (v !== null) return 1; }` still needs a return after it (BODY01). The other places keep the fact of the path. `typing/context/narrowing` notes each place whose fact a change removes while a finalizer is open. The tested places are the other facts that differ from the start of the finalizer.

    if (v !== null) { try { step(); v = null; } catch (e) { see(v); } }    // v is a number: only step() can fail
    if (v !== null) { try { v = null; step(); } catch (e) { see(v); } }    // v is null

A handler that no path reaches is checked with the facts at the start of the `try`, so that its mistakes are found. Paths from it do not count.

A round of a loop that is repeated can have sent paths to a handler or a finalizer outside the loop. They stay. The facts at the start of a later round are never narrower, so the last round sends all of them again.

**Constructors.** The first store to a readonly field or a loan field installs it, a second one is FIELD06 or LOAN01. So `typing/places/installation` has to know whether a handler can be reached after a store. `TypedRows` notes the root of each expression that can fail and is reached. The error leaves with the fields stored before the statement of that expression. A store in a finalizer counts for each waiting path.

    try { this.x = read(); } catch (e) { this.x = 0; }             // accepted: x is not stored yet
    try { this.x = read(); note(); } catch (e) { this.x = 0; }     // FIELD06

## 4. Lowering

    Scope(w) {                                   // owns `pending`
        Protect {
            body:      { Scope(b) { … } }
            handler:   { Scope(h) { … } }        // owns `error`
            finalizer: { Scope(f) { … } }
        }
    }

- The body, the handler and the finalizer are one `Scope` each.
- The slot of the error belongs to the scope of the handler. It is full when that scope opens.
- An `Error` has a text and nothing else. A string is not released. So the error owes nothing, and neither slot is ever released.
- `pending` belongs to a scope that contains nothing but the `Protect`. So whatever leaves the finalizer also leaves this scope. Without a finalizer there is no `w`.
- `throw` prepares its operand in the scope of the expression, like the argument of a call.
- `return` stores its value in a result slot and leaves. The value waits there while finalizers run.

### Result slots

More than one return can wait at the same time:

    try { return a(); }
    finally { while (true) { try { return b(); } finally { break; } } }    // gives a()

So a body has one result slot for the `return`s that no finalizer contains, and one for each finalizer that contains a `return`. A `return` uses the slot of the innermost finalizer around it. `ReturnExit` names the slot, and all of them belong to the root scope. Lowering makes a slot at the first `return` that needs it.

Returns whose values reach the result have the type of the result. A `return` that a finalizer replaces does not count for an inferred result ([part 20](20-records-and-patterns.md#8-inferred-results)), so its value keeps a type of its own. Such returns share a slot only if the type and the access of their values are the same too:

    function f(b: boolean) { try { if (b) return "a"; return 2; } finally { return; } }    // void, with a slot for a string and one for an int32

The value waits in its slot and is released when the finalizer replaces it, although no caller sees it.

Two returns with one slot are never alive together. A `return` leaves the finalizer that contains it. The finalizer can only run again through a finalizer around it, whose slot is another one. The depth is not enough as a name: both returns below are inside of one finalizer, and both wait.

    try { try { } finally { return a(); } } finally { while (true) { try { return b(); } finally { break; } } }

- In a constructor every return names the slot of the object under construction, also inside of a finalizer. A plain `return;` ends construction along that path. `typing/bodies/check` reports FIELD07 at the expression of a return with a value, including `this`. A constructor returns the object it builds. Use a function to choose another object. An arrow inside a constructor has its own result.
- A `return` without a value names null. If the result of the body is `void` only because a finalizer replaces the others, those with a value still name their slots.
- **For a target.** A value that waits in a result slot can be replaced, and the slot can have another type than the result of the body. So a target keeps it in storage of the type of the slot. It writes to the place that the caller has given for a result, or returns natively, on the edge that really leaves the body, after every finalizer and cleanup on the way. It may write to that place earlier where neither the program nor the caller can see it: no path replaces the value afterwards, nothing on the way out reads the place, and the caller does not look at it after a failure. Result slots can have one number in the graph of loans. That says nothing about shared storage.
- If the path ends in the value of a return, as in `return stop(x)` and `return 1 + stop(x)`, there is no `Leave`, and the return needs no slot.

## 5. Effects

Which errors leave a body has one answer. It counts every edge out of the root scope, whatever has made it: an operation, a call, or a release. A handler or a finalizer that only a failed release leads to is part of the body like any other one: what it throws leaves the body, and what it moves, lends, keeps, finishes or calls counts.

    async function tick(): Task<void> {}
    async function bad(): Task<void> { try { await tick(); } finally { throw new Error("close"); } }
    function f(): void {
        try { const pending = bad(); }
        catch { throw new Error("again"); }
    }

On a target with immediate closing, leaving the block releases `pending`.
A failure of that release can enter the handler. Writing `bad();` alone
would [transfer the task to the background](09-concurrency.md#background-tasks).
The handler cannot catch that task's later failure. JavaScript refuses
the ordinary abandonment of a known pending task.

**How it is found.** The answer for one body depends on those for the bodies that it calls and for the cleanup methods that its releases run. So it is a fixed point:

1. `link` notes once for each body what it names: the bodies of its calls, and the cleanup methods of every type that it can release. These are the types of its owned slots, of the places that a `Write` changes, and of the elements that a call removes, also behind a loan: `x.clear()` and `x = null` release something that no slot of the body owns. A link says nothing about the way that leads there.
2. `solve` walks every body with what is known so far. At first nothing fails except by itself. `scan` walks one body along all its edges and gives an `Escaped`: `written`, if an error of an operation gets out, here or in something that is called, and `fails`, if that or the error of a release does.
3. If the answer for a body grows, all that name it are walked again. An answer only grows, from nothing to a release and then to an operation, so each body changes at most twice.

`scan` is the walk for ownership without findings, because only that one knows what a release still finds. If nothing that the body can release fails, there is no such edge, and a walk without facts gives the same answer for less work. The choice is made from the same `Course` in each round.

At an edge out of the root scope the operation decides. The error of a release counts as `fails`. A `throw`, and an operation that fails and is no call of a known body, count as `written`. The call of a known body has the answer of that body. An edge that closes the body does not count, because nobody inside of the program gets its error.

**What is not known yet.** The walks before the end of `solve` ask with `askEffects`. Two things follow:

- A handler counts as reached if a call of a function is in the body, whether or not this function can fail. A task or a sequence does not count, since its errors stay inside until an `await`, a step or the closing. The error itself gets out only if the function can fail.
- A refused operation concludes nothing. It has its finding when the body is verified.

The bodies of tasks and of sequences are not walked here, because their errors do not go to the caller. Verification walks every body in the end, with all answers, and finds the moves, loans, threads and demands on the same edges.

**`@drop`.** A hook that can let out an error of an operation of the source, by itself or in something that it calls, is DROP03 at its block, related to the method. This is `written` ([part 9](09-concurrency.md#4-closing-and-failing-releases)), and not `fails`: an error that comes only from a release, such as closing a task, may leave the hook. It is asked after `solve`, for each hook of the program in `program/search/bodies`, and for those of generic classes in their definition in `program/templates/templates`, whether or not somebody makes such an object. Both use `contained` of `program/templates/groups`. [Part 5](05-generics.md#what-a-definition-lets-out) says what the definition can know.

**Tests.** In `tsonic-mojo/test/cases`, `failure/releases/tasks` and `failure/releases/hooks` have values whose release fails two levels below them, by a task or by a cleanup method that closes one: in a class, an optional value, a union, a record, a list, an array and a map, released by `clear`, `remove`, `set`, an assignment to an element, a field and a whole value, and the end of a scope, in a called function and one further. The caller has an owner in its `try`, which is released. The next two groups occur in both `test/cases/corpus` of the compiler and `test/cases` of the Mojo target. `failure/releases/failed-releases` has an owner that must be finished in its place, which is refused, a cleanup method that fails before other releases, and handlers that read the new value after the release of the old one has failed. `failure/handlers/released-handlers` and the programs of `test/escapes/led.mjs` ([part 12](details/12-case-format.md#programs-that-are-made)) have every kind of operation in a handler or a finalizer that only a release leads to.

## 6. The walk through a protected region

`Forward` gets a frame for `Protect`. It has the phase (body, handler or finalizer), the state that arrives at the handler, and the edges that wait.

**An edge goes outwards** from its operation through the open frames. At a scope the rule records the exit, and the slots of the scope become empty if control can go on somewhere in this body. At a loop a jump arrives if the loop is its destination. At a protected region:

| Phase | An error | A return or a jump |
| --- | --- | --- |
| body, with a handler | arrives at the handler | waits, if there is a finalizer |
| body without a handler, or handler | waits, if there is a finalizer | the same |
| finalizer | goes on outwards, and what waited is abandoned | the same |

**Groups.** The finalizer can end in a different state for each edge that waits. An object can be there for one and be gone for another:

    const tx = new Tx();
    try { first(); move(tx).commit(); second(); } finally { note(); }    // FINISH02 at first(), not at second()

One walk with a join of all edges would report both. One walk for each edge would take too long. The state at a finalizer depends on few edges, because the slots inside the body are gone. So edges with the same state are one **group**, whatever kind of exit they are, and the finalizer is walked once for each group. An edge has the state of the edge before it if no key that lives longer than the region has another value now. The log of `flow/facts` answers this, so a call that fails does not cost what the body has stored before it. Afterwards each edge of the group goes on outwards from the state at the end, with exits of its own.

**Facts of the finalizer.** The body of the finalizer exists once, so each operation in it has one list of releases for each edge, valid for all groups. If there is more than one group, one more walk starts with the join of all groups. The two kinds of walk differ in what the rule records:

| Walk | Findings | Exits, previous values, fills and drains | Edges that leave the finalizer |
| --- | --- | --- | --- |
| one for each group | yes | no | go on and arrive |
| the join | no | yes | go on and record exits, but arrive nowhere outside of the finalizer |
| the only group | yes | yes | go on and arrive |

Two walks can find the same mistake. It is reported once.

An edge from the walk of the join can wait at a finalizer further out. It is a member of a group there too, and it records its exits after that finalizer. The same edge of the other walks does not record them. So for each scope and edge there is exactly one exit, for the join of all states in which control can take it.

*Why the join is right for the facts and wrong for findings.* A list for a joined state names a flag for each owner that is there on some paths only, and the flag is right on each path. A finding for a joined state can combine two edges that never come together.

*Cost.* A finalizer inside `n` other finalizers is walked at most `(g + 1)^n` times for `g` groups. Each step is charged. A loop in a finalizer starts each walk of the finalizer without what earlier visits have learned, because the groups of two rounds need not correspond. Within one walk of the finalizer the claim of [part 3](03-ownership.md#4-loops) holds unchanged.

### What the rules are told

`Rule` gets five methods:

| Method | Meaning |
| --- | --- |
| `record(findings, facts)` | what to record from now on |
| `arrive(facts, protect, edge, slot)` | The edge arrives at the handler or waits for the finalizer. `slot` is that of the error, or the one that the return names, or null. |
| `resume(facts, protect, edge, slot)` | The finalizer has ended and the edge goes on. An error is no longer in `slot`. |
| `abandon(facts, scope, edge, slot)` | Control leaves the finalizer by another edge, and the return that waits with this slot does not go on. Called for each such slot, before the exit of `scope`, which is `w`. |
| `lose(facts, scope, edge, slot)` | The release of a return has failed, and the error stops at this region: it arrives at the handler or waits for the finalizer. The result in `slot` does not go with it. `scope` is that of the body or of the handler that the edge comes from. Called before `arrive`. |

**Ownership.** An error that arrives fills the slot. A result slot belongs to the root scope, so a waiting result is added to the exit of `w` by `abandon` and is empty afterwards. A value that must be finished gives FINISH02 there. If several returns wait with the same state, the finding names the first of them. A `return` in the finalizer has a slot of its own. It stores its value first, and the one that waited is released when control leaves.

Which slots `abandon` concerns is known from the edges: those that the returns name which wait for this finalizer. A result that waits for a finalizer further out is not among them.

    try { return new Tx(1); } finally { return new Tx(2); }    // FINISH02 at the second return, related to the first

**A lost result.** `lose` adds the exit `(return, released)` to the scope of the region ([part 0](00-core-and-program.md#a-result-that-nobody-gets)), after the lists of the scopes inside. The slot is empty afterwards, so the handler, the finalizer and the exits further out do not see the value. A value that must be finished gives FINISH02 at the return. A loan in the result ends here too: it is a use, like the end in `abandon`. A constructor keeps its object. If the return comes from a finalizer, `abandon` for the results that waited for it comes first, on the way of the edge, and `lose` where the edge stops.

**A flag of an abandoned result** can be read again: `break` in a finalizer, and a later `return`. So this holds for all targets: *a release of an exit that depends on a flag clears the flag*. It can be left out if the exit belongs to the scope of the flag, because nobody reads the flag afterwards. The releases before a write do not do this: the changes on the edges of the write still ask for the flag. A release that `abandon` or `lose` adds always names the flag.

**Loans.** A waiting result is used at the end: when the return leaves the root scope, and also when it is abandoned. If the finalizer broke one of its loans, that is LOAN02 at the operation that broke it, related to the `return`.

    try { return n; } finally { n = 2; }    // LOAN02 at n = 2

The return ends the scopes around it before the finalizer runs. That does not break the result: it can come from a local loan, but it depends only on what the caller has lent.

    try { const m: mut<P> = p; return m.n; } finally { note(); }    // accepted

**Continuations.** Each `arrive` at a finalizer is a row `Continuation { edge, slot }` of the `Protect`.

## 7. Rules

| Code | Rule | Where |
| --- | --- | --- |
| BODY01 | the end of a body with a result can be reached | flow/routes, typing/bodies/check |
| BODY02 | only an `Error` can be thrown | typing/statements/failure |
| BODY04 | an `Error` in a place needs `move` | typing/places/transfers |
| SYN03 | a `try` has a `catch` or a `finally` | syntax |
| MOVE02 | an object with a hole at an edge | verify, with the edges of this part |
| FINISH02 | every path finishes the value: failure, abandoned results, prepared arguments, unfinished construction | verify |
| FINISH03, DROP03 | the receiver is not replaced | verify/releases/handover |
| DROP03 | a hook lets out no error of an operation of the source ([part 9](09-concurrency.md#4-closing-and-failing-releases)) | program/search/bodies for a hook in use, program/templates/templates for the definition in a generic class, after `solve`. Only the program asks, and never a body for the evaluation ([part 7](07-evaluation.md#bodies-that-were-checked-before-a-value-was-known)) |
| LOAN02 | a waiting result is still valid at the end | verify/checks/loans |

## 8. Tests

- `types/builtins/faults`: each operator, policy and width with every known and unknown operand near its limits, compared with the interpreter. If it says that an operation cannot fail, no operand makes it fail.
- A finalizer in a finalizer where the inner one is left by a return that replaces the result, and one where the evaluation of the new result fails. Unequal groups in both, while the outer walk records no facts.
- Random bodies with nested `Protect`, loops, returns, jumps and throws in every phase. The interpreter runs them with the facts of verify and checks that each owner is released exactly once. A second implementation of the rules, by enumeration of paths, gives the same findings.
- Exact exits, flags and continuations of small bodies: a result that is replaced, one that is abandoned by `break` and by an error and then returned again, an error that waits, a finalizer in a finalizer with two groups each, a loop in a finalizer, a handler that throws, a handler that nothing reaches.
- The 71 programs of the comparison with 0.2.0 on codes, positions and related positions, and the emitted JavaScript of those that are accepted, with an error at each operation that can fail.
- A finalizer after 1,000 operations that can fail, and finalizers in finalizers up to the depth limit, with the work that they are charged.
