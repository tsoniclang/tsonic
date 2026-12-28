# 0. Building and reading the checked program

[Part 0](checked-program.md) defines every published row and its meaning. This chapter assigns implementation responsibilities, including [release verification](releases.md), and defines optional views. A view cannot introduce an operation, owner, exemption or execution path.

## Files

| File | Owns | Excludes |
| --- | --- | --- |
| core/storage/run | `Run<Row>` describes a range of identities in a pool | storage of the list |
| core/storage/pool | `Pool` stores lists of identities of any row type | meaning of a row |
| core/storage/marks | `ScopeMark`, `LoopMark`: identities of scopes and loops | |
| core/storage/key | `InstanceKey`, `ClosureKey`, `DeliveryKey`, `ExternalKey`, `ModuleConstantKey`: what a body refers to outside itself | what they stand for, which is in `Program` |
| core/storage/constant | Constant and component storage, including sparse changes and callable identities | evaluating a constant |
| core/storage/origin | Syntax site and role, with the source expression for a pattern bound, projected to module offsets at publication | diagnostics |
| core/storage/slot | `Slot`, `SlotRole`, `SlotName` | releases |
| core/storage/place | `Place`, the union `Step`, `Operand`, `Taken` | whether an access is allowed |
| core/operations/transfer | Transfer, copy, lending, replacement and address stability | |
| core/operations/compute | Scalar, membership and bound operations, including symbolic computation in a template | scalar rules in types |
| core/operations/build | Value construction, unpacking, widening and compile-time syntax | native layout |
| core/operations/call | Calls and selected targets, including unresolved template calls | selection |
| core/operations/control | Structured control, suspension and traversal | |
| core/operations/operation | the union `Operation` and its row with the origin | which operation can fail: [part 8](../08-failure.md#2-which-operations-can-fail) |
| core/storage/block | `Block`: operations in order | |
| core/bodies/body | `BodyRows`, which lowering fills, and `Body`, which owns them afterwards | facts found by verify |
| core/bodies/builder | helpers of lowering that write common rows | |
| core/bodies/fillers | which slot the operation in hand fills, the one operation that fills a slot, the origin of a whole function value, the place that a temporary has lent, the implicit copy lent to a call, which loans [wait](../details/03-loans.md#a-loan-that-waits), and the places whose loans begin at an operation | what follows from it |
| core/bodies/inputs | Single visit of the operands of an operation, including address inputs | access rights |
| core/bodies/uses | Ordered uses of operations and cleanup actions from their operands and destinations | support and duration |
| core/bodies/element-uses | the one access that directly follows its bound, for a target that joins both | how a target writes it |
| core/bodies/walk | Execution order, the blocks of an operation and whether a body can wait in it. Each block occurrence carries its zero-based ordinal among the written children of its owner, including empty siblings. The root has ordinal zero. | |
| core/bodies/edge | `Edge { operation, way }` | |
| core/bodies/ways | `Ways` of a template, block ids, reasons, results and proofs shared by checked routes | finding it |
| core/bodies/release | Mutually dependent departure rows including `Start`, `Action`, `Release`, `Route`, `ScopeExit`, `Flag`, `Frame` and its supports | computing them |
| core/bodies/verified | Checked body and evidence, including the tables and queries for contextual starts and per-action answers | proving them |
| core/storage/signature | `CallSignature`, `Input`, `Definition` | |
| core/bodies/function | `Instance`, `Application`, `Closure`, `BodyForm` | templates |
| core/storage/layout | `ClassLayout`, `ClassForm`, `RecordLayout`, `InterfaceLayout`, `Requirement`, `Field`, `Cleanup` and its parts | sizes and representation |
| core/storage/delivery | `Delivery` | choosing a function for a slot |
| program/rows/boundary | `External`, `ModuleConstant`, `Entry`, `ExportedAlias`, `Module`, `Site` | loading an implementation |
| program/reads/nesting | Placement and source permissions at a use for either read strategy | deciding the native form |
| program/reads/slot-access | Use occurrences, dependencies, required storage and dead silent results | choosing a native representation |
| program/reads/read-rule | Read timing parameter for the placement view | a second permission |
| program/reads/late-reads | Dependency checks for late observation inside that view | a second query |
| program/rows/body-list | `BodyList`, one number for each instance and closure, and `SlotSpace`, one number for each slot of each body | |
| program/rows/order | all operations of a body in the order of the source | execution order and the blocks of an operation, which are in `core/bodies/walk` |
| program/rows/outline | `Outline`: the blocks of a body as a tree. Index starts with flag changes for the control queries of part 24 | |
| program/rows/function-source | Resolve a whole function origin against program constants for both [thread transfers](../09-concurrency.md#6-threads) and [kernel inputs](../25-kernels.md) | Permission to run the function |
| program/rows/operands | the constants that one operation reads | the slots, which are in `core/bodies/inputs` |
| program/loans/nodes | `LoanNodes`: one number for everything in a program that is lent or holds a loan | |
| program/loans/place | the loan at which a place begins, and the loan that a place holds | |
| program/loans/table | `LoanEdge`, and the edges and uses while they are collected | |
| program/loans/scan | reading the operations, function types, interfaces and releases of a program for the edges and uses | |
| program/loans/flow | `LoanFlow`: where each loan of a program comes from and goes to, and what is done through it | whether a target needs an address |
| program/loans/sources | `LoanSources`: what the loans of one body refer to, and the last use of each slot | the order of the operations |
| program/types/type-contents | `TypeContents`: what a value of a closed type contains, and the groups of types that contain each other | |
| program/types/type-text | the text of a type and of an instance of a program for people | how a type is written: `types/relations/type-text` |
| program/rows/program | `ProgramRows`, which are filled once, and `Program`, which supplies closed layout facts to the type store and takes ownership of the rows. `findRuntime(instance, module, name)` looks up one installed function in those rows. Repeated paths to the same instance agree. Absence and distinct answers give null. | Checking a driver or broker signature |

## Intermediate forms

These forms belong to compilation and proof. Close a concrete application before publication. Preserve source-specific checks and diagnostics there. Only the resulting executable rows enter the checked program.

### Terms and projections

A `StaticConstant(type, term)` belongs only to a template. The type is the domain of the operand, for example `uint32`. The term is the interned static argument, for example the binder `N` in `int32[N]`. A proof of an open body has no bits for it. It supplies no known index or truth value. Before a closed body enters verification, relocation projects the term and replaces the constant with a `ScalarConstant` of that domain. A remaining open term is an internal error.

An `OpenNumber(type, whole, small, single, double)` belongs only to a template as well. It is a written number whose type is a parameter with numeric types as its bound. It holds the bits for each kind of member: the two's complement in 64 bits for the integers, and one direct rounding per floating format. `small` holds the `float16` bits in its high word and the `bfloat16` bits in its low word. A closed 16-bit scalar has the bits in the low word and a zero high word. Relocation takes those of the closed type and puts a `ScalarConstant` there. An open body knows nothing about its value.

SharedStep in a template can project a field of a parameter with a member position still absent. Resolve it to a concrete position for each possible union member. A symbolic Test can carry a shape. At closing supply the set of arms.

### Operations

| Operation | Fields and restrictions | Steps and ownership | Control and failure |
| --- | --- | --- | --- |
| `OpenCompute` | result, operation, left, right, fails. Template only. `OpenOperation` identifies the symbolic domain, operator, relation or conversion and policy. A unary form has no right input. | Read required operands in order. Apply the requirements of the symbolic operator, including possible failure to failed. Give its constrained result. At closing substitute the selected operation and repeat its checks. | template only. No unselected operator in a published body |
| `Quoted` | result, type, quotation. Only the compiler can evaluate a quotation. | Read quotation and give its syntax value. | next in evaluation only |

### Calls

| `Target` | Data |
| --- | --- |
| `RequirementTarget` | Head of the selected bound, receiver type, requirement declaration, method arguments and projected signature. This target exists only inside a proof. |
| `EvaluationTarget` | a compile-time request whose answer is not known in this body. Without the mark `made` it depends on open types, and only a template has it. With the mark it is a `code`, whose value is a function (part 23); a body that the compiler runs can have it too. |

The template table can hold a selected declaration applied to symbolic arguments. An instance substitutes those arguments and maps the id to the closed program table. An id in a published body always denotes a closed instance.

`RequirementTarget` and `EvaluationTarget` form the union `OpenTarget`. Instances replace them before publication. A body that the compiler runs keeps the place of a `code`, as an `EvaluationTarget` with the mark `made`, also if nothing in it is generic. If the evaluation reaches it, that is CODE03. Open types, holes and constants without a value do not occur in it either.

### Typing rules

| Constant | Inputs taken at call entry | Work in order after entry | Failure or special control |
| --- | --- | --- | --- |
| `builtHalves` | read source, own at | Use Split with read access. | typing only. Split owns range failure |
| `builtHalvesToChange` | edit source, own at | Use Split with change access. | typing only. Split owns range failure |
| `builtHas` | read collection, read key | Use Find without mandatory presence and Found. | typing only |
| `builtLook` | read map, read key | Use Find and, if present, Borrow of the entry. Otherwise give null. | typing only |

### Evidence kept during compilation

Keep explicit and implicit source permissions until checking the selected copy and recording its origin. Check the active alternatives at each projection before discarding symbolic shapes. Keep a syntax identity for diagnostic sites. At publication use the slot type and actual place type, the checked conversion, the replacement answer for that start and the selected item of an Advance. Only the declared rows and checked evidence cross the boundary.

## Requested views of the checked rows

These queries read the program without changing it. A writer can ask for a view to suit its native evaluation strategy. The view never determines program meaning.

### Placement at one use

Request `nesting(verified, reads)` once for a body. Ordered reads operands left to right. Late permits each read up to its use by the operation. Use Late also for mixed evaluation.

    Reads = Ordered | Late
    Site = (operation: OperationId, order: uint32)
    At = (producer: OperationId, here: boolean, original: Original?)
    Original = (copy: OperationId, place: PlaceId, via: Run<OperationId>)
    nesting(verified, reads).at(site: Site) → At?

A site identifies an ordered use, including the handoff at a returning Leave. That row and its pending result stay. A writer visiting definitions can index the same links in reverse. Null grants neither permission. Require a whole definition and sole use in the same block and round. Count occurrences, including path dependencies, two inputs of one operation, actions and suspension. Validate each grant in every applicable context.

**Placement.** With here evaluate the producer once at this input. Otherwise evaluate it at its original position. Nest only a consecutive suffix in operand order. If a nested operand needs a name, save its preceding siblings first. For a Choose group both nested arms ending in a store to the same temporary. Group the tail of a Scope only on plain exits. Keep earlier statements, the actual branch and all lifetime boundaries. Follow whole stores, transfers and conversions at their original modes.

Check every affected read at its selected time, including earlier operands. Preserve the place, path, contents, active arm and all rights through possible writes, aliases, callbacks, old ends and moved owners. Do not cross a suspension or a required address, change effect order, or lose an intervening cleanup. In `use(name + suffix, fail())` account for the first text if the second input fails. Forming an address alone can wait if the owner and indices are already saved, the address is stable and infallible and the right stays valid. Giving a first store's name to its producer at definition requires matching mode and type, no occupant or independent use and identical exits.

**Source.** Independently, original permits the indicated place at the final read in place of an implicit Copy. Follow the ordered forwarding operations in via through unnamed widenings and a read loan to a read input. For a sole nonescaping Compare or Test allow whole same-type immutable bindings and implicit copies with plain ends and no observable claim. Prove each omitted copy separately. Explicit copies, copies containing loans and choice results stay. Retain all checks and conversions. A copy never becomes a move.

Prove unchanged observation, support and compatible simultaneous uses through the full call or the last observation specified by until, including effects on failure. Never extend a borrow through retention, a changed place or an invalidated path. If any proof is absent keep the value. Preserve every physical end of an acquired claim. Neither permission implies the other.

For an input, distinguish the right used to read from a loan carried by the copy. The placement query must recognize a field read covered by the incoming right, even on a receiver lent for change, when the checks above hold. Reading a sibling leaves that right intact. Following a borrowed field also requires read support for the referent. If the read would depend on extending a local reborrow, keep the copy.

The same incoming right covers the payload of a proven active arm. In `if (is<A>(x)) return equal(a, x);` use the payload for the read of x while that arm and its backing stay unchanged. Keep the copy if a later operand can replace the union. Never repeat the test.

Distinguish the destination of a loan from its backing. Filling another slot with a read loan or taking that loan from the slot to pass it to a reader changes the slot alone. Neither transfer changes the referent. For `unit(this.source, this.index())` a read of this by index is compatible with the field read. Check the intervening call and its effects separately. A change through any alias, or a result that would keep the field borrowed beyond the proof, still requires the snapshot.

Check the interval from the copy through the last observation, including the consuming call. A change loan that has ended before the copy or begins only after the call does not prevent a read. Thus `see(p)` before `p.x += 1` in a loop and the second input of `two(new P(change(p)), p)` use p directly. Check each call in the interval against its checked uses, including the receiver, loans carried by arguments and their backing chains. Keep the snapshot if the call can change the source or a selector, including through a callback. In `both(p, p)` with a second parameter for change and in `after(p, change(p))` the first input still needs its copy.

For an element protected by the incoming read right, prove stability using the saved index and its checked container. Keep the index evaluation and the bounds check in their original order. In `read(xs[index(j)], shift(j))` changing j after saving the index does not prevent using the original element. If a later operand can resize xs or replace the element, keep the copy.

**Unused results.** `spares(operation)` permits omission of a silent, infallible Test, Not or read Borrow only if no operation, action or frame needs it except other omitted operations. Preserve ids, operand evaluation, bounds checks, calls and ends.

### Order, selection and support

**Published body forms.** `Instance.form` and `Closure.form` record whether the body waits or yields. Only a constructor names its construction slot. A synchronous `@finish` method has `terminalForm` with neither wait nor yield and no construction slot. Its owned receiver is input zero. Every other ordinary method has `ordinaryForm` even when it takes the same receiver by ownership. Closures have no terminal duty. Use the resolved finish decorator for [the terminal receiver rule](../03-ownership.md) in checking and publication. Replay needs this distinction because only the terminal method discharges the receiver by ending its fields. A missing whole end cannot prove that the method is terminal.

**Numbers and order.** `BodyList` gives instances and closures one number, and `SlotSpace` gives each slot of each body one. The result slots of a body share the number of its result. `Outline` numbers the blocks of a body: the root is 0, and a block has a larger number than the one around it. `written(rows, root)` lists the operations in the order of the source.

**Selection and links.** Store the project’s library root module ids in `ProgramRows` before discovering entries and aliases. An application has no library roots. Use this membership even for a root whose exports supply no entries or aliases. `select(program, choices)` in [part 24](../24-native-targets.md#2-selection) supplies demand for instances, closures, constants and external applications. Code rows identify the body at its defining home. Link rows preserve cross-module uses. Follow calls, function values, interface implementations, module constants and ends. Each owned outward result creates end demand from its exporting root. A borrowed result transfers no ownership. Include ends of elements discarded by built-in calls, even without a separate collection end.

**Grouping by module.** A writer groups the selected functions and module constants by defining module. It can include another module for an export or a struct. Keep module and member order from the program. The writer chooses how to write constructors, closures, names and files. Grouping reads demand without discovering dependencies again.

**Contents of a type.** The TypeContents of the selection answers for each closed type whether a value has loans for reading, loans for change, functions and interface values. A loan counts also if it is inside of what another loan, a `Weak` or a `Guard` refers to, because a target may have to write its origin into the type. Functions and interface values count if the value owns them. `group(type)` is the group of types that contain each other by ownership, or null. A `Weak` and a loan do not own. A field leads back to its class if the type of the field has the same group. Part 24 labels these edges once. The two loan marks can follow non-owning references for dependency only. Actual access requires a live support. Only owned edges propagate explicit Finish and component ends.

**Loans of a program.** `LoanFlow(program, bodies)` is a graph for the whole program. It answers where a loan can come from and what can be done through it, so that a backend can choose how it passes the loan. All bodies that one call can reach have one answer, because the caller cannot know which of them runs.

A node is one of these. An owned slot or field stands for the place itself, and one that holds a loan for that loan.

| Node | |
| --- | --- |
| `slot(body, slot)` | by the numbers of `SlotSpace`, so the result slots of a body share one |
| `field(id)` | one for a field in all objects of its closed class |
| `constant(id)` | a module constant |
| `functionInput(type, n)`, `functionResult(type)` | of each function type. They are joined in both directions with those of each function that becomes a value of the type. |
| `member(seen, m, n)` | the inputs and the result of a function of an interface, joined with those of each implementation |
| `view(seen)` | what a value of the interface shows |
| `guard(type)` | the loan of the mutex in a guard |
| `released(type)` | the loan graph node for a value while its end runs |
| `outside` | everything that external code gets or gives |

An edge goes from a loan to what comes from it. It says three things.

`same` says that the edge gives on the very same loan: what a program does through the loan at the end, it does to what the loan at the beginning refers to, as a whole. Without `same` a new loan begins at the edge, of the place or of a part. Then a write to the whole of the new loan is only a change of a part of the old one.

`place` is the place that a `Borrow` or the plan of a release in a body lends: the body, the place, and `steps`, the number of the last steps of the place that belong to the edge. Count from the origin node of the loan. A `TargetStep` reaches the referent that the node already denotes, so count only the steps after it. A guard node denotes the loan of the mutex, so count the guard payload step itself and the steps after it. Use the last such starting point in the place. With neither, count all steps. Such an edge is never `same`, also if the place is a whole variable, because the loan begins there.

An edge without a place comes from an operation that names no place. It is `same`, or it leads to a part:

| What makes the edge | From | To | |
| --- | --- | --- | --- |
| a call | what the caller gives | the input of the function, of the function type, of the function of the interface, or `outside` | `same` |
| a call | the result of the function | the slot with the result | `same` |
| `Widen` of a loan | the loan | the slot with the result | `same` |
| `Copy`, `Move`, `Write` of a loan | the slot or the field with the loan | the next one | `same` |
| `ClosureBuild` | what is captured by loan | the capture | `same` |
| `InterfaceBuild` with a loan | the loan | the slot with the result | `same` |
| `InterfaceBuild` with a loan | the slot with the result | `view` | `same` |
| a function that is a value; a class behind an interface | its inputs and its result | those of the type or of the interface | `same`, in both directions |
| a class behind an interface | `view` | the receiver of each function | `same` |
| `lock` | the mutex | `guard` | `same` |
| a collection call that releases elements | the collection | `released` of the collection type | `same`, once at the call. Its `EndRemaining(Range)` performs this disposal and introduces no second loan. |
| `EndRemaining(Whole)` or `Lose` of an owned value | the source or pending result slot | `released` of its type | a part |
| the hook of a type | `released` | the receiver of the hook | `same` |
| an operation that lends an element, an entry or a slice | the list, the array, the map or the slice | the slot with the result | a part |
| `Split` | the whole | each half | a part |
| a release | `released` of the whole | `released` of a field, of the elements, of an arm or of the content | a part |
| a release of a function value | the capture that owns its value | `released` of its type | a part |
| a release of a value of an interface | `released` of the interface | `released` of the class | a part |

A function value can also come from outside or go to an outside caller. For every closed function type that crosses in either direction according to [part 24](../24-native-targets.md), join its inputs and result with `outside` in both directions, once per type. This includes a function in another value and the inputs and result of a function that crosses. Every backend uses these nodes. Neither caller can know which body a value of this type will name. A type used only inside the program keeps just its local connections.

A call through an interface can reach an implementation from outside. When there is no delivery in the program, its member inputs and result use `outside`. With a delivery, a missing member is an internal error. If `Outside.gives` also holds for the interface, a loan passed as an argument can go to both destinations and a borrowed result has both sources. The receiver is the object of the interface value.

For each operation, check the edges just added for its own result slot or slots, including both halves of a split. Each loan result must have an incoming edge from this operation or start directly at a constant or an absent value. `Pin` only holds a place stable. An earlier edge to the same slot cannot satisfy this check. A missing edge is an internal compiler error. Inputs, fields, interface views and the shared result node of a body are outside this check.

For each operation project checked origin, access, capture, retention and result facts into storage demand. The operations below need no additional direct loan edge for the stated reasons. Check this list against the operation vocabulary.

| Operations | Why there is no edge |
| --- | --- |
| `Pin`, `Unpin` | Holding a place stable gives no access to it. |
| `Arithmetic`, `Unary`, `Not`, `Convert`, `OpenCompute`, `Bound`, `Test`, `Find` | A computed value, check or entry index carries no loan. Open operations end at instantiation. |
| `Compare` | The result is a truth value. Identity marks both places as compared. |
| `Begin`, `Complete`, `ArrayBuild`, `ArrayFill`, `Unpack`, `UnpackList` | These make or divide owners. A loan inside an owned part keeps the node of its field, capture or interface view. A field written by loan has its own `Write`. |
| `Join`, `Quoted` | Joining makes a text. Quotations are for evaluation only. |
| `Widen` of an owner or a written absence | There is no source loan. A loan for change requires the exact storage type and cannot be widened. |
| `Scope`, `Choose`, `Loop`, `Protect`, `Leave`, `Start` | Control carries no loan. Each nested operation is scanned separately. The write to a result slot already reaches the result of its body. |
| `Await`, `Yield`, `Advance` | The task result and sequence items are owners. Loans inside them keep their own nodes as for other owners. Suspension and handover are checked by the verifier. |
| `Background` | The task is handed to the thread. Its contained dependencies and thread obligations have already been checked. There is no new borrowed result. |

`InterfaceBuild` with a value that is no loan makes no edge, because nothing is lent: the value of the interface has its object itself from then on. `owned(view)` says that there is at least one such value. A borrowed object reaches the view through the result slot of its own `InterfaceBuild` so the origin of that slot is available to later operations. A `view` is one node for all values of its interface and can have both: in `send(d, p); const other: Pick = new Reader();` the first value of `Pick` is a loan of `d`, and the second has its object itself. So a backend that asks what a view can show takes what the edges say and what `owned` says together, and never one instead of the other. A function of the interface gets the object in both cases as one that is lent.

`crosses` is true if the edge goes into another object: a field of a `@reference` object, an element of a list, a value of a map, or the value in a `Shared` or in a guard. A field, an element of an array, an element of a slice and an arm stay in the same object. The part of a list or a map crosses, that of an array or a slice does not. An edge that is `same` never crosses. A target that stores an array apart from its owner adds its own edges to those that cross.

`towardsOrigins(marks, stops)` spreads marks from each use to its origins. It skips an edge marked in `stops`. `crossings()` is the usual start for `stops`. The loan test follows the outgoing edges of a node to compare the set of uses with the inverse of the origin relation.

| Question about a node | True if somewhere |
| --- | --- |
| `replaced` | a write, or a move out, concerns everything that the loan refers to. An arm counts as everything. |
| `changed` | it concerns a part, or an operation of a list changes the list |
| `compared` | it is compared with another object for identity |
| `owned` | a value of the interface has its object itself and does not lend it. Only a `view` has this mark. It says nothing about the other values of the interface, which can come from edges. |

Each of them is about this node only. A backend marks the nodes for which one holds and goes towards the origins. The functions that a library exports get loans from callers that the graph does not know. They are in `rows.entries`, and a backend marks their inputs itself.

Shared publishes checked connections and the derived demand for selected uses. A target may choose keys, addresses, captures and storage classes. It cannot reconstruct a missing origin or grant an additional right.

**Loans of a body.** `LoanSources(program, contents, code)` answers for one body:
- `of(slot)` lists the slots to which a loan in the slot can refer. An input or a capture that holds a loan stands for what the caller has lent.
- `lastUses(code, outline)` gives for each slot one more than the position, in the block of its scope, of the last operation that uses the slot or a loan of it. Zero says that there is none. A number above the size of the block says that the slot is needed until its scope ends. A release of a slot that holds a loan counts as a use at the end of the scope of that slot, except if it is plain.
- `lastOperations(code, outline)` gives one more than the identity of a single last operation, or zero if it cannot name one. Use the same slots and loans as for `lastUses`. Compare uses in written order, including uses in the same statement. If original supplies a place, count its use through the final observation, including the end of the reading call. Use the placement link including its forwarding path. A use in a scope or an arm of a choice can be last. A loop can repeat an earlier use and a protected region can leave by a different way. Give no answer if either is between the operation and the scope of the slot, if a use is outside the scope or if a non-plain release of any of these slots must be counted. With uses in both arms of a choice, only the last in written order can be named. The answer gives no permission to move a borrowed value or to omit a release.

For layout, take the union of possible connections over selected uses. Include writes, captures, retained inputs and indirect calls, using each closed contract. This projection may overestimate physical connections. Never infer simultaneous permission, lifetime validity or lack of retention from this union. Track the backing of a mutable aggregate through each compatible alias.

A local source query and a whole-selection demand query are projections of the same checked links. A last-use permission is optional. The target still proves the native realization preserves value, identity and order.

**Two loans of one call are separate.** No answer is needed: verify has proved for every body in the program that nothing overlaps a loan for change while a call uses it, neither another input of the call nor anything the inputs refer to. A backend relies on it for two inputs of one call. It does not rely on it for two operations of which it changes the order.

**Text for people.** `textOfInstance` gives `combine<int32, Point>` or `Box<string>.get`, and `textOfType` the text of a type. An argument that is a type constructor has the name with which it is declared: `probe<Box, boolean, 3>`, or `Fixed` for an alias that fixes some of the arguments. `ProgramRows` keeps the name of every class, interface and alias that a closed type names, also if nothing has a value of it, and of every class with a constant. A text has at most 64 types and then `…`. It identifies nothing: two classes of different modules can have the same text.

### Storage and activation at particular uses

`program/targets/control/storage` answers three questions for every writer. These are queries on the existing body and evidence. A missing proof leaves the ordinary representation available. No extra acceptance rule follows.

* `wholeBacking(code, use)` returns the backing place of a borrowed slot use with one direct grant of a whole owned slot of the delivered type. Require the original borrow to name that same whole slot. A widening preserves a loan but does not allocate a union around a borrowed member. In particular, a loan of `A` given as `A | int32` has no such backing. A projection, a chain with a parent or an ambiguous origin gives no proof.
* `stableArm(code, block, first, last)` answers whether consecutive accesses in one straight stretch of a block can share the choice of arm of an owned union slot. Positions are in execution order. Require matching leading arm steps of the same root. Between the reads, loans or field writes allow only operations known to leave that tag in place, including direct writes inside the arm. Enter a single-operation statement scope only if its exit has no work. The one `Install` of that same field write is the store itself. Never pass an end or another action on the way to the store. Stop at a whole write, move, indirect mutation, possible intervening cleanup, control transfer or unknown effect. This proves the tag only. Read the contents afresh and respect every right, failure and end.
* `jointActivation(code, fillers, call, left, right)` tests two different input positions at a reached call. Both must directly consume distinct waiting mutable loan temporaries of this body. Require a direct place in owned storage, with no step through a previously saved loan. A fresh reborrow of a saved loan cannot stand for activation of the original grant. Their activation is at that call under [the waiting rule](../details/03-loans.md#a-loan-that-waits). Preserve both address evaluations and checks, each grant and every end. There is no permission to move an earlier grant, join the lifetimes of saved loans or keep a reference beyond its checked extent.

Test direct whole storage against a borrowed member widened to a union, repeated field changes against replacement of the whole union, and two waiting arguments against separately saved loans. Include absent and repeated inputs.

### What only a native target asks

Who reaches the loop of the thread or a constant that is made once, what can lie in the frame of its function, which owners can reach another thread, and the other questions of .NET and Mojo have their answers in [part 24](../24-native-targets.md).

**Start and end of a program.** For uncaught errors use the [results in part 0](checked-program.md#results). The [entry and task rules](checked-program.md#where-targets-may-differ) determine how long the platform runs.

## What each stage uses

| Stage | Writes | Reads |
| --- | --- | --- |
| lowering | `Body` through the builder | typed bodies |
| verify | `Verified` | `Body`, `core/bodies/walk`, signatures |
| instances | a new `Body` with closed types | `Verified` of a template |
| evaluate | values | `Verified`, `core/bodies/walk` |
| program | `Program` | all of the above |
| backend | its own tree | `Program` only |

## Tests

1. A test client writes bodies by hand through the builder. Lowering is not needed for it. Verify is tested with the smallest body for each rule, and a backend with the smallest body for each operation.
2. Independently corrupt each class of evidence in the [publication obligations](checked-program.md#well-formedness). Include an invalid step, a mismatched version, an impossible arrival, a missing empty boundary and a failing end with the wrong suffix. For P4 and P8 change the closed body before verification. For the other checks change the closed tables before delivery. Publication must reject each mutation.

   A test constructs the expected order and destinations independently of the implementation. Test-only comparisons never authorize publication.
3. Compare bodies in the [executable subset](checked-program.md#execution) against independent expectations both in the evaluator and as emitted JavaScript. Use native tests for the remaining obligations.

See the [release cases](releases.md#independent-tests) for independent expectations at suspension, loss and partial construction.
