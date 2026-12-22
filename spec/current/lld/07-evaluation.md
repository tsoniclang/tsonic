# 7. Evaluation

[Design index](README.md) · [Compiler stages](../HLD.md) · [Core and Program](00-core-and-program.md) · [Rules of required evaluation](../GENERICS.md#mandatory-evaluation)

This file describes the interpreter: it runs one closed, verified body and gives a constant or the reason why there is none. The driver around it (`Constants`, fragments, the order of requests) is described here before it is written.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| evaluate/source (not written yet) | the interface `Source`: what the interpreter reads about the program | making an instance |
| evaluate/account (not written yet) | `Account`: steps, frames and bytes, used and allowed | diagnostics |
| evaluate/value (not written yet) | the union `Value`, `Cell` | storage |
| evaluate/location (not written yet) | `Location`, and the step from a place to it | reading what is there |
| evaluate/memory (not written yet) | objects, their cells, filled arrays | meaning of a type |
| evaluate/constants (not written yet) | constant to value, value to constant, copy of a value | |
| evaluate/frame (not written yet) | `Frame`: one running body with its slots and flags | control |
| evaluate/flags (not written yet) | for each body, which flags an edge sets and clears | |
| evaluate/activity (not written yet) | the union `Activity`: what waits on the stack | |
| evaluate/transfer (not written yet) | `Move`, `Copy`, `Borrow`, `Write` | releases |
| evaluate/compute (not written yet) | `Arithmetic` to `Test` | arithmetic itself, which is in `types` |
| evaluate/build (not written yet) | `Begin` to `Widen` | |
| evaluate/call (not written yet) | targets, entering and leaving a frame | |
| evaluate/release (not written yet) | release steps, hooks and parts | deciding what is released |
| evaluate/control (not written yet) | blocks, scopes, loops, protected regions, and a departure on its way | |
| evaluate/machine (not written yet) | the loop, the result | |

## 2. Position in the compiler

The interpreter reads `core`, `types` and `Source`. It knows no syntax, no spans, no reports and no driver.

    export interface Source {
        request(): borrow<Verified, this>;                        // the body to evaluate
        ready(instance: InstanceId): boolean;
        instance(id: InstanceId): borrow<Instance, this>;
        closure(id: ClosureId): borrow<Closure, this>;
        constant(id: ModuleConstantId): ConstantId | null;        // null: not evaluated yet
        value(id: ConstantId): Constant;
        layout(type: TypeId): ClassLayout | null;
        cleanup(type: TypeId): Cleanup | null;
        delivery(id: DeliveryId): Delivery;
        field(run: Run<Field>, position: uint32): Field;
        part(run: Run<CleanupPart>, position: uint32): CleanupPart;
        component(run: Run<Constant>, position: uint32): ConstantId;
        change(run: Run<ChangedElement>, position: uint32): ChangedElement;
        target(delivery: Delivery, position: uint32): InstanceId;
        types(): borrow<Types, this>;
    }

`run(machine: mut<Machine>, source: Source, account: mut<Account>): Outcome` runs until it has a result or needs something:

| Outcome | Meaning | The driver |
| --- | --- | --- |
| `Produced(value: Cell)` | the body returned | makes a constant, section 6 |
| `NeededInstance(id)`, `NeededConstant(id)` | a call or a read has reached something that is not ready. The machine stays as it is before this operation, and nothing is charged for it. | provides it and calls `run` again, or reports CONST02 if it waits for this request |
| `Prohibited(trail)` | an operation that may not run in the compiler | CONST03 |
| `Escaped(fault, trail)` | an error left the body. `fault` is one of the faults of `types/operators`, or `faultThrow`. | CONST04 |
| `Refused(dimension, requested, trail)` | the account does not have enough | a limit |

So the interpreter calls nobody. A request inside a request is a second machine, and the driver has the list of machines that wait. No recursion of the host is involved, and no loan into the program is kept while the program grows.

A `trail` is a list of origins: the operation, then the calls that led to it, from the inside out. The driver finds the spans.

## 3. Values and storage

    type Value = Scalar | TextValue | ObjectId | FunctionValue | ShownValue | ErrorValue | Location;

    class Cell { value: Value | null; arm: TypeId | null; }

| Value | Contents |
| --- | --- |
| `Scalar` | number, truth value, index, absence |
| `TextValue` | the text |
| `ObjectId` | an object of a class, an array |
| `FunctionValue` | instance or closure, and the environment object or null |
| `ShownValue` | an interface value: delivery, the location of the object, and whether it owns the object |
| `ErrorValue` | the fault and the first trail |
| `Location` | a loan |

A **cell** holds a value or is empty. If its type is a union, `arm` names the active arm. The value itself has no wrapper, so a loan of the payload is a loan of the same cell, and narrowing costs nothing. `Widen` sets the arm.

**Everything that can be lent is a cell of an object.** An object is a list of cells: the fields of a class, the elements of an array, the slots of a frame, the captures of a closure, or one cell for the object that an interface value owns. A `Location` is an object and a position. A module constant is not copied to be read: `Location` is a union of `CellPlace(object, position)` and `ConstantPlace(constant)`.

A place is resolved step by step:

| Step | Result |
| --- | --- |
| root slot | a cell of the frame, or of the environment for a capture |
| root module constant | its constant |
| `FieldStep`, `ElementStep` | the cell holds an object: its cell at this position |
| `ArmStep` | the same cell. The arm must be the one named. |
| `TargetStep` | the cell holds a location: that location |
| `PayloadStep` | cannot occur: `Shared` and guards cannot be built here |

**Filled arrays.** `ArrayFill` makes an object with a length, one zero value and no cells. A cell is made when an element is written or lent for the first time. Reading an element without a cell gives the zero value. So an array of a million zeros costs as much as an empty one.

**Memory** is given back at once at the end of the evaluation. The number of bytes counts everything that was allocated, not what is in use, so a loop that allocates forever ends.

**Checks.** Taking or releasing an empty cell, writing to a wrong arm, or an operation that `verify` should have refused is an error of the compiler and throws. The interpreter is thereby a test of `verify`: each body that runs shows that its release lists fit its control.

## 4. Control

The machine has one list of activities. The last one is running.

| `Activity` | Waits for |
| --- | --- |
| `Steps(cursor)` | the next operation of a block. `Cursor` and what an operation contains come from `core/walk`. |
| `InScope(operation)` | the end of a scope |
| `InChoice(operation)` | the end of the selected block |
| `InLoop(operation, stage)` | the end of body or step |
| `InProtect(operation, stage, waiting)` | the end of body, handler or finalizer. `waiting` is the departure that continues after the finalizer. |
| `Draining(list, position, then)` | release steps |
| `Discarding(location, type, position)` | the hook, then the parts of one value |
| `Calling(frame)` | the end of a body |

**A departure** is control on its way out: `Departure { edge, goal }`. The goal is the end of a scope, `ReturnExit`, `BreakExit`, `ContinueExit`, or an error. While there is a departure, the machine takes the last activity from the list and asks what it means for it:

| Activity | Effect |
| --- | --- |
| `InScope` | finds the exit of the scope for this edge and runs its releases. Then the departure goes on. |
| `InLoop` | ends here if the goal is this loop |
| `InProtect`, in the body | an error goes to the handler, if there is one. Otherwise see the finalizer. |
| `InProtect`, in body or handler, with a finalizer | an error is put into the `pending` slot, the departure waits, and the finalizer runs. If it ends normally, the departure goes on. If it leaves by itself, the exits of its `Leave` release what waited. |
| `Draining`, `Discarding` | section 5 |
| `Calling` | a return puts the result into the slot of the call. An error leaves the call by its `failed` edge. |

The machine never works out what to release. It looks for the row `(scope, edge)`, and a missing row means an empty list. After an error in a release the row for the way `released` is used where the first edge has none, as described in section 5 of [Core and Program](00-core-and-program.md).

**Flags.** Before a body with flags runs for the first time, `flags` turns its lists of edges into a table by operation. Each frame has the state of its flags. An edge changes them when control goes over it.

**Order.** An operation reads its operands when it runs. Inputs of a call are taken from left to right.

## 5. Releases

`Draining` runs a list of `ReleaseStep` in order. `Either` selects a list. A `Release` that is `plain` or whose condition is false does nothing. Otherwise its place is resolved and `Discarding` begins.

`Discarding` follows the `Cleanup` of the type: the hook gets a loan of the whole value, then the parts in their order. A part that is an arm counts only if it is active. A function value releases the captures it owns, the last one first. An interface value releases the object it owns, by its own class. The cell is empty afterwards.

An error in a release does not end the list. The rest runs, and then the departure goes on with the new error in place of its goal. The previous value of a `Write` is released before the new one is stored; if that fails, the new value is stored nevertheless.

## 6. Constants

`constants` changes a cell into a `Constant` and back.

- **To a constant.** Scalars, texts, absence, arrays and objects of value classes. A union is an aggregate with the active payload. Anything else gives `Prohibited`: a function value, an interface value, a loan, an error, an object of a `@reference` class, an object with a hook.
- A filled array becomes a `FilledConstant` with its changed elements, or an aggregate if at most half its elements are zero ([Core and Program](00-core-and-program.md), section 7).
- **From a constant.** An operand that is a constant and is taken becomes a value. An aggregate gets new objects.
- **Copy** makes new objects for everything inside. Texts, functions without an owned capture and loans are the same value again.

## 7. What may not run

`Prohibited` with the origin of the operation: a call of an external function, a call of a body that is a task or a sequence, `Start`, `Await`, `Yield`, and every built-in operation except creating an `Error`. The restriction counts when such an operation is reached, not when it is written.

## 8. Costs

| Action | Steps | Bytes | Frames |
| --- | ---: | ---: | ---: |
| start an operation | 1 | | |
| start a release step, a hook, or a part | 1 | | |
| enter a body | | 64 + 16 for each slot | 1 |
| make an object, an environment | | 32 + 16 for each cell | |
| make a filled array | | 48 | |
| give an element of it a cell | | 32 | |
| copy a value, or make a constant of it | 1 for each cell | 32 + 16 for each cell of a new object | |
| keep a trail | | 32 + 8 for each origin | |

The amount is taken before the action. A frame is given back when its body ends, steps and bytes are not. All requests of a project share one account, and the frames of machines that wait count.

These numbers differ from version 0.2.0, which charged for syntax nodes. Tests that pin a number are changed; the limits, their names and the trail stay.

## 9. Requirements for other files

1. `program/layout`, `program/function`, `program/signature` and the class `Delivery` describe closed bodies and are read here, but `program` comes after `evaluate`. They are in `core` for this reason.
2. `FilledConstant` in `core/constant`. Without it a large zero array would need a constant for each element, in the compiler and in the output.
3. The driver makes the diagnostics and the limits from `Outcome`. `EvaluationTrail`, `EvaluationSite`, `admitEvaluation` and the functions near it in `diagnostics` are not used any more. They go when their last user and its tests have moved.

## 10. Rules

| Rule | Where |
| --- | --- |
| CONST02 | driver, from `NeededInstance` and `NeededConstant` |
| CONST03 | `Prohibited` |
| CONST04 | `Escaped`: `ZeroDivisor`, `Overflow`, `ShiftRange`, `Bounds`, `ConversionRange`, `Throw` |
| evaluationSteps, evaluationFrames, evaluationBytes | `Refused` |

## 11. Tests

Bodies are written by hand, as for the backend, so the tests do not wait for lowering.
- Every operation, each with its smallest body: result, fault, cost.
- Exact limits: with one unit less than needed the outcome is `Refused`, with the exact number it is not, and the trail is right.
- `NeededInstance` and `NeededConstant`, then `run` again: the same result and the same cost as if everything had been ready.
- Releases: order, hooks, replaced values, finalizers that leave, errors in a release.
- **Two implementations.** The random bodies of the JavaScript backend are written so that they put their events into an array. Each body runs here and as emitted JavaScript, and results, events and faults are compared.

## 12. Open questions

None for the interpreter. The driver part is written with part 7.
