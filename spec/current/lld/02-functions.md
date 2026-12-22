# 2. Functions and scalar values

[Design index](README.md) · [Core and Program](00-core-and-program.md) · [Source to signatures](01-source-to-signatures.md)

A project of ordinary functions can run. This part covers numeric, Boolean and string values, direct calls, locals, assignment, conditions, short circuits, returns and classic loops. The first observable result is the return value of an exported library function, called from the JavaScript module emitted for that library. An application runs its exported main.

## 1. Files

The two helpers `core/builder` and `core/walk` already have rows in 00. In `signatures/headers`, the owner of a completed set of headers can hand the type table to the program once the last reader has finished. The other additions follow.

| File | Owns | Excludes |
| --- | --- | --- |
| flow/facts | Sparse facts, undo marks and changes since a mark | Meaning of a fact |
| flow/paths | Fork, join of continuing paths, collection of exits and loop rounds | Core operations |
| typing/expressions | Typed values, places and selected operations | Syntax productions |
| typing/statements | Typed actions, branches, jumps and loop phases | Core blocks |
| typing/body | Body arenas, lists, parameters and locals | Program storage |
| typing/observations (not written yet) | Source facts retained for tooling | Emission |
| typing/context (not written yet) | Expected result, input declarations, the callable being checked and the temporary construction boundary | Candidate selection |
| typing/locals | Binding identity, declared type and mutability | Definite installation |
| typing/literals (not written yet) | Signed literals, peer and destination evidence | Bit encoding |
| typing/operators (not written yet) | Arithmetic, comparison, negation and policy selection | Machine arithmetic |
| typing/conversions (not written yet) | Scalar constructor and explicit conversion rules | Implicit widening |
| typing/calls (not written yet) | Selection of a declared function and input expectations | Runtime dispatch |
| typing/conditions (not written yet) | Boolean contexts, conditional arms and short circuit facts | Ownership validity |
| typing/assignment (not written yet) | Destination, compound operation and result check | Write order |
| typing/loops (not written yet) | Loop context and the written phases | Back edge of a core loop |
| typing/findings (not written yet) | Body diagnostic details and related sites | Sorting |
| typing/spine (not written yet) | Iterative descent and return along expression chains | A second type decision |
| typing/check (not written yet) | Traversal of a single callable in context | Lowering |
| lowering/frame (not written yet) | Local slots, current scopes and target loop identities | Source lookup |
| lowering/values (not written yet) | Scalar constants, reads, taken inputs and results | Type inference |
| lowering/operators (not written yet) | Selected computation to core | Choosing a domain |
| lowering/calls (not written yet) | Ordered preparation and handoff to the selected instance | Name lookup |
| lowering/conditions (not written yet) | Tests, conditional results and short circuit blocks | Choosing a type |
| lowering/assignment (not written yet) | First store and compound read, compute and write | Deciding releases |
| lowering/loops (not written yet) | Initializer, guarded body, step and targeted exits | Loop analysis |
| lowering/lower (not written yet) | Typed body traversal, scopes, returns and body construction | Syntax |
| verify/rule (not written yet) | Rule contract and caller-owned state slots | Scheduling |
| verify/forward (not written yet) | Forward traversal, joins, failures and loop rounds | Specific rule decisions |
| verify/backward (not written yet) | Reverse traversal with the same region and exit destinations | Specific rule decisions |
| verify/initialization (not written yet) | Installation of inputs, locals and results, read validity | Mutability |
| verify/liveness (not written yet) | Required slots before each use and across a block | Loan conflict checks |
| verify/effects (not written yet) | Direct and transitive failure and completion | Target code |
| verify/exits (not written yet) | Operation facts, scope exits and their order | Deciding whether a read is legal |
| verify/verify (not written yet) | Run rules, finish facts and seal a body | Publishing a program |
| program/entries (not written yet) | Application main and library exports | Repeating name resolution |
| program/demand (not written yet) | Stable instance identities, queue and reachability | Overload ranking |
| program/sites (not written yet) | Module rows and source locations for origins | Writing diagnostics |
| program/declarations (not written yet) | Callable definitions, signatures and body annotations | Computing a type again |
| program/compile (not written yet) | Sequence the stages, check every selected body and publish reachable instances | Admission |
| project/check (not written yet) | Project admission through final outcome | Public host representation |

## 2. Types between stages

Identifiers are typed by the row they address. Children of a typed node are ids. Lists are ranges into the same body's storage. The sole link back to source is a node id for observations and findings.

- `TypedBody` owns the expression, statement and local arenas, parameter order, the result type and the root statement. Each `Local` has its declaration, spelling, type, passing mode and mutability. Parameter positions are in signature order. A name use selects a local by identity even during its own initializer.
- `TypedExpression { node, type, meaning }` records a scalar value with exact bits, text, a local read, a selected direct call with ordered arguments, a conversion, a unary or binary computation, comparison, negation, short circuit, conditional choice or a fault. A computation carries operator, domain and policy. A comparison carries relation and subject. Both stages use the same `NumericOperation`, `Relation` and `CompareSubject` from `types/operators`. Lowering only attaches the operands and result slot. A call names a declaration. No operation infers its meaning from source spelling later.
- `TypedStatement { node, action }` holds a sequence, declaration with or without a value, write, compound write with its selected computation, evaluation, branch, loop, return, break or continue. The loop keeps the initializer, test, body and update separate. Absence of a test means unconditional iteration.
- `Expectation` supplies either no evidence or a type. The callable's own result expectation stays fixed. Invalid expressions are marked faulty and checking continues at independent uses. A body with a fault never reaches lowering.
- `SourceFacts` relates a syntax node to its type and selected declaration during typing and to a closed instance on publication. Facts survive disposal of the typed body. Tools request these separately from the target contract.
- Lowering and verification use the rows of 00. The scalar case has no release hooks. Even an empty release list belongs to a particular exit. `Program` owns the original type table after all borrows of published headers have ended.

## 3. From input to a program

`checkProject(project: SourceProject): Outcome` in `project/check` returns exactly one of `Program | InputIssue | Diagnostics | LimitIssue`. It admits the input, selects roots, builds paths, discovers modules and binds the syntax. Admission issues retain their priority. After discovery, reports own the remaining work and the refusal. Resolve locations while the syntax is alive. A stopped report takes precedence over a diagnostic list. A source error cannot produce a program.

`compile(bindings, roots, reports): Program | null` resolves headers, forms annotations in their declared contexts, completes the signature checks and publishes headers. A body may use a literal or conversion whose type appeared in no declaration. Before header publication, `typing/context` interns the finite set of primitive types in the same type table. After publication, `Types` in `types/formation` supplies a read-only lookup of an already interned primitive. No body mutates a published signature. The application flag and selected root positions travel together. A pending prerequisite must be satisfied before publication. A limit ends the pass at the inducing site. There is no call to another compiler for a missing case. During construction the executable gate includes only the forms implemented so far. A call to the single temporary function `unwritten(node)` in `typing/context` throws at an unimplemented form. This is an incomplete compiler, so it cannot issue a language diagnostic or publish a program. Part 10 requires zero occurrences, including the function itself.

1. Find the application entry or each library export through the resolved bindings. Establish stable positions for roots, then enqueue direct callees at first demand. One position per closed declaration in this part, reserved before its body is translated. This also handles mutual recursion.
2. `checkBody(context, declaration, reports): TypedBody | null` checks each selected definition once. Check both arms even after a constant condition. Dead paths cannot contribute flow facts. Use the shared literal reader, numeric domains and policy tables. Resolve an explicit conversion by the selected builtin declaration. Defer a literal when its peer supplies the missing evidence. Charge work for nodes, choices and fact updates even if their results are discarded.
3. `lower(body, targets, constants, reports): Body | null` consumes the selected meanings. Record each call demand and the source of every generated operation. Traverse long chains iteratively. Drop the typed tree after lowering. After exhausting the root queue, check the remaining definitions with the same stages. Their private work cannot extend the published prefix. Charge instance limits on real demands only.
4. Solve effects over the collected bodies, including recursive calls. `verify(body, effects, sites, reports): Verified | null` checks the body under these summaries. A faulty callee prevents publication. Only an accepted definition can enter an instance. Discard unreachable instances and their private constants. Backends follow the published roots and their dependencies only. The type table may contain additional interned rows from private work. No edge in the published rows exposes a type specific to an unreachable body, and walking the whole type table would violate the contract. The rows of modules, entries, arguments and sites have stable source identities independent of hash order.
5. Finish program rows, transfer the type table from the consumed header owner, and construct `Program` exactly once. Every definition and every operation origin resolves through `site`. No syntax or header reader passes to the emitter.

## 4. Order and flow

`core/builder` appends slots, places, operations and ordered runs to one set of body rows. An operation is appended only after its children. A block is an ordered list of operation ids, independent of their allocation order. Every named read for a later use becomes a copy into a temporary before another operand can change it. Calls take those temporaries or constants in order. A compound write prepares its location and reads its previous value once. A return writes the result before leaving. A void return has no result slot.

Lower a conditional value to a choice whose reachable arms each install the same result. Lower a short circuit to a choice with one constant arm. Lower a loop to an enclosing scope for the initializer and a loop with separate body and step. A false test leaves the loop before the written body. A continue enters the step, a break bypasses it. The step leads to the next test. Loop marks are lexical and local to the callable.

`core/walk` owns the order shared with evaluation. `Cursor { block, position }` identifies the next operation. `current(body)` returns its id or null at the end. `next()` advances once. `control(operation)` returns the existing scope, choice, loop, protected region or leave, or the sequential case. `afterLoop(loop, part, exit)` distinguishes body, step, continuation after the loop and propagation to the enclosing region. An enclosing frame stores the parent operation and the return cursor. Traversal never unrolls a loop into copies of its body.

`last(body, block)` returns the operation whose completed edge ends a block, or null for an empty block. `exitOf(verified, scope, edge)` looks up the exact exit and returns its run of release steps, including a run of length zero, or null when there is no such exit. Only a departure carrying an error from a release calls `afterRelease(verified, scope, edge)`. It takes the original edge if present and otherwise looks up the released edge of the same operation.

`Facts<K,V>` stores values by key id and remembers the previous presence and value of each change. A mark is a position in the undo log. A fork retains the changes of one path and restores the starting mark for the other. Joining visits changed keys, using the incoming value on an unchanged arm. A missing value is different from a dead path. A join with no continuing predecessor stays dead. Initialization intersects the ready sets of continuing paths. Liveness and effects take the union. Each rule supplies its merge including the case of a missing value on one side. Exits retain their destination and their facts separately. On scope exit forget local keys only. A round joins the entry with the continuing back edges and repeats only on change. A break contributes to the exit and never to the next round. Work is charged on every visit, findings only on settled paths.

`Forward<S,R>` and `Backward<S,R>` borrow a concrete rule and its `Slots<S>`. The caller creates the initial state and storage. The driver uses slot identities, never an owned unconstrained state. The rule supplies transfer on a normal event, transfer on a failure and the merge of two values of the same key. The driver collects paths using the same facts implementation as typing. Backward traversal takes successors from the same structured control decisions. It solves requirements before an operation by removing definitions and adding uses. Initialization starts with the input slots ready. A write installs a slot. A read needs an installation on every continuing predecessor. A new execution of a lexical declaration starts without the previous iteration's installation.

Effects start with the operations that can fail by themselves. A queue of dependent callers propagates newly established failure through calls. An unreachable operation does not contribute an effect. A call with declared bottom result cannot supply a normal continuation. A source function with a value result must not reach the end without returning. For each operation record failure, normal completion and the facts from 00. A failing operation, a targeted leave and a normal end each name their own way out of every scope crossed. Releases due solely to cleanup enter with the ownership rules of part 3.

## 5. Rules and evidence

The R numbers locate the comparison cases. Rules that have a later extension are listed here for their scalar cases.

| Rules | Decision | Evidence |
| --- | --- | --- |
| R185–189, R200, R203–205 | Flow and LOOP01 | Zero iterations, one-sided return, nested continue, step and break, infinite loop, invalid jump |
| R192–193, R195–196, R198 | BODY01–03 | Missing value, wrong return, both conditional arms, void equality, invalid Boolean context, unreachable arm |
| R209–211, R303 | LOCAL01–03, BODY02 | Read during initialization, uninitialized declaration, immutable write, assignment on one or both branches |
| R225–232, R234–235 | NUM01–04, BODY02–03, CALL03 | Signed minima, one past each boundary, fractional defaults, grouped literals, policy placement, checked overflow, conversion, shift width |
| R237–240, R251 | CALL01–03 and SIG03 | Noncallable, extra type or value input, wrong argument, parameter site, renamed direct target |
| R286, R291, R293–294 | Evaluation order and observations | Single evaluation of each operand, skipped divide by zero, read before a later write, selected parameter and callee |
| R388, R431–438 | ENTRY01–05 and publication | Missing, private, duplicate, generic, wrong signature, recursive pair, multiple roots, bad unused function, all four outcomes |

Use hand-built bodies to check control, fork and undo, normal and failing edges, definite reads, liveness, slots and origins. Check a long flat expression and a deep structured one on the bounded host stack. Exercise exact work and instance limits. Compare source diagnostics and positions to the reference outside the compiler. Run both a library and an application through the published frontend entry, the real JavaScript entry, module loading and execution. Verify the library's result, the application's exit, faults and the files included. Stage checks alone cannot close this part.

## 6. Open questions

None. Generic choices, ownership and narrowing extend these same stages in the following parts.
