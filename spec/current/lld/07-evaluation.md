# 7. Evaluation

[Design index](README.md) · [Compiler stages](../HLD.md) · [Core and Program](program/checked-program.md) · [Rules of required evaluation](../GENERICS.md#mandatory-evaluation)

This file describes the interpreter: it runs one closed, verified body and gives a constant or the reason why there is none. Section 12 describes the driver around it: constants, fragments and the order of requests.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| evaluate/state/account | `Account`: steps, frames and bytes, used and allowed | diagnostics |
| evaluate/state/value | the unions `Value` and `Location`, `Cell` | storage |
| evaluate/state/source | the interface `Source`: what the interpreter reads about the program. The interface `ConstantRows`: where constants go. | making an instance |
| evaluate/state/entries | the numbers of keys, and where the entry with a key is | the values of the entries |
| evaluate/state/memory | objects, their cells, filled arrays, objects that grow | meaning of a type |
| evaluate/state/outcome | the union `Outcome`, `Trail` | |
| evaluate/state/frame | `Frame`: one running body with its slots and the ownership of captures | control |
| evaluate/state/constants | constant to value, copy of a value, zero value of a type | |
| evaluate/control/result | the result of an evaluation as constants | |
| evaluate/state/flags | for each body, which flags a start or action changes and which flags belong to a scope. The flags of the running bodies. | |
| evaluate/state/activity | the unions `Activity` and `Detached`, `Departure` | |
| evaluate/state/machine | `Machine`: what an evaluation keeps while it waits | running it |
| evaluate/state/location | the step from a place to its location, and reading and writing there; the inputs and the result of a call | |
| evaluate/operations/transfer | `Move`, `Copy`, `Borrow`, `Write`, `replace value` | releases |
| evaluate/operations/compute | `Arithmetic` to `Test`, and `Find` | arithmetic itself, which is in `types` |
| evaluate/operations/storage | Block identity, slot transitions, overlapping moves and the handoff to element release | defining release order |
| evaluate/operations/interior | Access to the element of an UnsafeCell, including transfer on opening | proving exclusion |
| evaluate/operations/atomics | Execute an admitted Word action and preserve the previous value | choosing the order or width |
| evaluate/operations/lists | the operations of a list, and the release of its elements one by one | releasing one element |
| evaluate/operations/maps | the operations of a map, a set and an entry | releasing one value |
| evaluate/operations/digits | a number as text, with the fewest digits at the selected precision, including the distinct 16-bit formats. Scale the value into its own decimal decade before testing the nearest shorter candidates, also when the rounding interval contains the next power of ten | texts of other values |
| evaluate/operations/letter-rows | which letters change, and what decides about the last `Σ` of a word, for Unicode 17.0. `scripts/letters.mjs` writes this file. | |
| evaluate/operations/letters | a text in upper or lower case | which letters change |
| evaluate/operations/texts | the operations of a text and a position, and joining | how a number is written |
| evaluate/operations/build | `Begin` to `Widen` | |
| evaluate/control/call | targets, entering and leaving a frame | |
| evaluate/control/release | release steps, hooks and parts | deciding what is released |
| evaluate/control/control | blocks, scopes, loops, protected regions, and a departure on its way | |
| evaluate/control/run | the loop, what an operation needs, the result | |

Within the interpreter a file imports only files above it. Three files have their entries in other chapters. In this order, `evaluate/operations/describe` ([part 22](22-ast.md)) comes after `texts` and before `build`. `evaluate/operations/parts` ([part 20](20-records-and-patterns.md)) comes after `lists` and before `run`. `evaluate/operations/computed` ([part 23](23-code.md)) reads a finished result after `describe`.

## 2. Position in the compiler

The interpreter reads `core`, `types` and `Source`. It knows no syntax, no spans, no reports and no driver.

    export interface Source {
        request(): borrow<Verified, this>;                        // the body to evaluate
        // Whether the body is the operand of a request. A test around it did not run.
        operand(): boolean;
        ready(instance: InstanceId): boolean;
        instance(id: InstanceId): borrow<Instance, this>;
        closure(id: ClosureId): borrow<Closure, this>;
        constant(id: ModuleConstantId): ConstantId | null;        // null: not evaluated yet
        value(id: ConstantId): Constant;
        fieldsOf(type: TypeId): Run<Field> | null;                // null: neither a class nor a record
        cleanup(type: TypeId): Cleanup | null;
        delivery(id: DeliveryId): Delivery;
        field(run: Run<Field>, position: uint32): Field;
        part(run: Run<CleanupPart>, position: uint32): CleanupPart;
        component(run: Run<Constant>, position: uint32): ConstantId;
        change(run: Run<ChangedElement>, position: uint32): ChangedElement;
        target(delivery: Delivery, position: uint32): InstanceId;
        className(type: TypeId): string;
        descriptions(): borrow<Descriptions, this>;               // what a call of `ast` can show, part 22
        quotations(): borrow<Quotations, this>;                   // the arrows of `ast` parameters, with closed types
        types(): borrow<Types, this>;
    }

`run(machine: mut<Machine>, source: Source, account: mut<Account>): Outcome` runs until it has a result or needs something:

| Outcome | Meaning | The driver |
| --- | --- | --- |
| `Produced(value: Cell, type)` | the body returned | makes a constant, section 6 |
| `NeededInstance(id)`, `NeededConstant(id)` | a call or a read has reached something that is not ready. The machine stays as it is before this operation, and nothing is charged for it. | supplies the constant and resumes, or reports CONST02 on re-entry. A missing instance is a compiler error here. A test client can supply either row and resume |
| `Prohibited(trail, made, member)` | an operation that may not run in the compiler. `made` says that it came to a `code`. `member` is set if the operand of a request reads a union as a member that it does not hold: it names the one that it holds. | CONST03, or CODE03 for a `code` |
| `Escaped(fault, text, trail)` | an error left the body. `fault` is one of the faults of `types/domains/operators`, or `faultThrow`. `text` is the message of the error that escaped. | CONST04 |
| `Refused(shortage, trail)` | the account does not have enough. The `Shortage` names the resource, what was in use and what was asked for. | a limit |

So the interpreter calls nobody. A request inside a request is a second machine, and the driver has the list of machines that wait. No recursion of the host is involved, and no loan into the program is kept while the program grows.

A `trail` is a list of origins: the operation, then the calls that led to it, from the inside out. The driver finds the spans. A trail also names the instance of its operation, for an arrow the one that the arrow is a part of. It is null for the body of the request. A hook is called by the operation whose edge releases the value.

## 3. Values and storage

    type Value = Scalar | TextValue | PatternValue | PositionValue | EntryValue | ObjectId | FunctionValue | ShownValue | ErrorValue | Location;

    class Cell { value: Value | null; arm: TypeId | null; }

| Value | Contents |
| --- | --- |
| `Scalar` | number, truth value, index, absence |
| `TextValue` | the text |
| `PatternValue` | the text of a pattern. No evaluation asks what it matches. |
| `PositionValue` | a text and the offset in it |
| `EntryValue` | the position of an entry in a map or a set, or none |
| `ObjectId` | a class or record object, an array, a list, a map or a set |
| `FunctionValue` | instance, closure or external function, and the environment object or null |
| `ShownValue` | an interface value: delivery, the location of the object, and whether it owns the object |
| `ErrorValue` | the fault, its text, and the trail of the first time it was thrown, or null before that |
| `Location` | a loan |

A **cell** holds a value or is empty. If its type is a union, `arm` names the active arm. The value itself has no wrapper, so a loan of the payload is a loan of the same cell, and narrowing costs nothing. `Widen` sets the arm. If it converts from one union to another, the active arm must be one of the destination. Otherwise this is a fault of the compiler. For a loan this is the arm of what it refers to.

**Everything that can be lent is a cell of an object.** An object is a list of cells: the fields of a class, the elements of an array, the slots of a frame, the captures of a closure, or one cell for the object that an interface value owns. A `Location` is an object and a position. A module constant is not copied to be read. So `Location` is the union of
- `CellPlace(object, position)`,
- `ConstantPlace(constant)`, a part of a module constant,
- `ZeroPlace(type)`, an element of a module constant that is not listed because it is zero,
- `SlicePlace(whole, start, count)`, a part of the elements that one of the other three has.

`Widen` can work on a loan: a `Circle` that was lent is passed as `Circle | null`. Then the cell that holds the loan has the arm, and whoever follows the loan sees the referent with this arm. A cell that holds a location has no other use for its arm.

A test of the member at a `ZeroPlace` of union type sees the null member. This is the zero of a nullable union, including when the element has no row of its own. A constant or such a zero can be the target of a loan but cannot hold one.

An interface value that does not own its object is a loan already. `TargetStep` on it stays where it is, and a `Borrow` through it gives the same interface value again.

A place is resolved step by step:

| Step | Result |
| --- | --- |
| root slot | a cell of the frame, or of the environment for a capture |
| root module constant | its constant |
| `FieldStep`, `ElementStep` | the cell at the position in the object. In a constant take its component, changed element or implicit zero. Count from the start of a slice. |
| `SharedStep` | the object of the active arm: its cell at the position that `members` has for this arm |
| `ArmStep` | the active arm must belong to the requested type. Keep the same cell. For a constant narrowed to one arm, use its payload component. |
| `TargetStep` | the cell holds a location: that location. An interface value: the same cell. |

**Filled arrays.** An empty array needs no zero. For an array of arrays, allocate the outer cells and fill each inner array separately. For a nonempty array of scalar or nullable elements, `ArrayFill` makes an object with a length, one zero value and no cells. A cell is made when an element is written for the first time. Reading an element without a cell gives the zero value, also through a loan, because a location names the element and not its cell. The zero value is 0, `false`, or absence for a type that includes it. No other type has one. So an array of a million zeros costs as much as an empty one.

**Memory** is given back at once at the end of the evaluation. The number of bytes counts everything that was allocated, not what is in use, so a loop that allocates forever ends.

**Checks.** Taking or releasing an empty cell, writing to a wrong arm, or an operation that `verify` should have refused is an error of the compiler and throws. The interpreter is thereby a test of `verify`: each body that runs shows that its release lists fit its control.

## 4. Control

The machine has one list of activities. The last one is running.

| `Activity` | Waits for |
| --- | --- |
| `Steps(cursor)` | the next operation of a block. `Cursor` and what an operation contains come from `core/bodies/walk`. |
| `InScope(mark, body)` | the end of a scope. The root scope of a body is one too, although no `Scope` operation has its mark. Only a departure ends it. |
| `InChoice` | the end of the selected block |
| `InLoop(loop, part, cursor)` | the end of body or step. A traversal keeps its next position here, separately from the current item. |
| `InBody(protect)`, `InHandler(protect)` | the end of the body or the handler of a protected region. Each region has a scope. Only a present handler gives an `InHandler` |
| `InFinalizer(protect, waiting, departure, error)` | the current Waiting row and its actual pending value or error. Even a normal arrival has a resume route. |
| `Draining(departure, action, cursor, detached, error)` | the current checked action, the next remaining part of a range and the last escaping error. Null action means delivery to the route destination. |
| `Selected(then)` | the common suffix of a Select. Remove it on failure because the failure route already includes that suffix. |
| `Discarding(location, type, position)` | the hook, then the parts of one value |
| `Elements(object, type, left)`, `Captures(environment, closure, left)` | the elements of an array, or what a closure owns, the last one first |
| `Calling(result)` | the end of a called body |
| `Hooked` | the end of a hook |
| `Requested` | the end of the body that is evaluated |

Every block leaves by a checked departure, including the empty block. Enter the completed edge of an enclosing operation only on its Completed destination. The root scope can end only by a departure to its caller. The requested body has the evaluator as its caller.

A detached operand stays with the departure while its actions run. For a Write, Held retains the computed destination, the incoming cell and the selected old parts if occupied. For a shortened collection, Shrinking retains the detached interval. For a map hit, Installing retains the entry location, incoming cell and old element type. Nested calls keep these operands with the interrupted action.

**A departure** is `Departure { start: StartId, route: RouteId }`. Get the route from the checked answer for this start. Hold actual values in frame slots. The machine executes the work and transfers to the supplied destination, leaving only the recorded scopes. The following activities implement that transfer.

| Activity | Effect |
| --- | --- |
| `InScope` | execute this start's interval of actions once |
| `InLoop` | dispatch LoopBody, LoopStep or AfterLoop only for the named loop |
| `InBody` | bind the error slot only for the selected Handler |
| `InBody`, `InHandler`, with a finalizer | for Finalizer save the waiting reason, its payload, parent and resume route |
| `InFinalizer` | on normal completion resume its saved route. On displacement use the indicated Lose at its boundary. A local handler leaves the outer waiting value alone. |
| `Hooked` | section 5 |
| `Calling` | a return puts the result into the slot of the call. An error leaves the call by its `failed` edge. |
| `Requested` | the outcome `Produced` or `Escaped` |

The only empty work is a Possible route with no first action or an empty interval within it. A missing answer or reaching an Impossible outcome is a compiler error. A failed action follows its exact failure route. For `try { return make(); } finally { fail(); }` never return the waiting value after failure.

**Flags.** Index the checked changes by Start or Action. Each frame keeps its own bits. At every scope entry, including a new loop round, initialize the scope flags to their start values. At each change point test all conditions against the preceding bits. Apply only the published changes, before entering an end. A ByFlag guard is a test. During replacement the old field ends but its arrival rank survives through Install (part 0 §5, Different field orders).

**Order.** An operation reads its operands when it runs. Inputs of a call are taken from left to right. The callee of a `ValueTarget` is read and not taken: a function value can be called again.

**Operations of the language.** The loop selects the family of the built-in target once and passes the target to the operation. Only the list family needs the collection type to select the implementation. On a map or set its `count`, `clear` and `reserve` belong to the map operations. A `replace` of a place belongs to transfer for every type, including a whole map or set. A list or map operation that starts releases takes the number of the operation from the loop.

A map removes only a live entry found by its key or selected during a clear. A filled array lists each changed position once. Sorting these positions compares distinct indices, since the two runs of a merge do not overlap.

**Inputs.** Taking a slot empties it once. A loan of a constant points into the constant rows. Taking an error for `throw`, a number, text, position, entry or key reads the value directly or through its loan. An error can need an allowance for the trail at its first throw. A split takes a loan of its source, including a constant, so only its position and bounds need checking. None of these inputs creates an object or needs an allocation allowance. Taking an owning input of a type with parts can require new objects for a constant. A copy from a place, including a copied element of a collection, reads the cell or makes the value of a constant and keeps the selected union member. A shortage while doing either stops the evaluation.

A callable constant denotes a declared function. A slot can also hold the loan of such a constant. A call reads either form without taking the function. Creating an error takes its text directly. The input of `ast(reference)` is in a slot, since the reference cannot leave its evaluation as a constant ([part 22](22-ast.md#7-where-an-ast-can-be)). Reading either input cannot fail for want of object storage. Making the nodes of the answer can still exhaust that allowance.

**`replace value`** gives the result the cell of the place and stores the new one there. It pays like a `Move` and a `Write`. `exchange` pays the same for two elements.

**A constant where a loan for reading is expected** becomes a loan of this constant. Nothing is made or copied. The content decides: of the input slot of the called body, of the slot or field that a `Write` stores into, or of the result of a `Widen`. A capture and an `InterfaceBuild` each take a slot from an earlier operation. For an interface over a constant the `Write` into that slot has already made the loan or given it the value.

## 5. Releases

`Draining` executes the current Action. Select uses the frame flag once. For RunEnd skip a false guard. For a present owner clear its duty before Discarding, even for a plain end needing no storage work. Install fills the held destination. Lose consumes the indicated pending value. EndRemaining advances its cursor before each disposal. Continue at then on success or at the supplied failure answer on error.

`Discarding` follows the `Cleanup` of the type: the hook gets a loan of the whole value, then the parts in their order. A part that is an arm counts only if it is active. A function value releases the captures it owns, the last one first. An interface value releases the object it owns, by its own class. The cell is empty afterwards. It keeps its arm, also after a `Move`: a payload that is replaced leaves the union with its arm, and the place of the new payload is found by it.

On an error run the remaining work of the failure route. A later error replaces the earlier one. If ending the previous value of a Write fails, Install still runs before delivery. A handler can therefore read the new value. Do not also run the original success suffix.

## 6. Constants

`constants` makes values from constants, and `result` makes constants from a value.

    constantOf<R extends ConstantRows>(memory: Memory, rows: mut<R>, account: mut<Account>, result: Produced): ConstantId | Prohibited | Refused

`ConstantRows` adds a constant, a changed element and the runs of both to the rows of the program. It also answers about types, layouts and cleanups, because a driver cannot lend the same rows as `Source` while they change. The trail of these outcomes is empty, because no operation is running. The host stack is not used, however deep the value is.

- **To a constant.** Scalars, texts, absence, regular expressions, arrays, lists, records and objects of value classes. A list becomes an aggregate in element order. A union is an aggregate with the active payload. Anything else gives `Prohibited`: a function value, an interface value, a loan, an error, an object of a `@reference` class, an object with a hook.
- An array becomes a `FilledConstant` with the elements that are not zero, or an aggregate if at most half its elements are zero ([Core and Program](program/checked-program.md), section 7). How the array was made does not matter.
- **From a constant.** An operand that is a constant and is taken becomes a value. An aggregate gets new objects.
- **Copy** makes new objects for everything inside. Texts, errors, functions without an owned capture and loans are the same value again. An error holds an immutable fault, text and trail. Throwing it for the first time makes a new value with the trail. The writer still refuses an error as constant data.

The private return of a request can copy a projection, as in `comptime(make()[0])`. At an ordinary transfer typing requires a move or a grant to copy. The private return has to try the active value, including the selected arm of a union. If the copy meets an interface value that owns its object or a function with an owned capture, it stops before installing the result. Repeating either would give two owners the same storage. If cleanup failed on return, both the source and [the result that nobody gets](program/checked-program.md#a-result-that-nobody-gets) would release it.

`copyOf` gives a cell on success, `Prohibited` without a trail for such an owner, or null only if the account ran out. In the last case the machine gives `Refused`. The copy precedes the `Leave` that starts cleanup, so a prohibited copy gives CONST03 at the request even if a cleanup method would have thrown. A copy that succeeds lets the return and its cleanup run.

## 7. What may not run

`Prohibited` with the origin of the operation: a call of an external function except `ast` ([part 22](22-ast.md#11-how-it-is-made)), a call of a body that is a task or a sequence, `Start`, `Background`, `Await`, `Yield`, `Advance` with Produce, and the operations of a resource. Lists, texts and errors are allowed. The restriction counts when such an operation is reached, not when it is written. See also [the rule for matching a pattern](19-regular-expressions.md#3-the-frontend). The [execution boundary](program/checked-program.md#execution) applies only to operations with a defined evaluator rule. Pattern and Unknown calls, shared handles, weak claims, locks, atomics and platform-dependent power are outside that subset. The special compiler operation for syntax is outside the published program. Execute Element, Entry and Scalar with their own saved positions. Follow the same failed end and installation routes as a target.

A constructor neither waits nor yields. Its ordinary call frame has no caller-supplied receiver. As in [part 0](program/checked-program.md), Begin allocates the object and fills the owned receiver slot of this frame. Field writes fill that object. Return delivers it, and an early failure follows the checked route for the parts already present.

## 8. Costs

| Action | Steps | Bytes | Frames |
| --- | ---: | ---: | ---: |
| start an operation | 1 | | |
| start a release action except Install, a hook, an active part, an element or an owned capture | 1 | | |
| start a further round of a loop | 1 | | |
| enter a body | | 64 + 16 for each slot | 1 |
| make an object, an environment | | 32 + 16 for each cell | |
| make a filled array | | 48 | |
| give an element of it a cell | | 32 | |
| copy a value, make it from a constant, or make a constant of it | 1 for each cell of its objects | as for making these objects | |
| make a text; join texts, for each one with the separator before it; divide a text, for each part | 1 for every 64 units of the platform | 32 + 2 for each unit | |
| go through a text | 1 for every 64 units that are looked at | | |
| make the list of the bytes of a text; read a number from its digits | 1 for each byte; 1 for each unit | the list as an object | |
| keep the trail of an error | | 32 + 8 for each origin | |

Install is the store already charged to Write. An inactive union arm is free. An owned capture costs one step even without a hook or parts. Charge a shortened element once before starting its disposal. Removing the emptied cell costs nothing. Clearing a map or set also costs one step per key position, including a gap. A gap has no value to dispose of. Traversal pays one step per skipped gap.

Adding a list cell costs 32 bytes. A new map or set entry has two such cells. Insertion costs one step per shifted element. Removal counts the removed position and the shifted positions. Append and growth by resize cost a step per added element, besides any copy. Joining a list or decoding bytes costs one traversal step per element. Text replacement pays for each retained piece and each replacement separately.

An operation on a text pays for the units that it looks at, in units of the platform that runs the compiler ([part 1](01-source-to-signatures.md#2-base-and-source)), so a walk through a text grows with its length. For the common beginning of two texts, the units of the whole characters that are equal are charged once, and one more if both texts go on. For `offset8` and `at8` count UTF-8 bytes. For `offset16` and `at16` count UTF-16 units. Charge no scan if the platform uses the requested encoding. Otherwise charge the platform units traversed to the requested place, through the containing character for an interior offset, or through the end for an offset past it. The amount is taken before the action; what is not known before is paid after it. Copying a number, a text or a loan costs nothing beyond the operation. A round is counted because a loop without operations would never end otherwise. The trail of an outcome is free: the evaluation is over. A call reserves its frame before it takes its arguments. If an argument runs out of steps or bytes, give this reservation back at once. A frame is given back when its body ends, and all frames of a machine when it has an outcome that is not `NeededInstance` or `NeededConstant`. Steps and bytes are not given back. A machine with such an outcome does not run again. All requests of a project share one account, and the frames of machines that wait count.

If a single byte charge would exceed the largest `uint32`, report that maximum as the amount requested. Never wrap a charge.

## 9. Requirements for other files

1. Layouts, signatures, function rows and deliveries describe closed bodies and are read here. They are in `core`, because `program` comes after `evaluate`.
2. `FilledConstant` in `core/storage/constant`. Without it a large zero array would need a constant for each element, in the compiler and in the output.
3. The driver makes the diagnostics and the limits from `Outcome`. `diagnostics` knows nothing about an evaluation but its limits.

## 10. Rules

| Rule | Where |
| --- | --- |
| CONST02 | driver, on re-entry into an unfinished value or a prerequisite cycle that needs a value |
| CONST03 | `Prohibited` |
| CONST04 | `Escaped`, with every fault of `types/domains/operators` except `LockReentry` and `Group`: no evaluation takes a lock or asks a match |
| evaluationSteps, evaluationFrames, evaluationBytes | `Refused` |

## 11. Tests

The instance test reads every file of `src/core/operations` from the portable inventory. It checks that the type fields of all operations are accounted for when an instance is closed.

Bodies are written by hand, as for the backend, so the tests do not wait for lowering. These files of `test/evaluate/client` write them:

| File | Writes |
| --- | --- |
| `builder.tsonic.ts` | `Builder`: the rows of a program and the lists that the next row takes |
| `types.tsonic.ts` | types, classes and their cleanup |
| `bodies.tsonic.ts` | `Draft`: one body, its slots and places |
| `operations.tsonic.ts` | operations, their blocks, loops, suspension, computations, calls and builds |
| `releases.tsonic.ts` | scopes and protected regions, hand-specified end actions, replacements and flag events |
| `departures.tsonic.ts` | direct fixture starts, contexts, recipients and continuation routes for those hand-specified actions. Derive block occurrences from the written body. Keep different arrivals in a finalizer distinct and install on both outcomes of a replacement. The expected events are supplied by the tests independently. |
| `functions.tsonic.ts` | functions, instances, closures and deliveries |
| `constants.tsonic.ts` | constants |
| `instances.tsonic.ts` | instances of functions in the test program |
| `parts.tsonic.ts` | components of operations and their operands |
| `references.tsonic.ts` | references between the rows of the program |
| `checked.tsonic.ts` | the facts from verify |
| `session.tsonic.ts` | one evaluation with its answers |
| `routes.tsonic.ts` | checked Ticket, traversal cursors, insertion bounds and hand-built departures, including failure after replacement |

The tests:
- Every operation, each with its smallest body: result, fault, cost.
- Exact limits: with one unit less than needed the outcome is `Refused`, with the exact number it is not, and the trail is right. In a body made by the client, cut the byte allowance just before each allocation in an array of constants, a conversion to a union, a store and copy of a nested or filled constant, and the separation of named and skipped elements. The earlier allocations have their exact charges and the refused allocation has none. Exhaust steps and bytes while loading an owned argument of a call. Neither run leaves a frame charged.
- `NeededInstance` and `NeededConstant`, then `run` again: the same result and the same cost as if everything had been ready.
- Releases: order, hooks, replaced values, finalizers that leave, errors in a release.
- Hand-built releases can fail even when a source hook would be refused under DROP03. Observe the old value and then the installed value when replacing an entry of a map, and all remaining entries in reverse order when clearing it. A failed release of an owner after a return in a protected region must release the abandoned result before the enclosing handler or finalizer. Use events from the hooks to distinguish these orders.
- **Two implementations.** The random bodies of the JavaScript backend are written so that they put their events into an array. Each body runs here and as emitted JavaScript, and results, events and faults are compared.

## 12. Driver

The compiler owns the order of requests. A declaration may be needed before the signatures that use its value can be checked. The call to `finishDomains` comes after validation and the last answer for the original headers. Each round of [`code`](23-code.md) checks its additions before publication. The assertion against pending tasks stays in signatures.

| Owner | Responsibility |
| --- | --- |
| program/templates/dependencies | The steps of the driver, the path of the active steps with their sites, and the locations of a cycle |
| program/templates/needs | What a range of source needs before its types can be checked, in source order |
| program/search/walk | The code that checked rows can run, and that a release of their values can run |
| program/evaluation/prerequisites | Run the steps, submit each answer once, give up what is only useful, report a cycle and propagate the original failure |
| typing/bodies/fragment | Check an initializer with its declared expectation or infer a result, then check its transfer to a result slot |
| program/evaluation/fragments | Verify one early request with everything that it can reach, and run it |
| program/evaluation/private | The numbered roots of one private group: module constants, explicit operands and at most one question about a body |
| program/evaluation/evaluation | Read the verified rows on behalf of the machine |
| program/evaluation/outcomes | Translate the value, budget refusal or failure and its origins into the caller's vocabulary |

### Scalar facts

`typing/rows/known.Known.constant` supplies optional knowledge for shifts, indices and distinct elements. Require eligible constituents throughout, including both arms of a choice. A selected fault supplies no fact. An ordinary call stays a call. The answer of an already required calculation is available like any other constant.

### Values required by types

**Constants of a class application.** Bind each dependent initializer in the class scope. It may read module constants, call functions and request other constants of the class. The header supplies its domain and open identity. The driver uses the ordinary required evaluator once per requested declaration and closed owner. Forming `Ring<0>` alone does not evaluate an unused `last = subtract(N, 1)`. A field or signature that needs `last` requests it and reports CONST04 at the application, with the dependency path. Project the class arguments into the request. Keep the answer in the initializer's domain and apply the ordinary fitting rule at each use. A dependent constant has no shared module slot. A value that cannot be a type input, such as a whole array, uses an ordinary required operand. Its application key uses the class arguments and declaration, so reads in different methods of the same application share the answer.

A field, a method signature or a layout that needs the answer waits for that request. Record the dependencies with the same active path as for other initializers. Re-entering an unfinished value, including through a layout or a field, reports CONST02 with the path. A dependency on an unfinished inferred type follows the existing CONST01 rule. Do not publish a provisional value or materialize a run-time initializer.

1. A fixed extent or static value argument is a request, just as a module initializer or the operand of `comptime` is. Use the same typed fragment, verifier, evaluator, work limits and diagnostics. A scalar proved by that expression's typed operations is an immediate answer. Absence of a scalar fact is never a reason to decline evaluation. Checking a size on its own and checking it inside its body use the same request, including the context for literals in the arms of a conditional. Fit the result of a computed extent to `uint32` after the ordinary conditional rule has determined its type.
2. Collect the immutable initializers that the request reads. Preserve their actual types and source locations, including the path through fields. A named answer belongs to the declaration. Reuse it for every read, including ordinary reads, and replace its initializer in the executing body. A nested explicit request has only one answer. Calls in a body outside this dependency set stay at run time.
3. Check the whole expression. Run only selected paths, with the ordinary arithmetic, cleanup and failure rules. A required expression inside a body is requested independently of control around it. Report an unavailable input or prohibited operation (CONST03) or a reached fault (CONST04) with the requesting extent or argument, each intervening initializer and the cause. Retain a cycle's path and the existing limit codes. KIND03 is reserved for an impossible kind of static input.
4. In an open body keep the checked operand and its [opaque term](05-generics.md#computed-static-inputs). With the owning type and arguments known, close requests in dependency order before substituting the types that use them. Reuse the result for this application, including in arrows. An error relates the application that supplied those inputs. A different application can still succeed. An application with no such inputs needs no extra evaluation or walk.
5. Require an integer or boolean as the binder specifies. Fit any known integer to the requested integer type by exact value, reporting an out-of-range value and the required type. This fitting is confined to static arguments and extents. It happens after computing the value in its original domain. Never change the meaning of an operation to make its result fit.

### Prerequisites

Each task has a cursor in signatures. Follow the pending edge with an explicit stack, charging before following an edge. A binder domain may precede the declaration that uses it. A dependency on a header gets the finished task id. A dependency on a constant gets a term of the exact declared or inferred type. The driver keys the answer by the original declaration through imports and re-exports. Only signatures can advance or finish a cursor. A failed prerequisite supplies the same failure to its dependants. Continue with independent requests until a limit stops the run.

An early use waits for the declaration it needs. A construction needs its class header and, if arguments are left out, the defaults it uses. If checking a call first identifies a method or constructor whose header is pending, the driver finishes that header before resuming the check. The same order applies to a concrete interface claim reached through a conversion or a type argument. Signatures name the missing requirement or candidate, the driver obtains its header, then signatures resume the comparison. Only the chosen body is followed. An unrelated method or an unused default adds no dependency. A path back to the constant whose value is being requested gives CONST02.

The driver takes a view of the completed records while other records wait. The view that `HeaderTasks.view()` gives has the type `origins<Headers, this>`, so nothing can change the tasks while a view is in use. A delayed annotation can resume within a completed record in either phase. Only the global `publish` path can hand the finished program builder a view. The driver takes it once, after the last round of [`code`](23-code.md), because a round can add declarations, and its checks hold for all of them. After a finding there is no program, and what is still reported reads a view. It must first obtain the records used by the request. A view has the lifetime of one request and never crosses an update to the headers. The global publication boundary remains closed until all headers have passed validation, domains and storage. An inferred declaration gets its type once. An answer used as a static argument must have the required domain. A use of the same constant in an ordinary expression sees its original value and type.

### What an early request can run

An early request runs before the project is checked. The driver checks everything that its group will collect, and the group finds nothing by itself: a body that the driver did not follow could still wait for a result, a constant or a request. `program/search/walk` goes from the rows of one body to these:

- the functions that calls and function values select, and the constants that are read;
- for a class that is shown through an interface, all functions of its claim;
- for an applied type parameter with an interface as its bound, the functions of the claims of the type argument for that interface. The generic body can call them, or show the value through the interface;
- the cleanup methods of all types that the body names, because a layout has the cleanup method of its class.

Named types are those of the expressions, the declared names, the result, the type arguments and the inputs of an external operation. The step `Named` follows one type and its parts: type arguments, members of a union, fields of a record, inputs and results of a function type. For a class it goes on with the declared types of the fields, for an interface with those of its functions. It reads declarations, not applications, so it ends for a family of types without an end. A field or a cleanup method whose header still waits gets it first. If that needs the value that is asked for, this is a cycle, CONST02:

```ts
class Row { @drop end(this: mut<Row>): void { this.count = comptime(size + 1); } … }
function made(): uint32 { const row = new Row(); return 5; }
const size: uint32 = made();
```


### Fragments

Check the expression in its declaration context, using the declared type as an expectation if present. Form an ordinary owned return. A request uses a private zero-input signature and has no source-visible callable name. Its lookup key retains the enclosing application for substitution. The private body itself has no applied class owner, even for a request in a constructor or a method. The private group reserves the request first, then follows calls. Each request reserves its reachable callees before evaluation. Verification includes both arms of a branch even when evaluation takes only one. The machine reads module values on demand, and a read of a missing value returns `NeededConstant`. The driver supplies the constant before resuming the same machine. A machine can also return `NeededInstance`. In the driver all reachable instances have already been reserved and verified, so this answer indicates a compiler error. Reuse the body queue, effect solver, verifier, retention solver and row writer. The request does not spend a published instance slot. Code used only during evaluation contributes no public entries, constants, layouts or functions. Only a verified request can reach the interpreter.

Read all storage through the same `Source` interface. Share one evaluation account across the project. The result of a scalar request keeps its exact bits. Use the constant writer for structured data. A second request for a type on its active inference path is CONST01. A read of an unfinished value on its active evaluation path is CONST02. A typed dependency can provide a type before its value is demanded. An operation that the compiler cannot run is CONST03. An escaping error is CONST04 with its fault, message, operation, call chain and requesting site. Keep the message and trail of the same error through a rethrow. A handler still sees the whole message. Only the detail of a finding bounds it ([part 11](11-interface.md)). A limit has its own report and publishes no partial result.

### Sharing across requests and publication

Each kind of row has one lifetime:

| Rows | Live as long as |
| --- | --- |
| the account of the evaluation | the project. Every request pays into it, whatever group it is in |
| the checked source of a body | the project, and is shared by every group and the program. There are two exceptions, which are checked again: a body that waited for a value ([below](#bodies-that-were-checked-before-a-value-was-known)), and one whose finding a search for `code` has dropped ([part 23](23-code.md#7-rounds)) |
| the proof of a generic definition | until all values are known. The groups before that share it. Then all are given up, because a proof also has the effects of what it calls, and the program makes its own |
| a private group: its instances, closures, layouts, effects and verified bodies | one evaluation. There are four kinds: a value that a header or a type needs early (`program/evaluation/fragments`), the texts of one round of `code` ([part 23](23-code.md#7-rounds)), the constants and requests after the last round, and the constants of a refused project, for their findings only (all in `program/evaluation/constants`) |
| the program: its instances, closures, layouts, effects and verified bodies | the result |

Inside of one group a second call of the same closed application reads the same verified code, and one instance serves any number of requests. A group has numbers of its own, so nothing that has a number goes from one group to another or into the program.

What leaves a group is an answer: a value, written again as a constant by `program/evaluation/values`, or a text for `code`. It is found by the place of the request and the application. The program collects, verifies and solves its own instances, with all values known. A proof, an effect or a decision about a release of a private group is never used for it, because the group knew fewer values and fewer functions.

A declaration has one set of findings, even if it occurs in a request and in the program. A failed check is terminal for that source. Independent sources still run. The entry graph fixes the numbers of the program in first-use order. A private request, or a helper that only a request uses, has no number there.

### Module declarations

| Owner | Responsibility |
| --- | --- |
| program/templates/initializers | Number constants in declaration order and keep their checked sources |
| program/evaluation/constants | Keep active machines and follow the module reads they reach |
| program/evaluation/execution | One suspended machine with its frames, its account and the reads it waits for |
| program/evaluation/slash | Run the factory of a slash literal and turn its answer into a constant or a finding at the exact character |
| program/evaluation/values | Write materialized values and publish the result rows without private operands |

Give every declaration its key before typing a request. A module read has the declared type, read access and the name of the declaration. An inferred type depends on the types missing at the reads in its expression. A declared type ends an inference path. Record every edge of a cycle in order. A completed header input supplies its stored term without executing again.

Reserve all checked expressions of the ordinary module group before translating the first one. Called helpers then follow the requests in the same queue. One instance can serve any number of initializers. The program and the private group share the sources and generic templates. Their instance numbers remain separate. Write each result in dependency order. Use the operation at which the machine waited as the related site. An aborted request releases its active frames, leaving cumulative work and allocation charged. Publish the final values in declaration order. A scalar known during subsequent checking also keeps its module identity for access and lowering.

A named static argument in the initializer, like one in a signature, needs the value before selection. A required expression within an initializer is checked in the same compile-time context. Runtime reads still wait for the operation. In a call to a reading parameter, widening a literal to a union first yields a new owned slot. Apply the selected grant to that slot. This keeps the callee's place valid for both a direct call and a call through a function value.

For a direct call with one declaration, names already knows which binder each explicit argument occupies. Retain that association when collecting a static dependency, even if a type of the same name is in scope. An overload retains the choice until the candidate is tried. For each explicit argument that can name a module constant, inspect the binders of overloads with matching runtime count and enough type parameters. If any matching binder is static, request the value once at that argument. Keep the type binding. Only the trial of the static binder consumes the value and decides its domain. Record the dependency by argument site, so a nested early request follows the same edge as the initial collection. For both a direct read and a read through a helper, diagnose the declaration reached again, with every call and read on the cycle in execution order. In `const a = b; const b: boolean = f(); function f(): boolean { return b; }` the cycle begins at `b`.

A header input can be the first use of a generic function. Build a proof group starting with that declaration, following newly selected generic declarations through their ordinary helpers as well. Reserve a representative for each declaration, including a recursive call whose arguments differ from the first use. The group's application ids, closure ids and constants travel with its proof. Keep a project index from declarations to these groups. A later request uses the existing proof with its own closed arguments. Once headers are published, seed the remaining group with all as yet unchecked generic definitions. Every group uses the same cache of typed sources.

### Explicit operands inside a module

| Owner | Responsibility |
| --- | --- |
| program/templates/requests | Keep the selected operands in order, assign positions following the module declarations and associate each position with a private root |

A checked operand retains its core binding, expression id, first row and written call. Its enclosing expression reads the answer. Number the selected requests after all module declarations. Reserve their zero-input roots before the first callee. The instance table assigns a private id without interning the declaration as a function. Only the declaration prefix can be published.

A read suspends the containing machine and starts the operand through the same driver as a module read. Resume with the completed constant. After processing the declarations, drain any unvisited requests in selection order. Keep a reached fault on the original request with the ordinary operation trail. Omit the synthetic read from that trail. An independently forced operand owns its own site. The same rule applies to a module serving a header input.

### Ordinary functions

| Owner | Responsibility |
| --- | --- |
| program/templates/sources | Keep the selected source of a helper and find the ordinary declarations with explicit requests |

Names records a declaration when a value use resolves to the core operation. A shadowing declaration does not register. After signature completion check the marked functions once. When a generic definition has a request, include all ordinary definitions as roots of the [search for closed requests](05-generics.md#finding-closed-evaluation-requests). Retain only their selected rows. An ordinary function supplies the empty substitution. Reserve its requests in the same private group as the initializers. In a function, a free constant local can supply its value, a scalar or a text, converted to the type that the local declares. If the tests before the request leave only some members of a union, the initializer decides whether the value is one of them. Then the request reads it as this member. Otherwise it is CONST03 at the name when it is read, and the reason names the member that the value is: "The tested value is null here." or "The tested value is of the type string here." A read that does not run is no finding. The tests themselves supply no value ([Generics](../GENERICS.md#mandatory-evaluation)). If a move or a join has ended the local before the request, the request is LOCAL01, by the same fact as for a static argument ([part 5](05-generics.md)). An arrow around the request does not capture the local for it ([part 6](06-closures.md#5-captures)). Record the origin of an ineligible initializer for CONST03. A request cannot borrow an ordinary call's inputs or storage.

Reserve each operand's callees only in the private graph. When collecting a runtime body, skip the entire selected range below each outer request. Runtime lowering consumes the completed answer at the written site. A request in an unused function must complete but contributes no public rows. When a module calls the function, the private code reads the request through its private position. Use the same result in the published body.

| Owner | Responsibility |
| --- | --- |
| program/projection/answers | Associate a selected operation with its private read or its completed value |
| typing/context/requests | Walk the typed range of a request, excluding nested operands, and check the free locals |

### Bodies that were checked before a value was known

| Owner | Responsibility |
| --- | --- |
| typing/rows/bounds | The one rule for shift widths and the one for fixed indexes |

A body and its arrows are checked together, an arrow at the place where it stands. So the value of a `const` around it is known there, also one that a `comptime` operand gives, and an arrow never waits alone: its function waits.

A body **waits** if it, or an arrow in it, reads a constant of a module or a `comptime` operand that has no value yet, and whose type is a number, `boolean` or a union. `typing/inputs/static` says which types that are, and the rows of the body keep it.

The value of a constant decides whether a width or an index is right, whether a calculation can fail, and so also whether a cleanup method lets an error out or the end of a body is reached. A body can be checked before the value is there, because an earlier request ran it, because it has a request itself, or because it is generic. It is then checked for the evaluation without the value. When all constants have run, every such body is forgotten, with all templates, and the program checks it like every other body: once, with all values. So the program that is published, and what is wrong in it, does not depend on what was checked early:

```ts
function size(): uint32 { return 32; }
const k: uint32 = size();
function f(x: int32): int32 { try { return x << k; } catch { return 7; } }   // NUM04, also with `const j = f(1)`
```

The same goes for an application of a generic function that only the evaluation needed: the program checks its instance too, and does not have it. Only an entry at its own position in the callable index is such an application. A private question or operand has a body number and an enclosing declaration. It is never a call of that declaration, even inside a cleanup method.

Whether a cleanup method lets an error out (DROP03) depends on such values too, by itself or through what it calls. So a body that is checked for the evaluation never gives this finding. The program gives it, after all constants have run, also for a cleanup method that only the evaluation needed:

```ts
const j = run();
function made(): int32 { return 3; }
class A { v: int32; constructor() { this.v = 9; } @drop end(this: mut<A>): void { this.v = this.v / comptime(made()); } }
export function run(): int32 { const a = new A(); return a.v; }   // accepted, with and without j. With 0 for 3 it is DROP03.
```

This holds also for a place that is never reached, in an arrow, and behind a handler, as with a written number. The definitions of generic functions are proved after the evaluation for the same reason. Before it only those are proved that the evaluation needs.

An operand of a generic function has a value for each application. The instance knows it, and knows the constants of the modules. So `instances/checks` has the finding for `x << comptime(…)` and for `x << (N + k)`.

If the evaluation itself fails, the finding is at the cause, if a check can find it there. These are asked in this order, with the values that are there, and the first finding stands instead of the one for the request:

1. The function or initializer that contains the failing operation is checked once more.
2. If it is generic, the application that failed is checked once more: `function f<N extends comptime<uint32>>(x: int32): int32 { return x << comptime(N); }` with `const j = f<32>(1)` is NUM04 at `comptime(N)`.
3. If the error came out of a cleanup method on its way, that method is DROP03. The code of a `comptime` operand in a cleanup method does not belong to the method: `comptime(1 / 0)` there is CONST04 at the operand.

Each cause has one finding, however many constants fail through it. If a function, an application or a method was found wrong in this way, a later failure in it says nothing more. Each other application that runs and fails has its own finding.

### Independent failures

A failed source blocks the declarations waiting on its type. Mark those declarations once, discard their unfinished cursors and continue in declaration order. A declared type can still be read without demanding its failed value. A machine that reaches the failed value stops without another finding.

When typing has already refused the project, keep the complete diagnostics and all charges. Use the existing view of a completed prerequisite to check the other private roots. Record the count of findings at the start of private verification. Only a group with no additional finding can run. The failed project cannot publish its headers, constants or bodies. Stop immediately on a limit.

A refused declaration does not hide what is wrong elsewhere. Before deciding which declarations remain usable, settle the written applications of the available headers under [part 5](05-generics.md#2-bindings-and-identity). This also applies when a previous finding prevented completion of all headers. An initializer that would need a refused application cannot run independently. `program/rows/intact` computes once, after the stage that failed, which declarations can be relied on. A declaration is **intact** if

- its header is published,
- no finding lies in it, except in its body,
- every declaration that it mentions outside of its body is intact, and
- for a class or an interface, all its members are intact.

The initializer of a module constant belongs to the declaration, because its type or value can depend on it. A type name that no declaration was found for counts like a mention of a refused one. The result is the largest set with these properties: start with the declarations that have a finding or no header, then follow the mentions backwards. Declarations are in the order of the source, and members follow their class. So a finding lies in the last declaration of its file that starts at or before it, or in the class of this declaration, or in none. A binary search among the declarations of the file finds that one, and each step is one unit of work.

Before that, the members of all claims with complete headers are compared with their interfaces, also if other headers were refused or still wait. So a checked body finds every function behind a bound:

```ts
interface Named { name(): string; }
function show<T extends Named>(x: T): string { return x.name(); }   // needs the function of `Named` for T
const size: uint32 = made();
function cells(): int32[size] { … }     // this header waits, so not all headers were finished
function wrong(x: Missing): void {}     // BIND02, and nothing else
```

A member that was refused is not compared again. The constants that are left run with the functions that they reach, which `program/evaluation/prerequisites` has followed, so that the requests in these functions have their answers.

Some causes appear only after a refusal has been corrected:

- Being intact is enough for typing, but not for running. A module initializer that is left cannot run through a function with a finding in its body, although the header of the function can still be used.
- Functions that a remaining initializer needs are still followed. The pass over the functions with explicit requests starts only if the headers, the initializers and the functions that they reach have no finding. In this pass a refused function does not stop the others.
- If a function of this pass is refused, the last group of constants and requests does not run. What fails only in that group, also in a test, is not found before the correction.
- If a project has a [`code`](23-code.md) and is refused before the last group, the module constants that are left still run. In a project without one the same refusal can come in the last group, and then they do not run. So a text can bring a second cause to light earlier. A missing `main` is looked for after the rounds, so it is found only after the correction if there is a text. A text never changes whether a project is accepted.
- If nobody asked for the value of a test or of a static argument, a body that is checked after a refusal reports nothing about that.

A refused project has at least one finding, or a limit. That an answer is missing because its request failed is not a second finding. The same holds for a request that is refused before it runs, and for every other initializer with a finding: a static argument that names the constant says nothing more. In `const m: uint32 = comptime(p("x")); return q<m>();` with `p(n: uint32)` the only finding is CALL03 at `"x"`. KIND03 stays for a reason that does not depend on the failed answer: the value is known only when the program runs, or no value of the type of the constant can be a static argument, as with `const m: string = comptime(p("x"))`.

`program/templates/remaining` then checks the types of each body that has not been checked, whose input and result types are published and valid, that has no finding from the names, and that together with its header and its class mentions only intact declarations. Skip a retained source that needs no new answer. When the last translation finishes without keeping the source, `program/templates/sources` keeps only a mark for the declaration. Neither a trial with discarded findings nor a body waiting for a value gets that mark. A later refusal of a type in the header also stops that body. A finding about the choice of entry or the name of an overload prevents selecting the declaration but leaves its own types usable. The body still gets its independent findings, including a missing return. For example, if an interface member puts `T` in `T | null`, its requirement for a value can reach an input of type `Src<void>` after the header was formed. The body cannot use that input. A module initializer follows the same rule before it gets a request. A body that is not checked says nothing, also not that it was left out. For example, in

```ts
function wrong(): Missing { … }          // BIND02
function user(): int32 { wrong(); return true; }   // not checked
function other(): int32 { return true; } // BODY02
```

only `user` waits until `wrong` is right. The rule needs no special case in typing: whatever a checked body asks for exists. Only the types are checked. Ownership, failure and loans need the code of callees, so their findings come when every declaration is right. If a function that an initializer calls is not intact, the remaining initializers are not evaluated.

### Free places in a required operand

Before lowering a selected operand, `typing/context/requests` checks its reads of locals. Before starting the operand, `program/evaluation/constants` checks its closed result type. A refusal there belongs to the request, just as if the writer had refused its value. Record the failure once, keep the owning initializer as the primary location and continue with independent requests. A `comptime` result that is itself a slice or a function cannot become constant data (CONST03 at the request). Both can be used inside the computation. For instance, `comptime(row.slice(1).count)` can give a number. The text request of `code<F>` supplies text, not its generated function. A declared function read through an immutable local remains a local value, including when an arrow captures it. Knowing which function it names does not give the request its value. A direct call of the declaration needs no such local. The writer still checks the actual content of an aggregate or a result that was open.

A private root can have capture slots and no environment. A selected operand may refer to parameters, mutable places or enclosing locals whose initializers do not establish a closed scalar. For these, allocate one capture per original region. This includes the object under construction when the operand reads a field of `this` in a constructor. Its region belongs to the constructor. The private root has no object of its own. Keep the declaration, region, type and mode solely for verification. No runtime storage or input is supplied. A closed scalar or a completed request instead supplies its own constant. The ordinary grant and ownership checks include every branch of the operand. A private root has no call target. Its capture demands have no caller that could transfer them to an enclosing function.

Only a reached operation needs a value. For a place rooted at a capture slot, check for an environment before touching the slot, including a copy, move, write, borrow or projection. A closure has its own environment. Reading a missing capture, including while building an inner closure, produces the request's ordinary CONST03 trail. A disabled use needs no storage. The frame already retains its environment. Ordinary operations need no test of the frame's code identity. The value of a constant local or of a completed request is there, so a test and a path begin at a copy of this value and not at a capture. `move(x)` still asks for the place itself. A test around the request has not run in the machine. So before an operation of the operand's own body the machine looks whether each union on the path holds the member that the path goes through, and whether a union that becomes narrower has it.

| Owner | Responsibility |
| --- | --- |
| lowering/frame/required | Determine the original regions of the private operand's free places and supply the verification captures |

A nested arrow belongs to the private operand that creates it. Restrict both arrow numbering and body collection to the same selected expression range used for its calls. An inner arrow captures a free place through the normal transfer operations of the containing private root. These transfers themselves require storage if reached.

Record the instance identity of each explicit request when reserving its answer. Only this single-use body has no caller and no second invocation. Its verification explores both edges of a constant test so a skipped operation must still respect the rules for grants. As in any other body, a coalescing expression whose present arm has type `never` has no such arm in the lowered body ([part 4](04-unions.md)). In `null ?? stop()` with a call that never returns, no path reaches the end of the operand. The machine chooses the edge when it executes the test. A failed private verification ends compilation. Only a successful pass may reuse the body queue.

### Requests discovered during proof

A proof starts from the selected functions. It can discover additional operand bodies after it has numbered some callees. Record the result type of each private fragment at reservation. Form its owned, zero-input signature when the group forms contracts in id order. Such a signature promises no origin from a caller. This holds also for a request written in a constructor. A source declaration identifies the owner and supplies locations. Its ordinary signature and loan promises belong only to calls.

Keep the expression id with its checked source. Index each private template by that expression's written node and each ordinary template by declaration. Reserve the same ranges of shared constants, closures and conversions for either kind of body. Never designate an operand as the representative of its owner's calls.

### Locations of failed applications

Number the operands of a single application consecutively. The same written operand can have a valid count in one instance and an invalid count in another. The instance has the finding, with the call that selected it.

A wait for an explicit answer contributes no source operation to the diagnostic trail. Keep the real call frames and module reads. If the cycle closes on an applied operand, name that operand and the selecting call. A failure in a module read by a generic request belongs to that producer. For an error escaping the applied operand itself, name the call that selected this application first. The same operand can succeed for another argument. Relate the written request, then the calls down to the failing operation. Include the selecting call only once. For other failures in the applied operand, name the written request and relate the selecting call. An explicit operand of a module initializer belongs to that module declaration.

### Values before bodies

A value can decide how a body is checked: whether a statement is reached, whether a local has a value, which type an application has. Therefore the driver gives a body the scalar values that it can have before it checks the body. The result does not depend on who calls the body first.

One work list runs the whole order, before the headers are closed and after it. Each step has a site. Its needs come from the source range of the body or initializer, before its types are checked:

| In the range | Needed first | If it cannot be had |
| --- | --- | --- |
| A static argument that names a module constant | Its value | A finding |
| A static input from a local, field or expression | Its required value, per application if open | The cause at the request with the dependency path. A moved local has LOCAL01. Suppress a second finding if the initializer failed |
| A module constant without a written type | Its type | A finding |
| In a test, a divisor, a shift count or an index: a module constant | Its value | The body is checked without it |
| In a test: an immutable local, or a `comptime` operand | Its value | The body is checked without it |

A **test** is the condition of `if`, a loop or `? :`, or the left operand of `&&`, `||`, `&&=` or `||=`. The divisor of a division or remainder, a shift count and an index decide whether an operation can fail, and so whether a cleanup method lets an error out. This includes the corresponding compound assignments. Every other read of a module constant takes the value when the code runs, so it needs only the type.

Check a question as an initializer in its declaration context. Use its written expectation when present and check the transfer to the result. Read each earlier immutable local through its own initializer. When the result or one of those locals has an open type, defer the answer until an application supplies the type. A numeric bound alone gives no width or signedness. A declaration used before it ends has no value (LOCAL01). Preserve the type and ordinary transfer of non-scalar inputs, including the record behind a field. A surrounding test does not become part of the question. If the initializer gives null, narrowing around a request that requires a present value cannot change that answer. A test inside the request selects its own path.

**What a request can reach.** Before a request runs, the sources of the functions that it calls are checked, and their calls followed, whether execution gets there or not. The same holds for the initializers of the module constants that it reads. If the source of an initializer cannot be checked yet, because it needs something that is being checked now, the constant stays outside the group. Only when the machine reads it does this become a cycle. For example,

```ts
const out: uint32 = width<x>();
const x: uint32 = true ? 3 : out;      // accepted: 3
const y: uint32 = false ? 3 : out;     // with width<y>() CONST02
```

**Giving up.** A step is *useful* if its result only improves the check: the values for tests, and the initializers that a request may read. When a step needs a source that is being checked, the innermost useful step above that source is given up, with everything that was begun for it. If every step in between is necessary, this is a cycle: CONST01 if each asks for a type, otherwise CONST02. Findings of a question that is only useful are dropped, and the ordinary request reports them. Two checks are not made again for the ordinary request: that of the storage of a type, and that of a type argument whose parameter needs a value. Their findings are kept when such a question is dropped, and so are those of a search for requests. The first check of the same kind outside of a question and a search reports them. A private group begins with the check of the arguments, so that an instance does not find the same once more. For a refused project `program/templates/remaining` makes the check of the arguments before and after that of the bodies, and then that of the storage.

**Answers that are not scalar.** An object, an array, a text or an absent value of a `comptime` operand in a function becomes a constant of the program. A scalar answer is written into the code.

When lowering the operand, give an aggregate a slot according to its use. A transfer takes a fresh value from the constant as in section 6. This includes the source of a spread that takes its elements or fields, and the object of an owned interface value. A read or the start of a path gets a loan of the constant. This includes a view as a slice, the receiver in `comptime(new P(3)).n` and the object of a borrowed interface value. Thus the operand of an `InterfaceBuild` is always a slot.

For `comptime(f()) ?? y`, retain the result of the operand once, owned if the choice gives an owned value. The present arm moves a temporary payload only from an owned slot. Through a loan it uses the ordinary grant. Giving a fresh list from a constant does not require a copy of a list through a loan.

**The locations of a cycle.** The path keeps the site of each active step. The first location is the declaration that is reached again. The related locations are the sites after its first entry, then the calls of the machine from the outside in, through the read that closes the cycle. The declaration of an initializer with a static argument is active while the argument is evaluated. A direct call that waits for a header contributes the whole call, a use as a value its own name.

**Order.** Before the headers are closed: header tasks, static arguments, then the types of all initializers in declaration order. After it: what the initializers can reach, the functions with explicit requests, and the types of generic definitions. Then the constants run, and then come the proofs of the generic definitions and all other bodies. A failed initializer marks the initializers on its path, and the others continue. The remaining constants run together in one group, as described above. A body that is checked after a refusal, and whose test reads a constant without a value, says nothing.

### Requests in arrows, and trials

An arrow can contain requests, like its function. Number the selected operands of a declaration and all its arrows together, in source order, an inner request before the one around it ([part 5](05-generics.md#finding-closed-evaluation-requests)). Use the end of the written subtree, and for a tie the later start first. The order of checking the bodies does not decide which request spends the first step. Lower each operand from the rows of its own body.

The trial of an arrow for an overload does not use the answers of requests, since the choice of a declaration would otherwise depend on code that runs. In a trial such a test is open. The end of the body then counts as reached only if it is reached for all outcomes of the open tests. `typing/branches/endings` decides this: for each statement it computes the set of the possible ways out, where one way out is a subset of *goes on*, `break`, `continue` and *fails*. A jump over a loop is a way that does not go on. An open test gives the union of the sets of both arms, an ordinary test combines each pair. The end is avoidable if some subset does not go on. The arrow of the chosen declaration is then checked with the answers, and gets BODY01 if its end is reached.

## Required results

- For `const x = true || input`, a rejected `comptime(x)` identifies the runtime input `input`, even after an earlier `if (x)`.
- In the choice between candidates, a missing return in the body of an arrow does not count if the body asks for a `comptime` answer that is not known yet. Two candidates that both stay are CALL04.
- Copying a number in an evaluation charges no bytes, because it allocates nothing. A loop that only computes numbers, such as `while (true) { n = 1 - n; }`, ends with the limit `evaluationSteps`.
- Generic definitions are proved before the bodies that the program reaches. If a generic definition has an ownership finding, those of ordinary functions follow when it is corrected.
- A shift width or an index that only the evaluation gives is checked in every body: in an arrow, in a generic function and its instances, and behind a `catch`. What can fail is decided with the same values, so a function has one answer, whether a constant of a module calls it or not.
- If the shift width of a function that runs during evaluation is out of range, only NUM04 at the width is reported, not also the constant whose evaluation reached it.
- If an evaluation fails with an error that a cleanup method lets out, the finding is DROP03 at the method, as without the evaluation.
