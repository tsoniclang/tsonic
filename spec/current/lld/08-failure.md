# 8. Failure and finish

[Design index](README.md) · [Core and Program](00-core-and-program.md) · [Functions](02-functions.md) · [Ownership](03-ownership.md) · [Evaluation](07-evaluation.md)

This part adds `throw`, `try`, `catch` and `finally`, and completes the checks of `@drop` and `@finish` on paths with an error. `using` needs a lock, a task or a sequence and is in part 9. So are the edges `closed` and `released`.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| types/faults | Whether a numeric operation can fail, given what is known about its operands | Computing the result |
| typing/failure (not written yet) | `throw`, the parts of a `try`, `new Error(text)` | Where control goes |
| typing/exits (not written yet) | The open loops and protected regions of a body, where a failure, a jump or a return arrives, and what waits for a finalizer | The meaning of a fact |
| lowering/failure (not written yet) | `Protect`, its scopes and slots, and `ThrowExit` | Releases |
| flow/deltas | What is different now from the facts at an earlier point, and whether two such differences are the same | Joining |
| verify/frames | The open scopes, choices, loops and protected regions of a walk | Going along control |
| verify/waiting | What waits for one finalizer: the edges, grouped by equal state | Decisions of a rule |
| verify/recording | Whether a walk writes down findings, facts or both | What they are |

`typing/loops` keeps the phases of a loop. Its class `Reach` is replaced by `typing/exits`.

## 2. Which operations can fail

| Operation | Can fail |
| --- | --- |
| `Leave` with `ThrowExit` | always |
| `Call` of an instance | if its body can let an error out |
| `Call` of a function value, an interface or an open target | always |
| `Call` of a built-in operation | `lock` |
| `Bound`, `Await` | always. An index that is known to be inside has no `Bound`. |
| `Arithmetic`, `Unary`, `Convert` | what `types/faults` says |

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

## 3. Typing

`Throw { value }`, and `Protect { body, handler or null, finalizer or null }` with `Handler { error, body }`. `error` is a `Local` that is owned and constant, or null for `catch { … }`.

- The operand of `throw` has the type `Error` and is owned. Another type is BODY02 at the operand, related to the statement. An `Error` in a place needs `move`, as in every other owned position (BODY04). A `throw` has no next statement.
- `new Error(text)` takes one string. It is a call of the built-in operation `create Error` and cannot fail.

**Exits.** `typing/exits` has a stack of open destinations: the step and the end of each loop, each handler, each finalizer. A destination collects the state of every path that arrives. A state is whether control gets there, and the facts of part 4. The checker calls

| Function | When |
| --- | --- |
| `fail()` | after what the operation does to its inputs, also to those that it can change, and before its result is stored. For each expression that can fail by section 2, with every call taken as one that can. |
| `jump(exit)` | at `break` and `continue` |
| `leave()` | at `return` and after the operand of `throw`. A `throw` goes to a handler, a `return` does not. |
| `open(…)`, `close()` | around a loop, a protected body, a handler and a finalizer |

A path that crosses a finalizer waits there, together with its destination. When the finalizer has ended, each waiting path goes on from its own state, changed by what the finalizer did. If the end of the finalizer is not reached, nothing goes on.

    while (true) { try { break; } finally { return 1; } }    // no BODY01: the break never arrives
    try { return 1; } catch (e) { }                          // no BODY01: nothing in the body can fail

The finalizer is checked once, with the join of all waiting states. So an expression in it has one type. For a place that the finalizer changes, by an assignment, a move or a call that can change it, a waiting path takes over the fact at its end. That includes a place about which the join had no fact. For a place that it only tests, both facts hold. The other places keep the fact of the path.

    if (v !== null) { try { step(); v = null; } catch (e) { see(v); } }    // v is a number: only step() can fail
    if (v !== null) { try { v = null; step(); } catch (e) { see(v); } }    // v is null

A handler that no path reaches is checked with the facts at the start of the `try`, so that its mistakes are found. Paths from it do not count.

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
- An `Error` has a text and nothing else. So it owes nothing, and neither slot is ever released.
- `pending` belongs to a scope that contains nothing but the `Protect`. So whatever leaves the finalizer also leaves this scope. Without a finalizer there is no `w`.
- `throw` prepares its operand in the scope of the expression, like the argument of a call.
- `return` stores its value in the result slot and leaves. The value waits there while finalizers run.

## 5. Effects

`verify/scan` walks each body once and asks what can get out of it. For that walk every call of an instance can fail. When an edge leaves the root scope, the operation of the edge decides:

- A call of an instance is recorded as a dependency: the body can fail if that instance can.
- Any other operation makes the body one that can fail.

A failure that a handler catches does not get out, so it is not recorded. A handler counts as reached if a call in the body could fail. `solve` stays as it is.

**`@drop`.** A hook that can let an error out is DROP03 at its block, related to the method. This is asked after `solve`, for each hook that is used.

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

One walk with a join of all edges would report both. One walk for each edge would take too long. The state at a finalizer depends on few edges, because the slots inside the body are gone. So edges with the same state are one **group**, whatever kind of exit they are, and the finalizer is walked once for each group. Afterwards each edge of the group goes on outwards from the state at the end, with exits of its own.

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

`Rule` gets four methods:

| Method | Meaning |
| --- | --- |
| `record(findings, facts)` | what to record from now on |
| `arrive(facts, protect, edge, slot)` | The edge arrives at the handler or waits for the finalizer. `slot` is that of the error, or the result slot for a return, or null. |
| `resume(facts, protect, edge, slot)` | The finalizer has ended and the edge goes on. An error is no longer in `slot`. |
| `abandon(facts, scope, edge)` | Control leaves the finalizer by another edge. Called before the exit of `scope`, which is `w`. |

**Ownership.** An error that arrives fills the slot. The result slot belongs to the root scope, so a waiting result is added to the exit of `w` by `abandon` and is empty afterwards. A value that must be finished gives FINISH02 there. If several returns wait with the same state, the finding names the first of them. A `return` in the finalizer stores a new value and so releases the previous one, by the rule for `Write`.

    try { return new Tx(1); } finally { return new Tx(2); }    // FINISH02 at the second return, related to the first

**A flag of an abandoned result** can be read again: `break` in a finalizer, and a later `return`. So this holds for all targets: *a release of an exit that depends on a flag clears the flag*. It can be left out if the exit belongs to the scope of the flag, because nobody reads the flag afterwards. The releases before a write do not do this: the changes on the edges of the write still ask for the flag. A release that `abandon` adds always names the flag.

**Loans.** A waiting result is used at the end: when the return leaves the root scope, and also when it is abandoned. If the finalizer broke one of its loans, that is LOAN02 at the operation that broke it, related to the `return`.

    try { return n; } finally { n = 2; }    // LOAN02 at n = 2

The return ends the scopes around it before the finalizer runs. That does not break the result: it can come from a local loan, but it depends only on what the caller has lent.

    try { const m: mut<P> = p; return m.n; } finally { note(); }    // accepted

**Continuations.** Each `arrive` at a finalizer is a row `Continuation { edge, slot }` of the `Protect`.

## 7. Rules

| Code | Rule | Where |
| --- | --- | --- |
| BODY01 | the end of a body with a result can be reached | typing/exits |
| BODY02 | only an `Error` can be thrown | typing/failure |
| BODY04 | an `Error` in a place needs `move` | typing/transfers |
| SYN03 | a `try` has a `catch` or a `finally` | syntax |
| MOVE02 | an object with a hole at an edge | verify, with the edges of this part |
| FINISH02 | every path finishes the value: failure, abandoned results, prepared arguments, unfinished construction | verify |
| FINISH03, DROP03 | the receiver is not replaced | verify/replacement |
| DROP03 | a hook lets no error out | program/compile, after `solve` |
| LOAN02 | a waiting result is still valid at the end | verify/loans |

## 8. Changes of other parts

- [Core](00-core-and-program.md): `fails` on the three operations of section 2, the shape of section 4, and the sentence about flags.
- `verify/outcome` takes no policy of an operator into account any more.
- The interpreter and the JavaScript backend clear a flag as in section 6.
- The handbook says that `catch` needs a name. It does not.

## 9. Tests

- `types/faults`: each operator, policy and width with every known and unknown operand near its limits, compared with the interpreter. If it says that an operation cannot fail, no operand makes it fail.
- A finalizer in a finalizer where the inner one is left by a return that replaces the result, and one where the evaluation of the new result fails. Unequal groups in both, while the outer walk records no facts.
- Random bodies with nested `Protect`, loops, returns, jumps and throws in every phase. The interpreter runs them with the facts of verify and checks that each owner is released exactly once. A second implementation of the rules, by enumeration of paths, gives the same findings.
- Exact exits, flags and continuations of small bodies: a result that is replaced, one that is abandoned by `break` and by an error and then returned again, an error that waits, a finalizer in a finalizer with two groups each, a loop in a finalizer, a handler that throws, a handler that nothing reaches.
- The 71 programs of the comparison with 0.2.0 on codes, positions and related positions, and the emitted JavaScript of those that are accepted, with an error at each operation that can fail.
- A finalizer after 1,000 operations that can fail, and finalizers in finalizers up to the depth limit, with the work that they are charged.
