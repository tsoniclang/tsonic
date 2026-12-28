# Low-level design, part 6: closures and retention

This part covers arrows with their captured places, calls of function values, and what a function keeps of its inputs.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| typing/closures/arrows | The signature of an arrow from its written parts and its context, and the arm of a union that supplies the context | The body, the choice between overloads |
| typing/closures/enclosing | The names around an arrow as locals of its body: type, access, known value, and whether a call of a function only reads | Which places are captured |
| typing/closures/captures | The places that a body needs from outside, with the access to each | Whether the outer body may give that access |
| typing/closures/callables | Whether a call of a function expression changes what it captured, where such a function can go, and the target of a call through a value | Selection among declarations |
| lowering/expressions/closures | The rows of the arrows, `ClosureBuild` with its captured values and the root of a captured place in the body | Access rules |
| verify/places/demands | The graph over all bodies: nodes, edges, findings that wait for a node, and the solver. `verify/releases/handover` (03) and `verify/releases/retention` use it. | What a node stands for |
| verify/releases/retention | What one body stores in a persistent place, and which inputs it keeps | The state of loans |
| verify/effects/course | The callee and the inputs of a call in one body | What the call does |
| program/templates/groups | Verify a function and its arrows, check closed outcomes against their renumbered template and register conversions of declared functions | The order of the groups |

`typing/bodies/check` checks the body of an arrow with the same `Checker` as a function. The expression walk reaches it through the interface `Bodies` in `typing/context/context`, because `typing/bodies/check` already imports the walk. Each arrow gets its own `Context`. `names/declarations/captures` already gives the occurrences of outer names for each arrow, also through arrows in between.

## 2. Data

| Type | Fields | Meaning |
| --- | --- | --- |
| `ArrowValue` in typing/rows/expressions | arrow, body, first, count, moving | The node of the arrow, also if the expression is `move(…)` around it, the position of the body in `TypedRows.arrows`, and the run of its captures |
| `CapturedPlace` in typing/rows/expressions | source, access, region, use | The place as an expression of the outer body, what the arrow needs, the same place in the body of the arrow, and the use that decided the access |
| `ValueCall` in typing/rows/expressions | callee, first, count, exclusive, known | A call of a function value and its `KnownBody`, or null if the body is unknown |
| `FunctionReference` in typing/rows/expressions | target | A declared function used as a value |
| `MadeBody` in typing/rows/expressions | node | The place of the `code` that makes a function ([part 23](23-code.md)) |
| `ArrowRow` in lowering/expressions/closures | node, type, suspension | The arrow, its function type and its modifier, if any |
| `Arrows` in lowering/expressions/closures | first, rows | One `ArrowRow` per closure, in order. `first` is the number of the first closure. |
| `Conversion` in instances/template | target, type, site | A declared function as a value of a function type |

Each arrow has its own `TypedBody` with its own rows. Nothing in it refers to an expression of the outer body. So an attempt can check an arrow and discard it, and a repeated loop round discards it with its other rows.

A `KnownBody` is a `Selected` function, the node of an arrow or a `MadeBody`. `typing/rows/known` keeps it for a `const`, next to the known value. For an arrow, `lowering/calls/calls` asks `Frame.knownClosure` for its number in the group. In a private group for a required operand, an arrow from outside the group has no body number. The call still uses its value, so reading an unavailable capture gives CONST03 as in [part 7](07-evaluation.md). Every arrow built in the group must have its number.

The names from outside follow the parameters in `Locals`, with the outer local that each one stands for. `this` is always among them if the outer body has a receiver. A name that the body does not use is not captured. A request alone makes no capture: the operand of a `comptime(…)` runs while the compiler runs, and the arrow has only its answer ([section 5](#5-captures)).

`TypedRows` gets three more tables next to `failing`, with the same `rewind`: the places that are changed, the function expressions whose call changes a capture, and the arrows. An attempt discards all of them with its rows.

Locals of an arrow are its parameters, then the names from outside, then its own. Core has the same order: inputs, captures, locals.

A function and all arrows inside it are a **group**. `program` finds the arrows of a function before it is lowered (`arrowsOf`) and gives them their numbers, so `ClosureBuild.body` is the position in `ProgramRows.closures` from the start and nothing changes it later. Groups are lowered in the order in which they are published. The group shares one range of constants. A generic function has one group for each instance: `instances` moves the ids of closures by the distance of the two starts, as it does for constants. The list of lowered or verified bodies of a group starts with the function, and its arrows follow in the order of their nodes. `program/templates/groups` verifies a group with one `Handover` for each body and one graph of demands for all groups.

## 3. The signature of an arrow

1. A parameter takes its written type and access. Otherwise it takes those of the context. The result does the same. The context is a function type with at least the written number of parameters. A directly contextual arrow can [leave out trailing inputs](05-generics.md#arrows-that-leave-out-inputs). Each omitted input still has its position, type, access and cleanup.
2. If a part is missing and the context is a union, try arms with the written parameter count first. An arm fits if the signature formed with it is the arm itself. Only when none fits, try arms with more inputs. Exactly one arm must fit in the first matching group.
3. An arrow with all parts written has its own type without a context. In a context prefer an exact match, then supply any omitted trailing inputs as in part 5. Apply the ordinary conversion to the destination.
4. If only the result is missing and the context is no function type that fits, the body gives it, by the rules of [part 20](20-records-and-patterns.md#8-inferred-results). RESULT01 if it is a loan or holds one.
5. ARROW01 is at the first parameter without a type, and at the arrow if a union does not decide.
6. If the call is overloaded or generic, the parameter may not be known yet. Then an arrow with a missing part waits for the other arguments ([part 5](05-generics.md#arrows-that-wait)). `typing/closures/captures` has three ways into the body: `check` for the argument itself, `tried` for a trial with a known signature, and `given` for the type that the body has. The last two use no place of the outer body.

In `typing/closures/arrows`, `resolveWritten` resolves static arguments before `written(context, node, position)` gives the written type and access of a parameter or result, or null. `signature(context, node, expected, reports)` gives the function type, the node at which it is missing, or that only the result is missing. The caller that decides reports ARROW01. Formation checks the origins of a written result (ORIGIN01) and the required result type of a suspended arrow (SUSPEND01). An attempt discards it like its other findings. Selection in part 5 uses both and owns the equations.

### Consuming invocation

Resolve `once` by its declaration in `lang:ownership`. It takes one function
type. Retain the callable signature, origins and thread qualifiers, and add
the consuming invocation mode to type identity. Preserve it through aliases,
type application, storage, instantiation and publication. Accept a repeatable
supplier at a consuming destination using its existing capture and loan facts.
Refuse the reverse. A consuming callable cannot be copied or invoked on loan.

When an owned destination asks for `once`, check an arrow with the same
capture transfer as an explicit `move(arrow)`. Inside this body the captures
are owners. On every exit release exactly those still present. Apply the
usual restrictions on loans, finishing and partial moves. Restore captures
on exit only in repeatable bodies. A repeatable input passed to a consuming
destination keeps its original body contract. Publish the exact point of
conversion as a [`Widen`](program/checked-program.md) with the source and
destination types. The body of a consuming literal receives each owned
capture as a local release obligation. Publish its callable type on the
closure so a writer and the independent validation of releases agree.

The caller takes the callable before its arguments and prepares a fresh
owner for the invocation. Preparation failure releases this owner. Invocation
uses the right once on success and failure. End the prepared owner on both
paths. Exiting before invocation ends the environment by ordinary release.
The same move analysis covers a second call, a loop, forwarding and joins
with a possible call. Require the same at-most-once rule at a native input.
Use the existing callback time contract. Reject repeated or overlapping use.
A writer must support moving captures and ending only the remainder. Rust
can use FnOnce. Other writers use an owning environment with the same
checked moves and releases. The condition belongs to the callable type,
independent of the receiving operation.

## 4. The body of an arrow

The body starts with an empty `Narrowing` and empty `Routes`. `break` and `continue` do not reach a loop outside (LOOP01), and `return` belongs to the arrow. A name from outside has its declared type. What a test outside has shown does not hold inside, because the arrow can run later:

    if (w !== null) { const k = (): int32 => w.n; }       // FIELD04

The value of a `const` outside is known inside. An expression as the body is a `Return` with the arrow as origin. A name whose declaration has not been reached is LOCAL01 at its use.

`this` in an arrow is the receiver of the method around it. In a constructor it cannot be captured (FIELD03 at `this`), because the object is not complete.

## 5. Captures

A capture is a place, not a name. Only a use when the arrow runs makes one. For every such use of an outer name the place is the longest path of fields and known elements that the expression has. It ends before an index that is not known and before an arm of a union. If the body also uses a parent of this place, the parent is captured and covers both. Captures are in the order of their first use in the source.

    let k = (): void => { p.n = 2; };  p.m = 3;  k();              // allowed: only p.n is captured
    let k = (): void => { p.n = 2; see(p.n); };  see(p.n);  k();   // LOAN02 at k()
    const f = (): uint32 => comptime(p(n));  take(move(n));  f();        // allowed: f has the answer, and nothing of n
    const f = (): uint32 => comptime(p(n)) + n;  take(move(n));  f();    // LOAN02 at f(), for the second n

The operand of a request is checked as everywhere: a constant local that it names must still have its value where the request stands (LOCAL01, [part 7](07-evaluation.md#ordinary-functions)), and a move, a loan or a call in it follows its rules.

The access is the strongest one that the body needs:

| Use in the body | Access |
| --- | --- |
| read, copy | read |
| write, a loan for change, a call that changes a capture | change |
| `move`, or a capture of a moving arrow inside whose `Transfer` consumes the place | take |

Typing already reports each change of a place to `context.flow` (`assign`, `invalidate`, `exclusive`), with the expression of the place. This is where it is recorded. `Explicit` records a move. There is no second walk over the syntax.

After the body, `typing/closures/captures` makes one expression in the outer body for each captured place, for a moving arrow with a `Transfer` around it. This is an ordinary use there. The rights are those of the inner expression, because the name has the same declaration in both bodies. If the outer body is an arrow too, it captures the place by the same rule. If the access is a change, the outer facts about this place end.

**A plain arrow** borrows each place. A loan for change follows the rules of `mut` arguments in the outer body. Taking is ARROW02 at the `move`, with the declaration of the name.

**`move(arrow)`** gives the arrow an owned capture for every place. A place whose type is copied implicitly (`supportsCopy`) is copied by a `Transfer` that does not move. This asks only that it can be read. If the arrow changes the capture, the declared place must not go through a loan (ARROW02 at the place, with the declaration of the name). A loan in a parameter or field counts. Borrowing by an enclosing arrow leaves the rights of the declaration unchanged. Every other place is taken by a `Move`. It needs an owner that may be moved: MOVE01's condition, but with ARROW02 at the place and the declaration of the name. A place below a name must not go through a loan, a readonly field or an element. If a field is taken, the object has a hole like after any move of a field.

**Moving a field below a release hook.** For a moving arrow, including a
consuming arrow, first classify the requested transfer. If it would take
a field below a value with its own `@drop`, stop at the outermost such
owner along the owned path. Do this before merging overlapping captures.
Move that owner once. Keep the rest of the path as a projection inside
the body. A read of `other.log.value` can therefore take `other` into the
arrow without leaving its release hook a hole. A later use of `other` is
a use after move. Do not enlarge a read loan or an implicit copy that
leaves the owner intact. Never cross a loan to obtain an owner.

Use the actual capture type for thread checks and cleanup on invocation,
failure, discarded jobs and uncalled arrows. With no enclosing hook, an
independently movable field leaves its siblings available. Test both
forms and repeated access to two fields below the same hook.

**A value that has to be finished cannot be taken**, because a closure has no point where somebody finishes it. Only the instance knows this for every type, for example for `W<T>` with a field `T`. So it is a rule of `verify/obligations/unfinished` at the `ClosureBuild`: each owned capture whose type names a class that has to be finished is ARROW02 at the use that decided its access, with the declaration of the name. `Capture` has the origin of this use. If the place is itself a capture of the arrow around it, that arrow has the finding and this one has none.

**After each repeatable call the captures are whole again.** On every edge out of the root scope of a repeatable arrow, a captured value that was moved out must have been replaced, also if an error leaves. Otherwise it is ARROW02 at the exit or at the failing operation, with the declaration. At the end of the body the exit is the closing brace. This is a rule of `verify/checks/ownership`, for the captured slots with an owned content that did not already make the arrow wrong. The slot of such a capture outlives the body: nothing releases it at the end of a call. It has its duty as any slot, so a write in the arrow releases the value that was there.

LOCAL01, MOVE02, LOAN02 and ACCESS03 at the arrow need nothing new: a capture is a `Borrow` or a `Move` in the outer body, with the arrow as origin. The related positions are those of any other use: the name of a local that has no value, and the field of a hole.

## 6. Functions that change what they captured

A call of such a function needs exclusive access to the function. Its type does not say so. So it can only be where a caller knows it:

| Allowed | |
| --- | --- |
| the initializer or a new value of an own `let` local whose type is this function type | |
| the callee of a call | |
| an argument for a `mut` parameter of this function type | from a `let` local, or an arrow that is written there. Another temporary is ACCESS01. |
| a capture of `move(arrow)` | then this arrow changes a capture too |
| an operand of `move`, an arm of `?:` or `??`, a statement that ignores it | the question passes to the whole expression |

Everything else is ARROW02 at the expression: a `const`, a parameter without `mut`, an owned parameter, a field, an element, a union, the result, a captured name, and a store through a loan. The related position is the arrow, or the declaration of the local if the function comes from one.

The expression itself says whether its call changes a capture:

- an arrow with a capture that it changes, or an owned capture that its body changes,
- a loan `mut<F>`, because its owner can have put such a function there,
- a `let` local, as long as its current value can be such a function,
- a conditional with such an arm.

**The current value of a `let` local** uses the facts that typing has. A function type is not a union, so its place has no fact today. Now a fact at the place of a `let` local, with its own type, means that a call only reads. A new value sets it or removes it. A local whose value was moved out has the fact too: nothing is there, so a use of it is LOCAL01 and not ARROW02. Three places in `typing/context/narrowing` know about it:

- `assign` keeps a fact for a new function that only reads, although its type is the declared one,
- `exclusive` leaves the fact of a function local, because a callee cannot store a changing function through a loan,
- a store of a changing function removes the fact, and counts as a change for a finalizer also if there was no fact.

Only a `let` local whose declared type is a function type has such a fact. A union with a function as its only possible arm has none, because a union never holds a changing function. After a join the fact holds if it held on both paths, which is what the existing `merge` does. An arrow gets the fact of an outer local as it is when the arrow is made. A later store in the local breaks the loan of the arrow, or the arrow owns the function.

    let k = reader;  while (b) { run(k); k = writer; }     // ARROW02 at run(k), found in the second round
    let k = writer;  k = reader;  run(k);                  // allowed
    let k = reader;  try { g(); k = writer; } finally { run(k); }     // ARROW02 at run(k)

## 7. Calls through a value

The callee is evaluated before the arguments and is held until the call. It is a loan of the place, for change if the call changes a capture. A computed function is a temporary. The arguments follow the modes of the function type like those of a declared function. The result has the origins of the type.

**A choice of callees.** Determine access for each arm, including through nested choices and the retained value of `??`. A read-only arm lends the function for reading. An arm whose invocation changes a capture reserves the function for change through the call. This excludes competing uses during the arguments. When both kinds of arm reach a choice, join their function values for reading, preserving the changing arm's exclusive loan as a required parent. Publish `ValueCall.exclusive` on `ValueTarget.exclusive` even when the callee slot is read-only. It records whether invocation may change captures. The live exclusive right on a changing arm covers the invocation, including a suspension within it. Invocation can use that arm's captured storage. It cannot replace the function in its position. Never reborrow a read-only position for change. Evaluate the selected callee once before the arguments, then evaluate each argument once in order, with one call after the join.

**A known body.** Typing knows the body of an arrow, a declared function or a function made by `code`. It follows a transfer or a chain of `const` declarations back to that body. In the program, `ValueTarget.known` names an instance, a closure or an external operation, or is null. In a template or a body that the compiler runs, it can also name the place of a `code` until its function is known ([part 23](23-code.md#4-the-function-in-a-definition-and-in-an-instance)). A call of a known instance or closure fails only if its body can let an error out, and it keeps only what that body keeps. A known external operation fails, and is independent of its thread, as its contract says. What it may keep follows from the function type, as for a function that is not known. `verify/effects/effects` counts closures like instances, after them. A call of any other function value completes unless its type returns `never` (`Evidence.returns`). A target can call such a function directly. Every other call through a value can fail (part 8).

CALL01 is at a callee that is not a function, CALL02 at a wrong number of arguments.

`ValueTarget.callee` is a `Taken` ([part 0](program/checked-program.md)). When it is a slot, the `Call` uses that slot. So `verify` sees all loans of the captures at every call, and a changed place gives LOAN02 at the next call.

A declared function as a value is a `CallableConstant`. Only a function with one declaration and without type parameters is a value. Another one is BODY05, also if the expected type would leave one choice. An arrow that calls it takes its place, as in `n => format(n)`.

## 8. Retention

The finding that a call can retain a loan belongs to the caller. When the caller is a closed application, keep its first request site alongside that finding in the graph. The called body can make the finding necessary after the caller and its arrows have all been checked. At that point report the argument, its source and then the request. Different applications can report at the same argument. A proof and an ordinary function have no request to add. Findings from immediate checks of cleanup keep their own related sites.

A function **keeps** an input if loans inside it can get to a place that outlives the call without the result saying so. Those places are:

- a field of a `@reference` object, and the content of `Shared`, `Mutex` and `Atomic`,
- a place behind an input, if the loan comes from inside another input, or from inside the same one but from another place,
- an owned argument of a function value or an interface method, unless the origins of its result name every loan of this argument,
- an owned argument of an external function that is declared to keep it,
- a task or a sequence, which holds its inputs while it is suspended (part 9),
- an argument that the called function keeps.

A kept value must not depend on anything:

    function store(v: owned<View>): View { new Box(v.clone()); return move(v); }    // keeps v
    store(new View(x));                                  // ORIGIN02 at the argument, with x
    const f: (v: owned<View>) => View = store;           // ORIGIN02 at store, with v

The second error is needed because the type says that the result carries the loans of `v`, and a caller of `f` trusts that. If the result does not name them, the caller has to give an independent value anyway, and the conversion is allowed.

Check whether a function, receiver, capture or callback can keep an input or a loan inside it after the stated lifetime. Include storage through another input, a conversion to a function or interface, the implementations behind it and every closed application. A read input can be retained through a copied view. For `keep(view(local))` reject retention of a local loan. Report ORIGIN02 where a declared loan would escape. Otherwise require the corresponding retention promise from the caller. A chosen implementation must not keep more than its advertised signature permits.

For each position record who is kept, through which destination and for how long. Keep the original receiver position distinct from argument zero. These requirements cannot select an overload after the call has been chosen. The [checker method](details/03-checker.md#5-retention) gives the propagation over bodies.

## 9. Core, facts and evaluation

For each capture the operation before is a `Borrow`, a `Copy` or a `Move`. `Builder` gets `capture(type, content, name)`. The slot of a borrowed capture holds the loan.

The slot of a capture and its `Capture` say what the closure does with the place: a `Borrow` that reads, a `Borrow` that changes, a `Copy` of an eligible value, or a `Move`. Whether the environment can lie in the frame that made it is no fact in core. JavaScript has no choice and does not ask. For other targets `Program` answers it for each `ClosureBuild` ([Core and Program](program/checked-program.md), section 7).

A closure releases its owned captures, the last one first (03, section 3). A type that contains a function has a release with an empty `Cleanup`, because only the value knows what it owns. `evaluate` has all operations already.

**A closure that owns a value with a hook.** If this hook can reach a loan, the release of the closure uses the loan. The type of the function does not say so. So an entry of a support says whether the release of its holder uses the loan (`cleans`). `ClosureBuild` sets it for each loan position of an input whose release uses the loan, and it goes wherever the entry goes: through a move, into a field, into another closure, and through a call from an input to the result. A caller cannot see it in a result that the called function has made itself. So such a loan cannot leave the function that made the closure: ORIGIN02 at the `return` or at the store through an input, with the declaration of what the loan refers to.

    const h = new Hook(x);  const k = move((): int32 => see(h));  k();  x.n = 2;    // LOAN02 at the end of the scope
    function make(p: P): origins<() => int32, p> { const h = new Hook(p); return move((): int32 => see(h)); }   // ORIGIN02

A moving arrow keeps the loans that its captured values contain. Returning it needs origins that cover them, else ORIGIN02. A plain arrow can be returned if its places belong to the inputs that the result names. If the result names none and there is exactly one possible input, the signature has inferred it (01).

## 10. Rules

| Code | Rule | Where |
| --- | --- | --- |
| ARROW01 | an arrow has the parameters that its expected type gives, or writes their types | typing/closures/captures |
| ARROW02 | an arrow does not leave with a change of a local, and a moving arrow has each captured value at its end | typing/closures/callables, typing/closures/captures, verify/checks/ownership |
| LOOP01, LOCAL01 | jumps and uninitialized names stop at the arrow | typing |
| ACCESS01 | a capture is an ordinary use of the place | typing/places/transfers |
| MOVE02, ORIGIN02 | the same | verify/checks/loans, verify/checks/ownership |
| ORIGIN02 | what a function or an object keeps must live long enough | verify/releases/retention |

A function keeps inputs of every mode (section 8). Taking an unfinished value into a closure gives only ARROW02, without the FINISH02 that follows from it. Returning an arrow that changes a local gives ARROW02, not ORIGIN02, because both hold and typing comes first. A closure whose release uses a loan cannot be returned (section 9). For `const k = move(j)` with a changing function in `j`, the related position is the declaration of `j`, not the arrow that was stored in it. A missing value or a hole is related to the name or the field, as without an arrow. What a function or an object keeps is related to the declaration of the storage, not to the place where it was borrowed. Two arguments of one call that cannot be kept are two findings. ACCESS01 in an arrow relates to the whole parameter, as in a function.

## 11. Tests

- `test/cases/corpus/closures/captures/variables.json` and `test/cases/corpus/closures/captures/lifetimes.json`: one case for each row and example of sections 4 to 7, and each access in a plain, a moving and a nested arrow.
- `test/cases/corpus/closures/callbacks/persistent.json`: each kind of persistent place, directly, through two functions, through recursion and through a function value.
- `test/verify`: hand-written core bodies for holes in a capture on each kind of exit, for entries with `cleans`, and for the graph with bodies in both orders.
- `test/program`: closures of a function with two instances, and an arrow inside an arrow.
- `test/comparisons` checks the [1,000 programs with closures](12-cases.md#6-whole-projects) against their expected dispositions and call results. Changing a rule on purpose has to fail a test.

## Required results

- A method such as `on(this: mut<Events>, f: owned<() => void>): void { this.all.add(move(f)); }` is accepted, and a caller has to give a function that holds no loan (ORIGIN02 at the argument).
- A method that keeps an input cannot supply a function of an interface whose result names this input (ORIGIN02 where the class names the interface).
- A function cannot return a closure whose release uses a loan of an input, because the caller cannot see this use (ORIGIN02).
- A captured value that is missing at the end of an arrow is ARROW02 at the closing brace, not at the whole body. A moving arrow inside an arrow that does not move is ARROW02 at the captured value, because the outer arrow cannot give it.
- Returning an arrow that changes a local is ARROW02, not ORIGIN02. Taking a value that has to be finished into a closure is only ARROW02, without the FINISH02 that follows from it.
- An arrow with more parameters than its type is ARROW01 at the first parameter without a type, in a generic and an overloaded call as in a plain one.
