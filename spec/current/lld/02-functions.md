# 2. Functions and scalar values

[Design index](README.md) · [Core and Program](program/checked-program.md) · [Source to signatures](01-source-to-signatures.md)

A project of ordinary functions can run. This part covers numeric, Boolean and string values, direct calls, locals, assignment, conditions, short circuits, returns and classic loops. The first observable result is the return value of an exported library function, called from the JavaScript module emitted for that library. An application runs its exported main.

## 1. Files

The two helpers `core/bodies/builder` and `core/bodies/walk` already have rows in 00. In `signatures/headers/headers`, the owner of a completed set of headers can hand the type table to the program once the last reader has finished. The other additions follow.

| File | Owns | Excludes |
| --- | --- | --- |
| flow/facts | Sparse facts, undo marks, changes since a mark, and a log of all changes, also of those that were undone. For each key the operation after which nobody asks for it, if a walk has set one. The observation table indexes each body's dense point or comparison numbers directly, keeping an unreached number distinct from a reached one with no observations | Meaning of a fact |
| flow/paths | Fork, the two answers of a condition, join of continuing paths, collection of exits and loop rounds. A path after the first one costs what has changed in the log since the last one, or the changes in force and the known keys if these are fewer. A join after an operation leaves out the keys that end inside it | Core operations |
| typing/rows/field-rows | What a use can do with a place, and the fields that members of a union share | Finding them |
| typing/rows/expressions | Typed values, places and selected operations | Syntax productions |
| typing/rows/statements | Typed actions, branches, jumps and loop phases | Core blocks |
| typing/rows/body | Body arenas, lists, parameters and locals | Program storage |
| typing/context/context | Expected result, input declarations, the callable being checked and the temporary construction boundary | Candidate selection |
| typing/rows/locals | Binding identity, declared type and mutability | Definite installation |
| typing/values/literals | Signed literals, peer and destination evidence | Bit encoding |
| typing/values/peers | Numeric contexts supplied to literal-only arithmetic | Operation evaluation |
| typing/values/operators | Arithmetic, comparison, negation and policy selection | Machine arithmetic |
| typing/values/conversions | Scalar constructor and explicit conversion rules | Implicit widening |
| typing/calls/calls | Selection of a declared function and input expectations | Runtime dispatch |
| typing/choices/conditions | Boolean contexts, conditional arms and short circuit facts | Ownership validity |
| typing/statements/assignment | Destination, compound operation and result check | Write order |
| typing/branches/exits | The ways out of a statement with the narrowed types of places | Which destination takes a way out |
| typing/places/findings | Body diagnostic details and related sites, and the written form of a type in them | Sorting |
| typing/collections/indexed | The one `Indexed<T>` of a source, and the calls of its two functions | Rounds of a loop |
| typing/statements/iteration | The source and the item of a loop over values, and the operand of `yield*` | Rounds of a loop |
| typing/branches/joining | The parts of a text that is joined, by `+`, `+=` or a template | Opening one inside another |
| lowering/calls/joining | One `Join` from all parts of nested ones | Which values are parts |
| typing/rows/known | Closed scalar facts for tests, shifts and immutable locals | Executing a user function |
| typing/choices/operands | Complete a typed expression from its checked children | Traversal of syntax |
| typing/expressions/stack | The tasks of one expression that wait, and the results that they take | What a task does |
| typing/expressions/calling | The steps of a call and of an array literal: what is called, and which inputs wait for it | Selection of a declaration, operators |
| typing/expressions/spine | Iterative descent and return along expression chains | A second type decision, the steps of a call |
| typing/bodies/check | Traversal of a single callable in context | Lowering |
| lowering/frame/frame | Local slots, current scopes and target loop identities | Source lookup |
| lowering/values/values | Scalar constants, reads, taken inputs and results | Type inference |
| lowering/values/operators | Selected computation to core | Choosing a domain |
| lowering/calls/calls | Ordered preparation and handoff to the selected instance, also the target and inputs of a call through a value | Name lookup, choice of the function type |
| lowering/values/conditions | Tests, conditional results and short circuit blocks | Choosing a type |
| lowering/expressions/expressions | Explicit expression stack, ordered inputs and suspended arms | Statement nesting |
| lowering/statements/assignment | First store and compound read, compute and write | Deciding releases |
| lowering/statements/loops | Initializer, guarded body, step and targeted exits | Loop analysis |
| lowering/statements/iteration | The source, the count, the index and the item of a [loop over values](15-iteration-and-async.md#how-the-frontend-does-it), and `yield*` | Whether the source can be used |
| lowering/statements/lower | Typed body traversal, scopes, returns and body construction | Syntax |
| verify/state/evidence | `Evidence` describes the source and constants. `constantType(id)` gives the type at the use. The shared `core/storage/constant.storedType(row)` reads the type carried by the row, with null only for text. In that case use the prepared string type. | Reports |
| verify/effects/effects | The summary for each instance, and how a failure, or in a template the doubt about one, gets from callee to caller | Target code |
| verify/effects/outcome | Whether one operation can fail and whether it can complete, given the effects and what the walk asks for | Reachability |
| verify/checks/scan | [The errors that leave one body](08-failure.md#5-effects), and the bodies that it names | Order of the bodies |
| verify/effects/escapes | What one edge out of the root scope lets out | Whether the edge is reached |
| verify/checks/ways | [How control can leave](05-generics.md#what-an-instance-takes-from-its-template) each operation of a template for some type | Which type an instance has |
| verify/effects/rule | What a rule does when an operation takes its inputs, gives its result, or control leaves a scope | Order of operations |
| verify/checks/forward | One walk along control: joins, rounds of loops, ends of scopes, and [protected regions](08-failure.md#6-a-protected-region) | Decisions of a rule |
| verify/checks/verify | Run the walk, complete the facts and make the `Verified` | Publishing a program |
| program/applications/entries | Application main and library exports | Repeating name resolution |
| program/applications/demand | Stable instance identities, queue and reachability, for bodies that run, for a proof or for a search | Overload ranking |
| program/applications/sites | Module rows and source locations for origins | Writing diagnostics |
| program/types/declarations | Callable definitions, signatures and body annotations | Computing a type again |
| program/search/bodies | Lower, solve effects, verify and deliver a group of bodies for publication or evaluation | Choosing the group |
| program/assembly/validation | Check the complete candidate and every referenced body before publication | Construction of the rows |
| program/assembly/references | Match closed values, signatures, origins and closure captures to their rows before publication | Choosing a callable or inferring a type |
| program/assembly/bounds | Check element proofs against the closed collection, index and control path | Choosing where to emit a check |
| program/assembly/compile | Sequence the stages, check every selected body and publish reachable instances | Admission |
| program/rows/intact | Which declarations can be relied on after a finding, and which bodies mention only those | Checking a body |
| program/templates/remaining | After a refused stage, the types of the bodies that were not checked yet and mention only intact declarations | Ownership, instances and publication |
| project/check | Project admission through final outcome | Public host representation |

## 2. Types between stages

Identifiers are typed by the row they address. Children of a typed node are ids. Lists are ranges into the same body's storage. The sole link back to source is a node id for observations and findings.

- `TypedBody` owns the expression, statement and local arenas, parameter order, the result type and the root statement. Each `Local` has its declaration, spelling, type, passing mode and mutability. Parameter positions are in signature order. An arrow has no header, so its checked body has the marks `async` and `*`, and `program` takes them from there. A name use selects a local by identity even during its own initializer.
- `TypedExpression { node, type, meaning }` records a scalar value with exact bits, text, a local read, a selected direct call with ordered arguments, a conversion, a unary or binary computation, comparison, negation, short circuit, conditional choice or a fault. A computation carries operator, domain and policy. A comparison carries relation and subject. Both stages use the same `NumericOperation`, `Relation` and `CompareSubject` from `types/domains/operators`. Lowering only attaches the operands and result slot. A call names a declaration. No operation infers its meaning from source spelling later.
- `TypedStatement { node, action }` holds a sequence, declaration with or without a value, write, compound write with its selected computation, evaluation, branch, loop, return, break or continue. The loop keeps the initializer, test, body and update separate. Absence of a test means unconditional iteration.
- `Expectation` supplies either no evidence or a type. The callable's own result expectation stays fixed. Invalid expressions are marked faulty and checking continues at independent uses. A body with a fault never reaches lowering. The finding can precede the body, for example at an import. The expression rows remember the first fault still in the body. Rewinding a trial removes its fault along with its rows. A function, an arrow, a module initializer and a question for evaluation all require fault-free rows, even when no new finding was added.
- Lowering and verification use the rows of 00. The scalar case has no release hooks. Even an empty release list belongs to a particular exit. `Program` owns the original type table after all borrows of published headers have ended.

## 3. From input to a program

`checkProject(project: mut<SourceProject>): Outcome` in `project/check` returns exactly one of `Program | InputIssue | Diagnostics | LimitIssue`. It admits the input, selects roots, builds paths, discovers modules and binds the syntax. Admission issues retain their priority. After discovery, reports own the remaining work and the refusal. Resolve locations while the syntax is alive. A stopped report takes precedence over a diagnostic list. A source error cannot produce a program. An error in the names still reaches `compile`, which then checks what does not depend on it ([Independent failures](07-evaluation.md#independent-failures)).

`compile(bindings, roots, reports): Program | null` resolves headers, forms annotations in their declared contexts, completes the signature checks and publishes headers. A body may use a literal or conversion whose type appeared in no declaration. Before header publication, `typing/context/context` interns the finite set of primitive types in the same type table. After publication, `Types` in `types/formation/formation` supplies a read-only lookup of an already interned primitive. No body mutates a published signature. The application flag and selected root positions travel together. A pending prerequisite must be satisfied before publication. A limit ends the pass at the inducing site. There is no call to another compiler for a missing case.

1. Find the application entry or each library export through the resolved bindings. Establish stable positions for roots, then enqueue direct callees at first demand. One position per closed declaration in this part, reserved before its body is translated. This also handles mutual recursion.
2. `checkBody(context, reports): TypedBody | Unresolved | null` checks each selected definition. `Unresolved` names a function whose result is not known yet; the check starts again after it is ([part 20](20-records-and-patterns.md#8-inferred-results)). A body is checked once more if it needed a value that the evaluation had not given yet ([part 7](07-evaluation.md#bodies-that-were-checked-before-a-value-was-known)). Check both arms even after a constant condition. Dead paths cannot contribute flow facts. Use the shared literal reader, numeric domains and policy tables. Resolve an explicit conversion by the selected builtin declaration. Defer a literal when its peer supplies the missing evidence. Charge work for nodes, choices and fact updates even if their results are discarded.
3. `lower(body, arrows, targets, constants, reports): List<Body> | null` consumes the selected meanings. It gives the body of the function and then those of its arrows. Reserve calls from the selected expressions before walking them for emission. Record the source of every generated operation. Traverse long chains iteratively. `program/templates/sources` keeps the typed tree of a body that is needed again: one with requests or without a written result, and one that the search for texts, an evaluation or the proof of a generic definition has checked. The others are dropped after lowering. When all values are known, a body that had waited for one is no longer found there and is checked again. Its old rows stay in the store and are read by nobody; the store ends with the compilation. Only the last check of a body reaches the program. After exhausting the root queue, check the remaining definitions with the same stages. Their private work cannot extend the published prefix. Charge instance limits on real demands only.
4. Solve effects over the collected bodies, including recursive calls, and verify each body as section 5 says. A faulty callee prevents publication. Only an accepted definition can enter an instance. Discard unreachable instances and their private constants. Backends follow the published roots and their dependencies only. The type table may contain additional interned rows from private work. A backend may index the whole type table. It must tolerate unused rows, including open types and classes without a layout. They contribute no code, runtime files or exports. The rows of modules, entries, arguments and sites have stable source identities independent of hash order.
5. Finish program rows, transfer the type table from the consumed header owner, and construct `Program` exactly once. Every definition and every operation origin resolves through `site`. No syntax or header reader passes to the emitter.

## 4. Order and flow

A numeric peer can give its domain to a tree built only from numeric spellings and built-in operations. Cache that property by syntax node for one expression walk in typing/values/peers. It carries the default floating or integer domain of unresolved inputs. A literal that fits several alternatives of the expected union gives NUM02 unless one of them is its default type (`int32` for an integer, `float64` for a floating literal). It does not calculate a value. A shift's count has its own domain. A call, name, comparison or choice ends the proof. A peer can be inspected first for its type because the deferred literal-only operand has no effect on bindings. Lower both operands in source order.

For a conditional without an expected type, use the same `Peers` answers for its two arms. If just one arm is literal-only, check the other arm first under its own flow facts. Its numeric type supplies the context for the deferred arm. Check both arms, including the untaken one, and restore their source order before joining their types. A nested choice supplies its result type to its parent. This changes neither the order of evaluation nor which arm executes.

The declaration is already part of the checking context.

The driver reserves the targets of all direct calls before lowering a body. Lowering reads them through `Targets`, which also supplies the mode of an input, the kind of a result and the span of a source node. It cannot select a different declaration. Lowering processes expressions with pending tasks and a stack of results. A choice suspends the surrounding block while the two arms are built. Only the selected arm runs. A void call or a call that never returns produces no value to store.

For a parameter passed by read, a constant stands on its own. A named argument is copied into a temporary of the call if the type is copied implicitly and no origin of the result names the input ([part 3](details/03-loans.md#copies-for-inputs)). Otherwise it lends its place directly. A computed argument lends a temporary that holds the value. A loan temporary records its access in its slot. A value operand captures its value before a later write. A borrowed input stays a loan through the call. The rules for conflicting loans and mutable inputs belong to part 3.

`core/bodies/builder` appends slots, places, operations and ordered runs to one set of body rows. An operation is appended only after its children. A block is an ordered list of operation ids, independent of their allocation order. Every named read for a later use becomes a copy into a temporary before another operand can change it. Calls take those temporaries or constants in order. A compound write prepares its location and reads its previous value once. A return writes the result before leaving.

`Known` stores proven values by expression or immutable local. Derive a value from closed inputs using the scalar rules in `types`. A fault yields no known result. Do not execute a user call to compute a fact. A proved test still evaluates the source expression exactly once, including any required reads and effects. The choice consumes a constant with the proved truth value, so the same paths contribute to fallthrough, verification and execution. A void return has no result slot.

An `if` test ends its expression scope before either branch starts. Only the resulting Boolean is needed in the enclosing scope. A loop guard already has a scope ending on entry to the body or on departure. A standalone expression such as `stamp;` reads its place and leaves the owner intact.

Lower a conditional value to a choice whose reachable arms each install the same result. Lower a short circuit to a choice with one constant arm. Lower a loop to an enclosing scope for the initializer and a loop with separate body and step. A false test leaves the loop before the written body. A continue enters the step, a break bypasses it. The step leads to the next test. Loop marks are lexical and local to the callable.

`core/bodies/walk` owns the order shared with evaluation. `Cursor { block, position }` identifies the next operation. `current(body)` returns its id or null at the end. `next()` advances once. `control(operation)` returns the existing scope, choice, loop, protected region, advance or leave, or the sequential case. `afterLoop(loop, part, exit)` distinguishes body, step, continuation after the loop and propagation to the enclosing region. An enclosing frame stores the parent operation and the return cursor. Traversal never unrolls a loop into copies of its body.

`last(body, block)` gives the last direct operation of a nonempty block. Null identifies an empty block. Its ordinary completion uses Empty. Follow [part 0](program/checked-program.md#5-control-releases-and-failure) for the applicable start, scope intervals and destination. When an action fails follow that action’s FailedEnd answer for the active context.

`Facts<K,V>` stores values by key id and remembers the previous presence and value of each change. A mark is a position in the undo log. A fork retains the changes of one path and restores the starting mark for the other. Joining visits changed keys, using the incoming value on an unchanged arm. A missing value is different from a dead path. A join with no continuing predecessor stays dead. Initialization intersects the ready sets of continuing paths. Liveness and effects take the union. Each rule supplies its merge including the case of a missing value on one side. Exits retain their destination and their facts separately. On scope exit local keys only are left behind. A round joins the entry with the continuing back edges and repeats only on change. A break contributes to the exit and never to the next round. Work is charged on every visit, findings only on settled paths.

## 5. Verification

The input is a finished `Body`, the output a `Verified`. Verify knows no syntax and no typed body. Its files are listed above. [Part 9](09-concurrency.md#5-what-lives-across-a-suspension) identifies what lives across a suspension at the use. For [last uses](details/03-checker.md#4-loan-storage), follow predecessors back to the grant before searching forward through matched calls and returns.

**Interface.** The caller works through all bodies three times:

1. `Pending.effects` calls `summaries.effects.declare(completes, contained)` in instance order, then in arrow order. The first argument says whether the body result differs from `never`. The second says whether the errors stay in a task or a sequence. A contained call can return its task or sequence even if the body cannot return.
2. When every body exists: `link(summaries, id, body, evidence)` for each, which notes the bodies that it names. Then `solve(summaries, bodies, reports): Effects | null`, which takes the summaries over and asks `bodies` to walk one body with the effects that are known so far. `Graph.walk(effects, body, reports)` in `program/applications/pending` answers for that row, calling `scan(course, reports): Escaped | null` for a body ([part 8, section 5](08-failure.md#5-effects)). Failure information propagates to callers. Completion follows the declared result. A body whose calls never return because they are recursive still completes: only a declaration says that a function does not.
3. `verify(body, effects, evidence, handover, reports): Verified | null` takes the body over. `Handover` identifies its owner and carries demands and thread obligations for the group. Null after a finding or a refused charge.

`Effects` answers `fails(body)` and `completes(body)` for a call. For a task or sequence, `executionMayFail(body)` and `closeMayFail(body)` describe the work after the call as in [part 9](09-concurrency.md). `Evidence` is an interface with `span(origin): Span`, `truth(constant): boolean | null` for a constant test (null for a constant without a known truth value or in the private root of a single evaluation request, where both arms stay open) and `isNever(type): boolean` for the empty type. [03](03-ownership.md#1-files) adds queries about types. The same object supplies all these answers.

**What lowering promises.** Verify relies on these and does not test them again. A broken promise is a fault of the compiler, not a finding.

- `Builder.root` is the scope of the root block. No `Scope` operation has this mark. It owns the inputs and the result slots. Locals and temporaries can be in it as well.
- Control leaves the root block only through a `Leave`. With a result, `Leave(ReturnExit(slot))` follows the write of its result slot. Without a result, a body whose end can be reached has a `Leave(ReturnExit(null))` as its last operation, with the closing brace as origin. So each way out of the root scope is an edge of an operation, also in `function eat(r: owned<R>): void {}`, which has to release `r`. A body with a result does not reach its end: typing has reported BODY01 for a source that does, together with the other errors of that body, because it follows reachability for narrowing already. After a call of a name without a meaning, such as one from a module that is missing, nobody knows whether control goes on: `exit(1);` can be the call that ends the body. Such a way is in doubt. Where ways meet, a way that is reached for certain wins over one in doubt, and this one over a way that has ended. BODY01 and RESULT02 are reported only for an end that is reached for certain. The doubt is a fact of the way like those of narrowing, so branches, loops and handlers join it by the same rule. The inputs of such a call are not checked, because nobody knows which types they need. So an input that can fail, such as `exit(xs[0])`, gives no way to a handler until the name has a meaning.
- If typing knows the value of a test, the test is a constant operand. What the test reads or does otherwise runs once before the `Choose`. For verify, only one arm of such a `Choose` is reachable, except in the private root of an explicit request ([part 7](07-evaluation.md)). Typing and verify therefore agree on what can be reached: `if (true) return 1;` returns on every path. The same holds for a condition of several parts, such as `a || fail()` with a `fail` that does not return ([part 3](03-ownership.md#2-what-a-place-holds)).
- When the test itself cannot return, it has no operand for a `Choose`. Lower the test and stop there, for an `if` and for a conditional expression, also when reading a field of the result. Neither arm then has a block in core. Typing still checks both arms.
- Each read of a named place in the source is an operation with the origin of that read: a `Copy`, `Move` or `Borrow` into a temporary, or a `Test`. The operands of computations are temporaries and constants. `y + y` contains two reads with two positions.
- A field or input of type `never` and an application such as `Box<never>` are legal. A place of type `never` cannot supply a value. Evaluate the path in order, including the bounds check of an index. Check the read for initialization and access even when its result is discarded. Control has no normal successor at the read. No enclosing operation receives an operand from it. A container with such an argument has its own type and reading the container does not end control.
- A scope is entered again only through a loop. The state at the start of a loop is joined with the entry, where the slots of the scopes inside hold nothing. So a scope starts empty each time, and nothing has to clear its slots.
- Operations are numbered in the order of the source text: the blocks of an operation come before the operation itself.
- The end of a loop's body and step, of an arm and of a `Scope` is the end of a block. No `Leave` stands for it.

**Reachability.** The forward walk records entry separately from completion. An operation skipped on every path keeps `reached = false`. At publication the same answer goes into the [verified facts](program/checked-program.md). Typing and checking the source, including a type error in an arm known to be dead, remain unchanged. The fact controls which operations can run. Each target uses this answer before planning or emitting its work. An unreachable task or sequence alone cannot require support for asynchronous execution.

**The walk.** `Forward` goes along control once, with one frame for each open operation that has blocks, so the depth of the source does not use the stack of the host. It asks `outcomeOf` whether an operation fails and completes. This answer is immutable. Operations known to continue without suspending may share one of two values, according to whether they can fail. For each operation that is reached it calls the rule:

| Call | State | Used for |
| --- | --- | --- |
| `take(facts, operation, reports)` | before the operation; afterwards as on its `failed` edge | reads, inputs that are taken over |
| `give(facts, operation, reports)` | as on its `completed` edge. Not for an operation with blocks and not for a `Leave`. | the result |
| `leave(facts, scope, edge, reports)` | on an edge out of the scope, from inside out. It does not change the state. | releases |
| `merge(key, left, right)` | where paths meet | the `Merge` of `flow`, which the same class implements |

`Facts` and `Paths` of `flow` keep the state and join it. The walk contains no second join. An arm that ends in a `Leave` contributes only to the destination of that `Leave`.

**Loops.** The state at the start of a body is the join of the entry and of all ways back. The walk repeats the body until a round changes nothing. What `exits` and the walk record is replaced in each round, so the last round decides. In this part one round is enough: nothing makes a slot not ready again except a new execution of its scope. The successors of an operation are fixed before the walk and the transfer of installation is monotone: a slot that is not ready in an early round is not ready in the last one. So a finding is reported at once, and at most one time for an operation. Part 3 brings moves, and with them a second round; [03](03-ownership.md#4-loops) has the rule for nested loops.

**Initialization.** For a scalar slot the key is its subject and readiness is part of the ownership state of [part 3](03-ownership.md). The default for a slot is empty. Inputs and captures start full.

- A result is ready if everything the operation reads or takes is ready.
- A `Copy`, `Move`, `Borrow` or `Test` of a place whose root is a written slot that is not ready is LOCAL01, at the root name of the place, with the declaration of the slot as related position.
- A temporary that is not ready reports nothing: the read that made it so was reported. A write of such a value leaves the destination as it is. So `let y: int32 = y; return y;` has two findings, and `y += 1; return y;` for an unset `y` as well.
- Where two paths meet, a slot is ready only if it is ready on both.

**Outcome.** [Part 8, section 2](08-failure.md#2-which-operations-can-fail) has the table of the operations that can fail. `Leave` with `ThrowExit` always fails, but its edge is `left`, as for every `Leave`; it has no `failed` edge. All operations that the table does not have never fail.

`verify/effects/outcome` identifies the place read by a `Copy`, `Move`, `Borrow`, `Test` or `Find`. Ownership uses the same answer. A walk may skip the work of a rule on an operation only if the operation can complete. Even a walk without facts must stop at a read that cannot return. Floating point arithmetic never fails. An operation completes unless it is a `Leave`, a read of a place of type `never`, a call of a target that does not complete, an `Await` of a `Task<never>`, or a control operation whose blocks do not reach its end. An operation that is not reached neither fails nor completes, and it adds nothing to the summary.

An operation whose result has type `never` has no normal successor. A container of such a type is a value in its own right. For a call without a body, the evidence of the target decides whether it can return. A built-in that takes an element and cannot report a miss has to give that element back. If its type is `never`, the call has no normal successor. Removing by index from `never[]` can still fail at the index. A `pop` of the same list can return null. The absence of a result slot alone does not distinguish a call of type `never` from a call of type `void`.

**Exits.** For every reached context give the starts that [part 0](program/checked-program.md#5-control-releases-and-failure) requires. On a possible departure each scope crossed has an interval of actions, including an empty interval if no end runs. Use the final completed operation of a nonempty block or Empty for an empty one. Publish the settled facts after the last loop round. Share only identical answers. The implicitly copied scalar values of this chapter have no language end. Their storage belongs to their slots.

**Work.** Each visit of an operation charges one unit at its origin, and each scope that an edge leaves one more.

## 6. Rules and tests

The table has the rules for scalar values. The following parts extend some of them.

| Decision | Tested with |
| --- | --- |
| Flow and LOOP01 | Zero iterations, one-sided return, nested continue, step and break, infinite loop, invalid jump |
| BODY01–03 | Missing value, wrong return, both conditional arms, void equality, invalid Boolean context, unreachable arm |
| LOCAL01–03, BODY02 | Read during initialization, uninitialized declaration, immutable write, assignment on one or both branches |
| NUM01–04, BODY02–03, CALL03 | Signed minima, one past each boundary, fractional defaults, grouped literals, policy placement, checked overflow, conversion, shift width |
| CALL01–03 and SIG03 | Noncallable, extra type or value input, wrong argument, parameter site, renamed direct target |
| Evaluation order and observations | Single evaluation of each operand, skipped divide by zero, read before a later write, selected parameter and callee |
| ENTRY01–05 and publication | Missing, private, duplicate, generic, wrong signature, recursive pair, multiple roots, bad unused function, all four outcomes |

Use hand-built bodies to check control, fork and undo, normal and failing edges, definite reads, liveness, slots and origins. Check a long flat expression and a deep structured one on the bounded host stack. Exercise exact work and instance limits. Run both a library and an application through the entry of the frontend and of the backend, module loading and execution.

## 7. Writable arguments

At an exclusive argument, first check whether the value fits the written parameter type. CALL03 explains a mismatch and gives the expected and actual types. When a value fits, check that the selected storage is writable and has exactly the parameter type. A narrowed set of arms and the absence arm have no replaceable payload. The caller can still offer the entire wrapper to a parameter of its original type. Report the grant on the whole argument, including its grouping.

## 8. More operators and loops

    for (let i: uint32 = 0; i < rows.count; i++) print(rows[i]);
    const area = side ** 2;
    const top = bits >>> 24;
    cache.entry ??= compute(key);
    do { line = next(); } while (line.isEmpty);
    rows: for (const row of table) {
        for (const cell of row) if (cell === 0) continue rows;
        full += 1;
    }

**`++` and `--`.** The parser makes the compound assignment `n += 1` or `n -= 1` from them, with a literal `1` whose place is the operator. So everything that holds for `n += 1` holds here: the types, the place that is evaluated once, `checked`, an `operators.add` of a class, and the findings. Behind its operand the operator stands on the same line, as in TypeScript: `a`, a new line and `++b` are two statements. As a value, as in `x = n++`, it is SYN03. **Reason:** an assignment has no value anywhere, and the order of `a[i++] = i` is a question that no reader should have to answer.

**`**`.** `NumericOperator` gets `Power`. The left side decides:

| Left side | Right side | |
| --- | --- | --- |
| an integer type | `uint32`, as the count of a shift | wraps as `*` does. `checked(a ** n)` fails if the result does not fit. The exponent 0 gives 1. |
| a float type | the same type | `Math.pow` of JavaScript, `Math.Pow` of .NET, `**` of Mojo. It never fails. |

- A bare number on the right is a `uint32` for an integer on the left, and has the type of the left side for a float. A bare number on the left takes the type that the place expects, or that of a float on the right, and is otherwise an `int32`: `const r: float64 = 2 ** 0.5` is right, and `const r = 2 ** 0.5` is NUM01 at `0.5`, whose text proposes `2.0`. `2 ** -1` for an integer is NUM01 at `-1`. A variable of another type on the right is BODY03, as for a shift.
- With a type parameter on the left, its bound has only integer types or only float types. Otherwise it is BODY03, because the type of the exponent would depend on the type argument.
- No class can define it: the operators of a class stay `+ - * / %`.
- For integers each target brings a small function that squares and multiplies. The number of multiplications depends on the bits of the exponent and not on its size. The interpreter does the same in `types/domains/arithmetic`. A float power has no known value ([Values](../VALUES.md#operator-table)).

**`>>>`.** For a signed type `NumericOperator` gets `ShiftRightUnsigned`. For an unsigned one it is the operator `>>`, so core has the new one only where the two differ. The count has the rules of every shift. .NET has it as `>>>` and `shr.un`. JavaScript wraps the result back into the type, and Mojo converts to the unsigned type and back.

**`**=` and `>>>=`** are compound assignments like the others.

**`??=`, `&&=`, `||=`.** `Assignment` gets these operators, and typing makes one statement `Settling { test, when, store }` from it: the test, the answer that leads to the write, and the plain assignment.

1. The place is resolved as for a plain assignment: receiver, calls, indexes and their checks, once. It is held like the destination of a plain assignment.
2. The place is read: a `Test` for absence, or the `boolean`.
3. In one arm of a `Choose` the value is evaluated and written, with the rules of a plain assignment. The other arm is empty. Core has nothing new.

- So `list[next()] ??= make()` calls `next` once. `x ??= f(x)` is right, as `x = f(x)` is, because nothing is computed from the old value. `n += change(n)` stays an error.
- The value has the type of the place, and an owner needs `move`. Afterwards the place is known to have a value if the value cannot be `null`, and if the place is one that a test can narrow ([part 4](04-unions.md)): after `a[next()] ??= 1` nothing is known about the next `a[next()]`.
- `&&=` and `||=` take a `boolean` only (BODY03, as for `&&`).
- **ASSIGN01:** the declared type of the place of a `??=` has no `null`, so the value would never be used. In a template a type parameter without this answer is accepted. For an entry of a map, `m[k] ??= v`, the text says that `m[k]` fails if there is no entry, and proposes `if (!m.has(k)) m.set(k, v);`.
- A place that has no value yet is LOCAL01, as for `+=`.

**`do`.** `syntax` has `DoLoop(body, test)`. The typed `Loop` gets `late`: the test comes after the body. In core it is the one `Loop`, with the test in the step: `Choose(test) else Leave(break)`. So a `continue` goes to the test. Names of the body are not visible in the test. For the facts, the body always runs once: what it stores is known after the loop, and `do { return 1; } while (a);` does not reach its end. A semicolon after `)` can be left out, also on the same line, as in TypeScript.

In a compound assignment a target index can fail or have type `never`. Once a place has been read, its previous value has a slot. Giving this slot to the first parameter of an overloaded operator can change the mode of access and always supplies a slot. There is no second evaluation of the target.

**Local numbers.** Typing numbers each local of a body, including the names in a loop. Lowering records a slot at the original number of each parameter or declaration that it reaches. A name from outside the body uses the captured place instead. If evaluating the source of a loop ends the path, the item and the body need no slots. A later declaration on another path, for example a parameter of `catch`, keeps its number. Looking up a local without a slot in the current body is an internal error.

**Labels.** A label stands before `while`, `do` or `for`, and `break name` and `continue name` go to that loop. The name stands on the same line as the word.

- The parser resolves them. It has the labels of the loops that are open in the function, and writes how many loops out the jump goes, and whether the word had a label: `LoopExit { breaking, loops, named }`. The jump ends after the label if present, otherwise after the keyword. Include a terminating semicolon if written. Only the rule for `break` in a `switch` asks for the `named` bit ([part 20](20-records-and-patterns.md#5-switch)). No later stage knows the name of a label, and an arrow starts without any.
- LOOP04: no open loop has the label, an open loop has the label already, or it stands before something that is no loop. TypeScript also has `a: { break a; }`; here a block is left by the end of its function or by `if`. A label that nobody uses is no finding.
- Labels have names of their own: `rows` can be a variable too.
- `Route` in `flow/routes` gets the number of loops that it passes. A loop on the way takes one off, and a finalizer collects each number separately. `lowering/frame/frame` finds the loop by the same number, counting each enclosing loop once even across several blocks of that loop. The parser has checked the target. Failing to find it is an internal error. A `Leave` names its loop already, so releases, finalizers and the closing of a sequence that is passed need nothing new.
- JavaScript prints a label where a jump passes a loop. C# branches to a legal destination outside protected blocks and records a pending exit when a finalizer can redirect it. The SDK chooses the IL instructions. Mojo has no labels: the loops between get a flag, which is tested behind each of them.

| File | Change |
| --- | --- |
| `syntax/tokens/terminals`, `syntax/tokens/punctuation` | tokens for `++`, `--`, `**`, `>>>`, `**=`, `>>>=` and the three short assignments. In a type `>>>` is three closing brackets, as `>>` is two |
| `syntax/grammar/precedence`, `syntax/tokens/operators`, `syntax/tokens/operation-roles`, `syntax/tokens/assignment` | their strength and meaning. `**` binds more strongly than `*` and a sign, and to the right |
| syntax/tokens/labels | the labels of the open loops, and LOOP04 |
| `syntax/declarations/statements`, `syntax/nodes/statement`, `syntax/grammar/left-out` | the statements; the sentences for forms that exist now go away |
| typing/bodies/settling | `??=`, `&&=` and `\|\|=` |
| `typing/values/operators`, `typing/values/peers`, `typing/statements/updates`, `types/domains/operators`, `types/domains/arithmetic`, `types/builtins/faults` | the two operators |
| `typing/bodies/check`, `typing/branches/exits`, `flow/routes`, `instances/active`, `typing/places/installation` | the late test, and jumps over several loops |
| `lowering/statements/assignment`, `lowering/statements/loops`, `lowering/statements/lower` | as above |

**Proof.** For each operator every width, both signs, the counts and exponents 0, 1, the width and one less, `checked`, and constants against the running program. `2 ** 3 ** 2`, a sign on the left, `Map<string, Map<string, Map<string, int32>>>`. For `??=`: a call, an index and a getter-like method in the place that count how often they run, and what is known afterwards about each of these places; a value that throws, a place that the value changes, an owner, a union with three members, a type parameter, a field of a constructor. For loops: `continue` in a `do`, a body that always leaves, a label over a `for…of` of a sequence with a release that is seen, over `try … finally`, over a `switch`, inside of an arrow, and each LOOP04.

## Required results

- For a function with a type error, defer ownership diagnostics until its types are correct.
- A type error behind an operand that never returns is one finding: `-stop();` at the end of a function with a result is BODY03.
- If the value of a local was refused, the uses of its name give no LOCAL01.
- If a place may not be written, the value of the assignment is checked too: `fixed = true;` with `const fixed: int32` is LOCAL02 and BODY02.
- If neither operand fits a declared operator, each has its own CALL03, as in a call.
- After `x += f(x)` the place `x` has the type of the result, also if the assignment itself is refused.
- Calling a name that is no function is CALL01 at the name, also with type arguments: `n<int32>()` for a constant `n`.
- The operands of `&`, `|`, `^` and shifts receive the expected type also if it is a union and both are literals: `const x: uint32 | null = 1 | 2`.
