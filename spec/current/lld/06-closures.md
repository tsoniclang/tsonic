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
| program/templates/groups | Verifies a function together with its arrows, and adds the conversions of declared functions to the graph | The order of the groups |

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

1. A parameter takes its written type and access. Otherwise it takes those of the context. The result does the same. The context is a function type with the same number of parameters.
2. If a part is not written and the context is a union, each arm is tried. An arm fits if the signature formed with it is the arm itself. Exactly one arm has to fit.
3. An arrow with all parts written needs no context. It keeps its own type, and the normal conversion to the destination follows.
4. If only the result is missing and the context is no function type that fits, the body gives it, by the rules of [part 20](20-records-and-patterns.md#8-inferred-results). RESULT01 if it is a loan or holds one.
5. ARROW01 is at the first parameter without a type, and at the arrow if a union does not decide.
6. If the call is overloaded or generic, the parameter may not be known yet. Then an arrow with a missing part waits for the other arguments ([part 5](05-generics.md#arrows-that-wait)). `typing/closures/captures` has three ways into the body: `check` for the argument itself, `tried` for a trial with a known signature, and `given` for the type that the body has. The last two use no place of the outer body.

`typing/closures/arrows` has two functions. `written(context, node, position)` gives the written type and access of a parameter or of the result with its node, or null. `signature(context, node, expected)` gives the function type, the node at which it is missing, or that only the result is missing. The caller that decides reports ARROW01. The only finding of its own is ORIGIN01, if the written result does not name the origins that it needs. An attempt discards it like its other findings. Selection in part 5 uses both and owns the equations.

## 4. The body of an arrow

The body starts with an empty `Narrowing` and empty `Routes`. `break` and `continue` do not reach a loop outside (LOOP01), and `return` belongs to the arrow. A name from outside has its declared type. What a test outside has shown does not hold inside, because the arrow can run later:

    if (w !== null) { const k = (): int32 => w.n; }       // FIELD04, as in 0.2.0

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
| `move`, or an owned capture of a moving arrow inside | take |

Typing already reports each change of a place to `context.flow` (`assign`, `invalidate`, `exclusive`), with the expression of the place. This is where it is recorded. `Explicit` records a move. There is no second walk over the syntax.

After the body, `typing/closures/captures` makes one expression in the outer body for each captured place, for a moving arrow with a `Transfer` around it. This is an ordinary use there. The rights are those of the inner expression, because the name has the same declaration in both bodies. If the outer body is an arrow too, it captures the place by the same rule. If the access is a change, the outer facts about this place end.

**A plain arrow** borrows each place. A loan for change follows the rules of `mut` arguments in the outer body. Taking is ARROW02 at the `move`, with the declaration of the name.

**`move(arrow)`** gives the arrow an owned capture for every place. A place whose type is copied implicitly (`supportsCopy`) is copied by a `Transfer` that does not move. This asks only that it can be read. If the arrow changes the capture, the place must not go through a loan (ARROW02 at the place, with the declaration of the name). Every other place is taken by a `Move`. It needs an owner that may be moved: MOVE01's condition, but with ARROW02 at the place and the declaration of the name. A place below a name must not go through a loan, a readonly field or an element. If a field is taken, the object has a hole like after any move of a field.

**A value that has to be finished cannot be taken**, because a closure has no point where somebody finishes it. Only the instance knows this for every type, for example for `W<T>` with a field `T`. So it is a rule of `verify/obligations/unfinished` at the `ClosureBuild`: each owned capture whose type names a class that has to be finished is ARROW02 at the use that decided its access, with the declaration of the name. `Capture` has the origin of this use. If the place is itself a capture of the arrow around it, that arrow has the finding and this one has none.

**After each call the captures are whole again.** On every edge out of the root scope of an arrow, a captured value that was moved out must have been replaced, also if an error leaves. Otherwise it is ARROW02 at the exit or at the failing operation, with the declaration. At the end of the body the exit is the closing brace. This is a rule of `verify/checks/ownership`, for the captured slots with an owned content that did not already make the arrow wrong. The slot of such a capture outlives the body: nothing releases it at the end of a call. It has its duty as any slot, so a write in the arrow releases the value that was there.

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

**A known body.** Typing knows the body of an arrow, a declared function or a function made by `code`. It follows a transfer or a chain of `const` declarations back to that body. In the program, `ValueTarget.known` names an instance, a closure or an external operation, or is null. In a template or a body that the compiler runs, it can also name the place of a `code` until its function is known ([part 23](23-code.md#4-the-function-in-a-definition-and-in-an-instance)). A call of a known instance or closure fails only if its body can let an error out, and it keeps only what that body keeps. A known external operation fails, and is independent of its thread, as its contract says. What it may keep follows from the function type, as for a function that is not known. `verify/effects/effects` counts closures like instances, after them. A call of any other function value completes unless its type returns `never` (`Evidence.returns`). A target can call such a function directly. Every other call through a value can fail (part 8).

CALL01 is at a callee that is not a function, CALL02 at a wrong number of arguments.

`ValueTarget.callee` is a `Taken` ([part 0](00-core-and-program.md)). When it is a slot, the `Call` uses that slot. So `verify` sees all loans of the captures at every call, and a changed place gives LOAN02 at the next call.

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

    function store(v: owned<View>): View { new Box(copy(v)); return move(v); }    // keeps v
    store(new View(x));                                  // ORIGIN02 at the argument, with x
    const f: (v: owned<View>) => View = store;           // ORIGIN02 at store, with v

The second error is needed because the type says that the result carries the loans of `v`, and a caller of `f` trusts that. If the result does not name them, the caller has to give an independent value anyway, and the conversion is allowed.

**In one body.** `verify/checks/loans` looks at each entry of a kept value. An entry in storage of this body, or in the storage of an input that is a loan, is ORIGIN02. An entry that comes from a loan inside an input makes this body keep that input. A capture counts as an input of the arrow. For a place behind an input the function only keeps an input whose loans the declaration does not show: a function, an interface value or a value whose type is a type argument, as in [part 9](09-concurrency.md), section 9. A declared loan is ORIGIN02 in the body.

The mode of the input does not matter. A function that gets a view by read can copy it into a `@reference` object. 0.2.0 looks only at owned inputs, so there a loan of a local can get out through such a function. What a function keeps of an input that is a loan is something inside of what it refers to. A caller of a function value gives such an input as a loan of anything and expects it back. So a conversion of a function that keeps an input of this kind is always ORIGIN02, whatever its result names.

**Over all bodies.** The graph in `verify/places/demands` has one node for each input of a function or an arrow, in each instance. It never takes part in the choice of an overload. Bodies add to it in any order: this input is kept, this input is kept if that one is, or a finding if that input is kept. After the last body `solve` goes back from the kept inputs over the calls. The rule about replaced receivers (03, section 5) uses the same graph: a node is a share there and an input here. Findings are reported in the order of the source.

A method that supplies a function of an interface is compared with it in the same way as a function that is converted, for each pair of a class and an interface that the program shows. The receiver is its first input. A method that keeps `f` cannot supply a function whose result names `f`: the result says where its loans come from, and does not say that nobody else has them. The position is where the class names the interface.

The conversion of an arrow is its `ClosureBuild`. The conversion of a declared function is its `FunctionReference`: `program` notes each one with its position while it collects the calls of a group, and adds the waiting finding after the bodies. The related position is the parameter.

`Evidence` gets the questions `lasting(type)`, whether what is in a value of the type can be there after every loan, `inputCount(type)` and `input(type, position)` for a function type, and `parameter(body, position)` for the related position. For a trailing input left out of an arrow, this last answer is `null`. The input still belongs to the signature and the call. The body has no name for it and cannot keep it, so conversion adds no waiting finding for it. External functions and built-in operations answer with `keeps(target, input)` in part 9.

## 9. Core, facts and evaluation

For each capture the operation before is a `Borrow` or a `Move`. `Builder` gets `capture(type, content, name)`. The slot of a borrowed capture holds the loan.

The slot of a capture and its `Capture` say what the closure does with the place: a `Borrow` that reads, a `Borrow` that changes, or a `Move`. Whether the environment can lie in the frame that made it is no fact in core. JavaScript has no choice and does not ask. For other targets `Program` answers it for each `ClosureBuild` ([Core and Program](00-core-and-program.md), section 7).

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

Differences from 0.2.0: a function keeps inputs of every mode (section 8). Taking an unfinished value into a closure gives only ARROW02, without the FINISH02 that follows from it. Returning an arrow that changes a local gives ARROW02, not ORIGIN02, because both hold and typing comes first. A closure whose release uses a loan cannot be returned (section 9). For `const k = move(j)` with a changing function in `j`, the related position is the declaration of `j`, not the arrow that was stored in it. A missing value or a hole is related to the name or the field, as without an arrow; 0.2.0 names the whole declaration or the use in the arrow. What a function or an object keeps is related to the declaration of the storage, not to the place where it was borrowed. Two arguments of one call that cannot be kept are two findings. ACCESS01 in an arrow relates to the whole parameter, as in a function.

## 11. Tests

- `test/cases/corpus/closures/captures/variables.json` and `capture-lifetimes.json`: one case for each row and example of sections 4 to 7, and each access in a plain, a moving and a nested arrow.
- `test/cases/corpus/closures/callbacks/persistent.json`: each kind of persistent place, directly, through two functions, through recursion and through a function value.
- `test/verify`: hand-written core bodies for holes in a capture on each kind of exit, for entries with `cleans`, and for the graph with bodies in both orders.
- `test/program`: closures of a function with two instances, and an arrow inside an arrow.
- `test/comparisons`: random programs with closures, compared with 0.2.0 ([group `closures`](12-cases.md#6-whole-projects)). Changing a rule on purpose has to fail a test.
