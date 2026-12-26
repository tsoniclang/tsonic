# 0. Core and Program

[Design index](README.md) · [Compiler stages](../HLD.md)

`core` describes one checked body as operations on places. `program` is everything a backend reads. Lowering writes core, verify adds facts to it, evaluation runs it and backends translate it. All of them use the types below, so the types are fixed before the first of these stages is written.

Row types are implicitly copyable, are stored in arenas and refer to each other by `Id`. `Run<Row>` is a stored list of identities.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| core/storage/run | `Run<Row>` describes a range of identities in a pool | storage of the list |
| core/storage/pool | `Pool` stores lists of identities of any row type | meaning of a row |
| core/storage/marks | `ScopeMark`, `LoopMark`: identities of scopes and loops | |
| core/storage/key | `InstanceKey`, `ClosureKey`, `DeliveryKey`, `ExternalKey`, `ModuleConstantKey`: what a body refers to outside itself | what they stand for, which is in `Program` |
| core/storage/constant | the union `Constant`: scalar, text, absence, aggregate, filled array, callable, template-only static terms and template-only numbers of an open type, plus `ChangedElement` | literals without a type |
| core/storage/origin | `Origin { node, role }`: the syntax an operation comes from | positions in text |
| core/storage/slot | `Slot`, `SlotRole`, `SlotName` | releases |
| core/storage/place | `Place`, the union `Step`, `Operand`, `Taken` | whether an access is allowed |
| core/operations/transfer | `Move`, `Copy`, `Borrow`, `Write`, `Pin`, `Unpin` | |
| core/operations/compute | `Arithmetic`, `Unary`, `Compare`, `Not`, `Convert`, `OpenCompute`, `Bound`, `Test`, `Find` | the shared descriptors and arithmetic in `types` |
| core/operations/build | `Begin`, `Complete`, `ArrayBuild`, `ArrayFill`, `ClosureBuild`, `InterfaceBuild`, `Widen`, `Join`, `Quoted` | layout of a target |
| core/operations/call | `Call`, the union `Target` | choosing a target |
| core/operations/control | `Scope`, `Choose`, `Loop`, `Protect`, `Leave`, `Start`, `Background`, `Await`, `Yield`, `Advance` | |
| core/operations/operation | the union `Operation` and its row with the origin | which operation can fail: [part 8](08-failure.md#2-which-operations-can-fail) |
| core/storage/block | `Block`: operations in order | |
| core/bodies/body | `BodyRows`, which lowering fills, and `Body`, which owns them afterwards | facts found by verify |
| core/bodies/builder | helpers of lowering that write common rows | |
| core/bodies/fillers | which slot the operation in hand fills, the one operation that fills a slot, the place that a temporary has lent, the implicit copy lent to a call, which loans [wait](details/03-loans.md#a-loan-that-waits), and the places whose loans begin at an operation | what follows from it |
| core/bodies/inputs | the slots that an operation reads, in order, individually or as one run per operation of a body, and the slots that `Unpack`, `UnpackList` and `Split` fill | what the blocks inside it read |
| core/bodies/element-uses | the one access that directly follows its bound, for a target that joins both | how a target writes it |
| core/bodies/walk | execution order, the blocks of an operation, and whether a body can wait in it | |
| core/bodies/edge | `Edge { operation, way }` | |
| core/bodies/ways | `Ways`: how control can leave each operation of a template for some type | finding it |
| core/bodies/release | `Release`, `ReleaseStep`, `ReleaseList`, `ScopeExit`, `Flag` | computing them |
| core/bodies/verified | `Facts`, and `Verified`: a body with the facts of section 6 | computing them |
| core/storage/signature | `CallSignature`, `Input`, `Definition` | |
| core/bodies/function | `Instance`, `Application`, `Closure`, `BodyForm` | templates |
| core/storage/layout | `ClassLayout`, `ClassForm`, `RecordLayout`, `InterfaceLayout`, `Requirement`, `Field`, `Cleanup` and its parts | sizes and representation |
| core/storage/delivery | `Delivery` | choosing a function for a slot |
| program/rows/boundary | `External`, `ModuleConstant`, `Entry`, `ExportedAlias`, `Module`, `Site` | loading an implementation |
| program/reads/nesting | which temporaries can be written at their use, for a target that reads from left to right and for one that reads late | |
| program/reads/slot-access | how often each slot of a body is written and read, which slots a release or a suspension needs, which are lent for change, and which operations compute what nobody uses | |
| program/reads/read-rule | `ReadRule`: what `program/reads/nesting` asks about the moment at which a target reads | |
| program/reads/late-reads | the rule for a target that reads a place only when the operation runs that uses it | |
| program/rows/body-list | `BodyList`, one number for each instance and closure, and `SlotSpace`, one number for each slot of each body | |
| program/rows/order | all operations of a body in the order of the source | execution order and the blocks of an operation, which are in `core/bodies/walk` |
| program/rows/outline | `Outline`: the blocks of a body as a tree | |
| program/rows/operands | the constants that one operation reads | the slots, which are in `core/bodies/inputs` |
| program/targets/reach | `Reach`: what a list of entries needs from the program | what a target exports |
| program/loans/nodes | `LoanNodes`: one number for everything in a program that is lent or holds a loan | |
| program/loans/place | the loan at which a place begins, and the loan that a place holds | |
| program/loans/table | `LoanEdge`, and the edges and uses while they are collected | |
| program/loans/scan | reading the operations, function types, interfaces and releases of a program for the edges and uses | |
| program/loans/flow | `LoanFlow`: where each loan of a program comes from and goes to, and what is done through it | whether a target needs an address |
| program/loans/sources | `LoanSources`: what the loans of one body refer to, and the last use of each slot | the order of the operations |
| program/types/type-contents | `TypeContents`: what a value of a closed type contains, and the groups of types that contain each other | |
| program/types/type-text | the text of a type and of an instance of a program for people | how a type is written: `types/relations/type-text` |
| program/rows/program | `ProgramRows`, which are filled once, and `Program`, which supplies closed layout facts to the type store and takes ownership of the rows | |

## 2. Slots and places

A **slot** is storage of one body.

| `Slot` field | Meaning |
| --- | --- |
| role | `InputSlot(position)`, `CaptureSlot(position)`, or one of the constants `localSlot`, `constantSlot`, `temporarySlot`, `loopSlot` and `resultSlot`. A `constantSlot` is a `const`: a name that gets its value once, where it is declared. An instance can know its value, and never that of a `localSlot`. Where a name is lent, moved or left out because nothing uses it, both are the same. A `loopSlot` is what a [loop over values](15-iteration-and-async.md#how-the-frontend-does-it) keeps from round to round: its source, the number of its elements and its index. A loan in it is certain until its scope ends. The error of a handler is a local, or a temporary if it has no name. The `Protect` names it. |
| type | type of the value, or of the referent if the slot holds a loan |
| content | the passing mode of part 1: owned, or a loan for reading or for changing |
| name | `SlotName { text, origin }`: the written name and its declaration. The text is null for an input that a pattern takes apart: the source gives it no name, and a target uses one of its own. The name itself is null for a slot that has no name in the source. |
| scope | the scope that owns it |

A receiver is input 0. There is no other special case for it.

A **place** is a root and steps: `Place { root, steps, type }`. The root is a slot or a module constant. Each step carries the type that results from it.

| `Step` | From | To |
| --- | --- | --- |
| `FieldStep(position)` | object or record | the field at this position of its layout |
| `SharedStep(name, type, members)` | union, or a type parameter in a template | the field with this name in the member that is active. `members` has a row `MemberField(member, position)` for each member that can be active here. The position is null only in a template, for a member that depends on a type parameter. In a closed body the step stands only below a union, and every row has its position. A row for a member that a test has excluded changes nothing. See [part 20](20-records-and-patterns.md#a-field-that-several-members-have). |
| `ElementStep(index, bound)` | array or list | element. The index is a constant or a slot. The optional position of the preceding `Bound` identifies its check, including when execution continues after failure. |
| `EntryStep(entry, key)` | map or set | the key or the value of an entry. The entry is a slot that a `Find`, `first` or `following` has filled, and was found. |
| `ArmStep(arm)` | union whose active arm is known | its payload |
| `TargetStep` | slot or field that holds a loan | the referent |
| `PayloadStep` | `Shared` or guard | the value inside |

`x: mut<int32>` is a slot with content `mut` and type `int32`. `x += 1` reads and writes the place `x` followed by `TargetStep`.

There are two kinds of input to an operation:

- `Operand`: a place or a constant. The operation reads it at the moment when it runs.
- `Taken`: a temporary or a constant. The operation takes it: an owner in it now belongs to the operation, a loan in it is used. A named place is never taken directly; a `Move`, `Copy` or `Borrow` into a temporary comes first. A constant can stand where a loan for reading is expected.

A temporary is written once on every path and taken once at most. A `loopSlot` can be written again in the next round.

A `StaticConstant(type, term)` belongs only to a template. The type is the domain of the operand, for example `uint32`. The term is the interned static argument, for example the binder `N` in `int32[N]`. A proof of an open body has no bits for it. It supplies no known index or truth value. Before a closed body enters verification, relocation projects the term and replaces the constant with a `ScalarConstant` of that domain. A remaining open term is an internal error.

An `OpenNumber(type, whole, small, single, double)` belongs only to a template as well. It is a written number whose type is a parameter with [numeric types as its bound](details/05-numeric-bounds.md#9-bounds-of-numeric-types). It holds the bits for each kind of member: the two's complement in 64 bits for the integers, and one direct rounding per floating format. `small` holds the `float16` bits in its high word and the `bfloat16` bits in its low word. A closed 16-bit scalar has the bits in the low word and a zero high word. Relocation takes those of the closed type and puts a `ScalarConstant` there. An open body knows nothing about its value.

## 3. Operations

`Operation` is a union. Every operation has an `Origin`. "May fail" means that the operation itself can leave through the error edge.

| Operation | Fields | Effect | May fail |
| --- | --- | --- | --- |
| `Move` | result, place | takes the value; the place is empty afterwards. If the place ends in an `ArmStep`, the place of the union is empty, also if it is a field of an object that keeps its other fields. | |
| `Copy` | result, place, written | an independent value, or one more owner of a `Shared`; the closed type decides. `written` tells `copy(x)` from an implicit copy, because the two have different requirements. | |
| `Borrow` | result, place, access, view | a loan of the place. `view` is the type that the checker has for the place here. It has only some arms of the stored type if a test has excluded the others, and is the stored type otherwise and in every loan for change. Only verify reads it. An instance has the closed one. A target ignores it. | |
| `Write` | place, value: Taken, view | stores; verify says what happens to a previous value. `view` is what the checker knows of the type of that value, or null if it knows no more than the type of the place. Only verify reads it. An instance has the closed one, because the type of the old value decides how it is released. | |
| `Pin` | result: Slot, place | reads the place without what is inside, and holds it until the `Unpin`. Nothing may change, move or end the place or something around it. A read and a change inside are allowed. The read ends every older loan for change of the place or of something around it ([part 3](details/03-loans.md#accesses)). A target does nothing for it. | |
| `Unpin` | pin: Slot | takes the pin. A target does nothing for it. | |
| `Arithmetic` | result, operator, domain, policy, left, right, fails | two operands of one domain. The right operand of a shift, and of a power of integers, is a `uint32`. | if `fails` |
| `Unary` | result, operator, domain, policy, operand, fails | | if `fails` |
| `Compare` | result, operator, subject, left, right | subject: a numeric domain, boolean, text, position or identity | for positions: if their texts are different |
| `Not` | result, operand | | |
| `Convert` | result, from, to, rule, policy, operand, fails | | if `fails`. Typing decides it for these three from [what it knows about the operands](08-failure.md#2-which-operations-can-fail). |
| `OpenCompute` | result, operation, left, right, fails | only in a template. The operation is an `OpenOperation`: an operator, a relation or the target of a conversion, the type parameter whose member gives the domain, and the policy. `right` is null for one operand. An instance has the `Arithmetic`, `Unary`, `Compare` or `Convert` of its closed type instead ([part 5](details/05-numeric-bounds.md#9-bounds-of-numeric-types)). | if `fails` |
| `Bound` | index, length, source, fails, acknowledged | The index must be below the length. [Part 28](target-access/28-access.md) defines when to emit the check. The source is the expression whose elements are counted, for the message if an instance has too few. | until proved in range |
| `Find` | result, map, key, fails, misses | searches a map or a set. The result says which entry it is, or that there is none. `misses` says that a missing entry becomes `null`: then an instance whose values can be `null` is refused. Neither `fails` nor `misses` is `m.has(k)`, `fails` is `m[k]`, `misses` is an `m.get(k)` that lends, and both together do not occur ([part 18](18-text-and-maps.md#5-how-the-frontend-does-it)). | if `fails` is set and there is none |
| `Test` | result, place, arms, shape, view | is one of the arms active. `view` is what the checker knows of the type in the place, after the tests before this one. Only verify reads it, to know which arms are left. An instance has the closed one, and a target ignores it, as for `Borrow`. `shape` is null, or in a template the record of a `has` whose arms depend on a type parameter. In a closed body it is always null, and `arms` names the members that fit, perhaps none. In an instance the arms of a union can have become one type. The place then has this type and no arm, and the answer is whether `arms` names it. The operation cannot fail. If nothing reads its answer, it stays as a read for the verification, and a backend writes nothing for it (section 7, what nobody uses). | |
| `Begin` | result: Slot, type | an object under construction. The first write of a field is a place with the result as root and one field step. A longer place is part of an object that is already complete. | |
| `Complete` | slot | ends the construction of a temporary: all its fields are written and the whole object can be used | |
| `ArrayBuild` | result, type, elements | | |
| `Quoted` | result, type, quotation | only in a body that the compiler runs: an `ast`. A published program has none ([part 22](22-ast.md)). | |
| `ArrayFill` | result, type | every element has the zero value of its type | |
| `Unpack` | value: SlotId, parts: Run of Slot | takes a record or an object of a class, and gives each field to a slot, in the order of the layout. No hook runs. Every part with an owner is an owner of its slot afterwards. | |
| `UnpackList` | value: SlotId, count, width, named, others | takes an array or a list and gives the elements that are there to slots. `width` is the number of positions in the pattern. `count` is the slot for the number of elements of a list, null for an array. `named` has rows `NamedElement(position, slot)` with rising positions. For a list the slot has the type with `null`, and gets `null` if there is no such element. `others.tail` is the slot of a list with the elements from `width` on. `others.skipped` is the slot of an array or a list with the elements in gaps and, without a `tail`, those from `width` on, in their order. Each is null if there is none. | |
| `Split` | first, second: Slot, source: SlotId, at, fails | takes a loan of an array, a list or a slice and makes two of a `Slice`, with the same access: the elements before `at`, and those from `at` on. Both slots are temporaries. See [part 17](17-arrays.md#9-split). | if `at` is greater than the count, until an instance has proved that it is not |
| `ClosureBuild` | result, body, captures | `Capture { value: SlotId, source: PlaceId, use: Origin }`: the value came from the source by `Move`, `Copy` or `Borrow`, and `use` is a use of it in the arrow | |
| `InterfaceBuild` | result, delivery, value, access | a slot (`value: SlotId`) holding the value itself or a loan of it, seen through the interface | |
| `Widen` | result, from, to, value | converts the possible arms of a value to the destination union | |
| `Join` | result, parts: Run of Taken | one text from several parts. A chain of `+` between texts is one `Join`, and so is a template. A part is a text, a number or a truth value that was computed before, and it is not made into a text first. So the order of evaluation does not change, and a target can measure all parts before it copies. | |
| `Call` | result or null, target, inputs: Run of Taken | the receiver is the first input. The target is evaluated before the inputs. | by target |
| `Start` | | only in a body that gives a sequence, after the inputs are owned and before the first statement. Waits for the first request. If the sequence is closed before that, the `closed` edge releases the inputs. | |
| `Background` | value: SlotId | Takes the owned task for the thread ([part 9](09-concurrency.md#background-tasks)). Gives no result, cannot fail synchronously and does not suspend. | |
| `Await` | result or null, task: Taken | | yes |
| `Yield` | value: Taken | | |
| `Advance` | result, sequence: Slot, end: Block, waits | asks for the next item. `waits` is true for an `AsyncSequence`: then the step is a suspension, and the operation has the sequence while it waits. The operation takes the sequence. With an item it gives the sequence back and goes on after the block. At the end, the block `end` runs without the sequence. It contains a `Leave` as its last operation. | yes. The sequence is gone. |
| `Scope` | body: Block | owns the slots that name it. Every way out releases what is still owned. | |
| `Choose` | test: Operand, yes, no | both write the result slot, if there is one | |
| `Loop` | body, step | repeats until a `Leave`, which can be in the step too: a `do` has its test there | |
| `Protect` | body, handler or null, finalizer or null | Each block is one `Scope`. The handler has an error slot, which belongs to its scope and is full when the scope opens. With a finalizer, `pending` has an error while the finalizer runs. An error owes nothing, so no list releases these slots. It belongs to a scope outside that contains only the `Protect`. A pending return value is in the result slot of its `return`. | |
| `Leave` | exit | `ReturnExit(value)`, `BreakExit(loop)`, `ContinueExit(loop)`, `ThrowExit(value)`. `value` of a return is its [result slot](08-failure.md#result-slots), which was written before, or null if the body gives nothing. A finalizer that never ends normally can replace a return. Then the slot can have another type than the result, or there is none ([part 20](20-records-and-patterns.md#the-order-of-inferred-results)). | throw |

**Union conversion.** In `Widen`, `from` describes the storage of the incoming value and `to` describes the destination. Every arm that can be active here belongs to `to`. For example, after a test excludes `A`, storage of type `A | B | C` can supply `B | C`. A target converts only the arms that both types have. The interpreter treats an active arm outside `to` as a compiler fault.

An owned input gives an owned result. A loan for change must keep its storage and cannot pass through `Widen`.

A loan for reading gives a loan for reading. It names which arm is there and lends the value of this arm where it is:

    function either(x: A): borrow<A | B, x> { return x; }

No union has to exist anywhere, and the arm cannot change while the loan lives. The loan refers to the original, because a program can see which value it is: a `@reference` object has an identity, and an `Atomic` or a `Mutex` behind `A | B` has to be the one that was lent. A target may put a copy there only if no program can tell it from the original, as for a number. If the arm is an interface or a function, its loan is that of every interface value or function: the object that was lent, with its functions. So a `Tile` that implements `Shape` can be lent as `Shape | B`, although no interface value is stored anywhere. How a loan names the arm belongs to the target: a native one can keep a number beside the loan of the value.

A compound assignment uses a `Borrow` for change. Evaluate each index into a slot once before borrowing. Only places with a `TargetStep` name this loan temporary. No operation takes it. The [`replace value`](17-arrays.md#7-the-frontend) of the language does the same with the loan that is its first input: it writes the whole place and passes the loan on to nobody. While the loan lives, no other access can change the place or the path to it. Until the `Write` others can read the place, because the loan [waits](details/03-loans.md#a-loan-that-waits). A target needs no storage for this loan. It reads and writes the original place directly.

**Held places.** The language resolves the destination of an assignment before the right side, and an array before its index. A target can look for the place at the beginning or at the end, because the verifier shows with a pin that it is the same one: no operation between the two can change it, also no call through a loan that was made before. `s.red = value` is

    pin = Pin(s); value; Unpin(pin); Write(s.red, value)

and `a[index]` is `Pin(a)`, the index, `Unpin`, `Bound`, then the access. There is no pin for a place without a field or an element, and none if what comes between is a literal, a name or a field of a name, because it cannot change anything. A compound assignment has its loan, and an input for change has the loan that the call takes. Both wait. So a target can also make the loan directly before the operation that takes it: nothing has changed the place in between.

`Complete` permits use of the whole object. The object that a constructor builds is its result and has no `Complete`: it is finished when a `Leave` with a return has left the body, after every finalizer on the way. Release of the whole object, including its hook, is already due on failure after the last field was installed.

Not in core: a load of a constant, because a constant is an operand; `while`, `for`, `??`, `&&`, `||`, compound assignment, `using`, field initialization and default constructors, because lowering finishes them.

**Targets of a call**

| `Target` | Data |
| --- | --- |
| `InstanceId` | a selected function, method, constructor or operator in the target table of the body |
| `SlotTarget` | position in the interface of the first input |
| `ValueTarget` | a function value, as `Taken`, and `known`: the instance, the closure or the external operation that it is, in a template and in a body that the compiler runs also the place of a `code`, or null. Lowering reads the place before it evaluates the inputs, because they could change it. |
| `ExternalId` | the external operation |
| `BuiltInTarget` | one of the constants below, with the type it works on. For `replace value` that is the declared type of the place, and `view` says what the checker knows of the old value there, or null. Only verify reads `view`. |
| `RequirementTarget` | Head of the selected bound, receiver type, requirement declaration, method arguments and projected signature. This target exists only inside a proof. |
| `EvaluationTarget` | a compile-time request whose answer is not known in this body. Without the mark `made` it depends on open types, and only a template has it. With the mark it is a `code`, whose value is a function ([part 23](23-code.md)); a body that the compiler runs can have it too. |

Built in, one constant each in `types/builtins/operations`: create `Shared`, `Atomic`, `Mutex` and `Error`; `error text`; `weaken`, `upgrade`, `load`, `store`, `lock`; for [lists](17-arrays.md#7-the-frontend) `count`, `add`, `insert`, `append`, `append owned`, `pop`, `remove`, `clear`, `reserve` and `resize`; for lists, arrays and slices `exchange`, `part` and `part to change`; for every place `replace value`; for lists and slices of texts `join`; for [maps and sets](18-text-and-maps.md#7-what-a-backend-does-for-maps-and-sets) the operations in the table there; for [texts and positions](18-text-and-maps.md#5-how-the-frontend-does-it) the members in the tables there, and `units`, `code at` and `width` for a loop over characters. The type of `parse` is the number that it gives. Releasing a guard or an owner is not a call but part of a release.

The [template table](05-generics.md#5-from-a-template-to-an-instance) can hold a selected declaration applied to symbolic arguments. An instance substitutes those arguments and maps the id to the closed program table. An id in a published body always denotes a closed instance.

`RequirementTarget` and `EvaluationTarget` form the union `OpenTarget`. No body of the program contains them; `instances` replaces them. A body that the compiler runs keeps the place of a `code`, as an `EvaluationTarget` with the mark `made`, also if nothing in it is generic. If the evaluation reaches it, that is CODE03. Open types, holes and constants without a value do not occur in it either.

A function that is used as a value is a constant: `CallableConstant` of an instance or an external operation.

**Example.** `combine(first, await second())` with `first` read and the second input owned:

    t0 = Borrow first read
    t1 = Call second()
    t2 = Await t1
    r  = Call combine(t0, t2)

**`Indexed` in core.** A loop over a value with `Indexed<T>` has no operation of its own. It is a `Loop` with two calls: `count` before it, and `at` in the head of each round, with an error edge. If a type of the language implements it, the function behind the slot or behind the bound is an ordinary instance of a function without a receiver: its first input is the array, the list or the slice, lent for reading. So the concrete type of a delivery can be one of these three, and the implementation of a slot can be an instance whose `receiver` is null. The functions are in the last row of `modules`, where `language()` is true. That module has an empty name and an empty path. It is not in `programModules`, and a target gives it a name of its own if it needs one.

## 4. Order

A `Block` is a run of operations. They run in that order. `core/bodies/walk` defines what follows an operation: the next one, the first of a contained block, the error edge, or the destination of a `Leave`. Nothing else in the compiler knows it.

Lowering keeps the written order. An operand that is read later than it was written in the source is copied to a temporary at the place where the source reads it.

A full expression that owns temporaries has a `Scope` of its own.

## 5. Releases

**Edges.** Control leaves an operation by an `Edge { operation, way }`. The ways are `completed`, `failed`, `closed` while suspended, `left` for a `Leave`, `released` if a release after the operation ended with an error, `yes` and `no` into the blocks of a `Choose`, and `ended` into the block of an `Advance`. The end of a scope is the `completed` edge of its last operation. Everything that depends on how control got somewhere names edges, not operations: a call that failed did not produce its result, and a branch can end without having stored anything.

`Release { place, type, when, plain }`

| `when` | Meaning |
| --- | --- |
| `always` | the owner is there |
| `ByFlag(flag)` | a `Flag` decides. See below. |

`plain` is true if the release does nothing except to give the storage back. A target with a garbage collector skips it. A value of an implicitly copyable type has no release at all: it owns nothing, and its storage is that of the slot.

`Flag { scope, start, set, clear }` remembers how control got here. It has the value `start` when control enters the scope, also in a later round of a loop. `start` is true only for an owned input, which is there from the beginning. `set` and `clear` are lists of `FlagChange { edge, unless }`. If `unless` names another flag, the change happens only if that flag was not set before the operation of the edge. A release of an exit that depends on a flag clears it. That can be seen only if the exit belongs to another scope than the flag, and only [a result that a finalizer abandons](08-failure.md#what-the-rules-are-told) has such a release.

`ReleaseStep` is a `Release`, or `Either(flag, first, second)` if two paths acquired owners in a different order. The edges of the flag tell the two apart.

`ScopeExit { scope, edge, releases }`. There is one for each scope and each edge that goes out of it. An operation that can fail before `tx` is acquired and one that can fail after it have different exits. `releases` is a list of releases.

**Lists.** `ReleaseList { step, rest }` is a row of `Facts.lists`: the first release and the list after it. A list is the id of such a row, and null is the empty list. The order is the order in which the releases run. Equal lists have one id, so a target can compare them by identity and print one cleanup for many edges. Lists with the same end share it. The exits of a scope, both sides of an `Either` and the previous value of a `Write` are such lists.

In a function that acquires `n` owners and can leave after each one, the list of each exit is one release in front of the list of the exit before it. So there are `n` rows and not `n * n / 2`:

    const a = open(1);      // an error releases nothing
    const b = open(2);      // a
    const c = open(3);      // b, then the list of the line above

An edge that goes out of several scopes has one exit for each, inside out. A finalizer between two of them runs between their releases. `closed` does not enter a handler. So the `closed` edge of an operation can leave scopes that its `failed` edge does not leave. A target with `finally` and a target with jumps read the same table.

**Any length.** A chain of any length can be released: the release of a type that can contain itself uses no native stack that grows with the depth. Order, exactly once and errors are those of nested releases. Closing a task or a sequence is a call, so a chain of tasks in which each one waits for the next is as long as the stack allows. [Part 24](24-native-targets.md#8-releases) gives the types that this concerns.

**Expression statements.** An owned task from a stand-alone call is a [background transfer](09-concurrency.md#background-tasks). `Background` takes one task slot. No release of that task remains in the expression scope. Ordinary temporary cleanup still applies if evaluation fails before transfer. In the examples below `const t = start();` binds a task and leaves the duty with its scope.

**Scope of the closing rules.** The exits and possible failures below are checked for every target. Examples in which dropping a task runs its finalizers immediately describe a target with immediate close, such as Mojo, C# or Rust. See [part 9](09-concurrency.md#ending-ownership-of-a-task) for JavaScript and [part 15](15-iteration-and-async.md#3-async-generators) for early exit from an async loop.

**Releases that fail.** An operation of the source in a cleanup method cannot let an error out (DROP03). Closing a task or a sequence can still end with an error, from a written finalizer or from a task that the platform supplies, and so can a cleanup method that closes one. The error goes the way of any other failure: the rest of the same list is released, then the scopes around it, and a handler of the source catches it.

    try { const task = start(); } catch (error) { … }   // catches an error of closing `task`

The `released` edge describes this. An operation has one if control continues normally from it, the releases there can fail, and something outside needs to know what is left:

| Releases | State at the edge |
| --- | --- |
| at the end of a scope, on its `completed` edge | the scope is gone. The scopes around it have an exit for `(operation, released)`. |
| of a `Leave` | all scopes that it leaves are gone. The scopes around its destination have an exit. If it is a return, one scope has an exit that releases only the result slot of this return, because nobody gets it. [Below](#a-result-that-nobody-gets) is which one and when. |
| of the previous value of a `Write` | the new value is stored. The scope of the operation and those around it have an exit. |
| of the elements that a built-in operation such as `clear` takes out | the operation is complete. The same exits ([part 17](17-arrays.md)). |

If the last operation of a scope is a `Write` whose own releases can fail as well, the exit of that scope is for the first of the two points. For the scopes around it the lists are equal. A failure that is already on its way needs no edge: the lists of its `failed` edge stay valid, and the new error takes the place of the old one.

### A result that nobody gets

A return has stored its result, and then a release on its way out fails. The caller gets the error and not the result, so the result has to be released. It is released where the error stops:

| Where the error goes | The scope of the exit `(return, released)` with the result slot | When it runs |
| --- | --- | --- |
| out of the body | the root scope | after the list of the `left` edge |
| to a handler of the body, or it waits for a finalizer | the scope of the body of this region. If the return is written in its handler, the scope of the handler. | after the lists of all scopes that the return leaves inside of the region, and before the handler or the finalizer begins |

    function f(): Item {
        try {
            const t = start();
            return new Item(1);      // closing `t` fails: Item 1 is released now
        } catch {
            const m = new Item(2);   // and not after this one
            return new Item(3);
        }
    }

A return can have both exits, and more than one of the second kind, because another release can fail behind each region. On each path only the first of them releases it.

A `return` in a finalizer can have both for another reason. The finalizer runs after an error of an `await`, and also when the body is closed there. An error of a release goes to the handler around in the first case, and passes it in the second one:

    try {
        try { await step(); }
        finally { const t = start(); return new Item(1); }    // closing `t` fails
    } catch { … }                                             // Item 1 is released before this

What a target does with it, for every target the same:

1. The exit belongs to its scope like any other one: a list of releases for the edge `(return, released)`. It is not in the list of the `left` edge. A target must not add it there, because on the way without an error the caller, or the finalizer that waits, still needs the value.
2. The release of an exit inside of the body names a flag. The value can be gone already, because an inner region has released it. The target clears the flag with the release, as everywhere. The exit of the root scope has a flag only if the result can be lost further inside.
3. The handler can store another result, and its release can fail again, and so on. The list for each return is the one of its own exits. A target that says with a variable which list applies has to set it before each release that can fail, also in a handler or a finalizer that a failed release has led to. It must not rely on what the variable had before the region.
4. A target with `finally`, like .NET or JavaScript, runs the list between the cleanup of the scope and the handler of the region: in a `catch` around the cleanup that releases and throws the same error again. It cannot put it into the written handler, because that also gets other errors. If this release fails as well, its error goes on in place of the first one.
5. A target with jumps or with results for errors, like Mojo or Rust, has a block on the edge from the failed release to the handler. It runs the rest of the lists of the scopes that are left, then this list, and then goes to the handler. The error of a later release takes the place of the earlier one here too.
6. A target whose own language ends values at the end of a scope or after the last use must not do that with the result slot. The slot lives in the root scope, and only the exits of the core say when its value ends.

The object of a constructor is no such result. It belongs to the constructor until this has returned, so it stays while the error is inside of the body, and the handler can go on with it.

A value that has to be finished cannot be released, so there the return is FINISH02.

### Which releases can fail

A release can fail if the cleanup of its type reaches a task, a sequence, a function, an interface value or an open type, or a hook that can. For a hook, `fails` of its body says it (section 6). A target skips the edge if the closed type has nothing to close. `fails(operation)` says it separately, because the rule for cleanup methods looks at written failures only.

**A known function.** The verifier can prove that ending a particular function value cannot fail even when another value of its type owns a task. `Facts.ends.at(slot)` gives this proof for a whole owned slot. It names the closure that supplied the value, or a function without an environment. No proof means the ordinary rules for the type apply. This fact also applies when the slot supplies an owned capture to a known closure. It says nothing about the value of an input or a field after a write. See [part 8](08-failure.md#2-which-operations-can-fail).

**Closing.** A body that is closed while it waits cannot go on. The `closed` edge goes out of all scopes and enters no handler around the suspension. This stays so if something on the way fails:

- An error of a release, or an error that a finalizer lets out, takes the place of the one before. It passes the handlers around the suspension as well. The remaining finalizers and releases run, and the last error arrives at whoever closed the body.
- A `try` with a handler that is inside a running finalizer works as always, because the suspension is not in it.
- A finalizer around a suspension can therefore let an error out while the body is closed. Its operations that can fail have exits for all scopes around it, also for those outside of a handler that catches the error at other times.
- A `break` or `continue` ends the close only if the destination is outside the finalizer that is running because of the close. The change takes effect on arrival after the loop or at its step. A release that fails on the way still belongs to the close. Handlers work normally after arrival. Verify rejects any reachable further suspension (CLOSE01), including one reached through a loop back edge.
- The `failed` and the `closed` edge of one operation have the same list in every scope that both leave, because in both cases the operation has taken its inputs and given no result.

        try { const child = start(); await other(); } catch (error) { note(1); }
        await last();      // not reached while closing, also if closing `child` fails

In this example the `break` exits the inner finalizer and its loop. Execution remains in the outer finalizer that is unwinding the suspension. Its error bypasses the handler, so the second wait cannot run during close.

```ts
try {
    try { await step(); }
    finally {
        while (condition) {
            try { work(); } finally { break; }
        }
        throw new Error("outer");
    }
} catch (error) { note(1); }
await last();
```

**Finalizers.** `continuations(protect)` lists the edges that wait while the finalizer runs, each with the slot that holds its value, and where each goes afterwards. If the finalizer leaves by itself, the exits of that `Leave` contain the release of the waiting value.

A target can use an unusual value of the place itself as the flag, if it has one.

## 6. Verified bodies

`Body.result` says what the body gives: `Result { type, content }`, or null. Where a value waits is said by the `Leave` that returns it.

`Verified` owns a `Body` and adds facts. Only verify creates one. Evaluation, instances and `Program` accept nothing else.

| Query | Answer |
| --- | --- |
| `exits(scope)` | its `ScopeExit` rows |
| `continuations(protect)` | the edges that wait for its finalizer |
| `replaced(write)` | first store, or the list of releases for the previous value |
| `ends.at(slot)` | the known supplier of a function with a nonthrowing release, or null |
| `flags()` | all flags with the edges that set and clear them |
| `fails(operation)` | a boolean. Can this operation leave through the error edge, with the effects of the called function included? An operation that cannot fail can still be followed by a cleanup: on normal ends, on every `Leave` and on close. |
| `fails` of the body | The [fixed point of part 8](08-failure.md) distinguishes no escaping error, an error only from a release, and an error from a written operation as well. The last two give the published boolean `fails` and give a call its error edge. The errors of a task or a sequence stay inside. |
| `reached(operation)` | can control enter this operation on any verified path |
| `completes(operation)` | can control reach what follows it |
| `live(operation)` | places that live across a suspension, and whether each is an owner |
| `spare(copy)` | for a copy that a reading input gets: the place stays as it is until the call has ended, so a target can pass the place and make no copy ([part 3](details/03-loans.md#copies-for-inputs)) |

The facts of every operation stay addressable by its id. With no previous release, live place or waiting continuation, an operation is either unreachable or has one of the four combinations of failure and completion. The five immutable answers can be shared across operations. These shared answers use empty runs starting at zero. An empty run names no row.

A target emits only reached operations. An unreached operation supplies no call, external dependency, suspension point, live frame place, background transfer, observer or target diagnostic. A reached operation can still have no continuation. For example a nonreturning call has to execute, including evaluation of its inputs. The operation id of each stays valid.

`Verified.nextReached(start: uint32): OperationId | null` returns the first reached operation at or after `start` in row order, or null at the end. Start at zero and continue at `id.position + 1`. The walk uses `Verified.reached(id: OperationId): boolean`, the single read of the published entry fact. A reader in written order asks the latter about the id in that order. A block writer stops at its first unreached operation and discards pending expressions.

A structural analysis that needs every position names its bound `allOperations`. Block outlines, definition counts and the layout of a complete type need even the rows that cannot run. The body and its facts retain the same positions. The walk allocates no list of reached positions.

`fails(operation)` is about one operation, and a target reads it where it writes that operation. `fails` of a body is read where no operation calls it: at a release, for the cleanup method of the type. Neither follows from the other: a handler can catch the error of an operation, so that the body does not fail, and a body whose operations all succeed fails if the release at its end does.

A body is not written twice. Lowering fills `BodyRows`; `Body` takes them over, and whoever has a `Body` can only read it. The same holds for `Facts` and `Verified`, and for `ProgramRows` and `Program`.

## 7. Program

Read only. All lists have a stable order that depends only on the sources, and not on the platform that runs the compiler. The names below describe the queries; lists are the public tables of `ProgramRows`.

The program owns the rows. It lends declaration names, class, record and
interface layouts and cleanup plans for reading. For example, `classLayout`
gives `borrow<ClassLayout | null, this>`. Keep a loan while using a row.
A copied id, position or `Run` still refers to the same program.

| Query | Answer |
| --- | --- |
| `modules()` | key, path for display |
| `types()` | The type store of part 1. Types of closed bodies contain no variables. |
| `classLayout(type)` | `ClassLayout { origin, type, name, form, fields, requiresFinish }`, also for a class that only a signature or type argument mentions. `requiresFinish` is true when the declaration itself requires explicit completion. Propagate this fact through the owned edges of `TypeContents` to include contained obligations. `form` records reference identity, the library category and whether objects can be compared. `form.external` is the id the target gave the class or null. |
| `recordLayout(type)` | `RecordLayout { type, fields }` in the field name order of the [record type](20-records-and-patterns.md). |
| `fieldsOf(type)` | The same `Run<Field>` as in the class or record layout, or null for other types. Each field has a name, type and content. `frozen` records `readonly` so a target knows what outside code may change. `restricted` records `private` from the field declaration, independently of `frozen`. At the declaration a target must report a missing or differently typed public field on its native type. Private fields describe internal state. Record fields have no declaration origin and both flags are false. |
| `interfaceLayout(type)` | `InterfaceLayout { origin, type, name, external, requirements }`, also for a closed interface that only a signature mentions. Each slot has a `Requirement { external, signature }` in declaration order. Its `CallSignature` has the closed interface as receiver, the declared modes, substituted result and completed result origins. It exists even when the slot has no calls and no delivery. The interface and each requirement have their own `external` id or null ([part 24](24-native-targets.md#9-interfaces-of-a-library)). |
| `cleanup(type)` | `Cleanup { type, hook or null, parts }` in release order, or null if a release is plain. A part is a step and its type; an array has one part for all elements, last first. A type that contains a function or an interface value has a row, even if no closure and no class behind the interface owns anything. A target may leave such a release out. |
| `sendable(type)`, `shareable(type)` | whether an explicit native bound required and obtained this proof for this closed type ([part 9](09-concurrency.md#6-threads)). An absent proof answers false. |
| `copies(type)` | whether `copy(x)` is allowed for a value of a closed type. An implicit copy needs more, so a type with an implicit copy answers yes too. It is the rule of the check, recorded when the type gets its layout. A target never works it out from the fields: a class without `Copyable` has no copy, whatever stands in it. How a copy is made stays with the target. The table below has the answers |
| `constants()`, `constant(id)` | module, `owner`, name, type and value of a module constant. `owner` is the declaration of the class in which it stands ([part 13](13-modules.md#constants-of-a-class)), as in the key of an instance, and null for one of the module itself. Two of one module can have the same name if their owners differ |
| `value(id)` | scalar with domain and bits, text, pattern with its text and its flags, absence, aggregate with components, filled array, or the target of a function |
| `instances()`, `instance(id)` | `Instance { module, name, application, form, signature, body }`. `application` has the closed type of the class that a method or a constructor belongs to, and the closed type arguments of the function itself. The form has two answers that do not depend on each other: `waits`, whether the body can wait for a task, and `yields`, whether it gives a sequence. An async generator has both. |
| `closure(id)` | owner, signature, form and body of an arrow. The owner is the instance that the arrow is written in, also for an arrow inside of an arrow. The form is that of an instance. |
| `delivery(id)` | class type, interface type, and one instance for each slot of the interface |
| `externals()`, `external(id)` | module, `declaringClass`, name, `overload`, `application`, signature and rules. One row per closed application. `overload` is the zero-based position in the complete source family in the declaring module or class, including unused declarations. A sole declaration has position zero. A free function has no declaring class. For a class member, `declaringClass` names its declaration even when no application of that class needs a layout. Read the name with `nameOfDeclaration`. Only instance methods and constructors have an applied owner. Only instance methods have a receiver. `constructs()` identifies a constructor. A static method has neither an applied owner nor a receiver and keeps its declared result. Several rows can have the same id in their rules, which is the one by which a target links the function. Whether it writes one body for them or several is its own choice. The receiver is the first input, and a constructor has its class as result. A call through a function value that is known names the row, too. An interface slot leads to an instance. A supplier from a library uses the forwarding body of [part 14](14-descriptions.md#9-use-of-the-answer). The rules have the id, the effects of the operation, and those of each input. |
| `entries()` | exported name, module and instance, for each root |
| `main()` | instance of the program, or null for a library |
| `attributes` | [Checked attributes](target-access/27-attributes.md) indexed by subject origin and member or parameter position, with the marker site and constant arguments. |
| `site(origin)` | package, module path, start and end in the source, in units of UTF-16 |
| `position(module, offset)` | `Position { line, column }` of an offset in a module, as `site` gives it, both from 0. A column counts units of UTF-16. Whoever shows them to people adds one to each. |
| `name(id)` | the written name of a slot, and where it is declared |

**Which types have a copy.**

| Type | `sendable(type)`, `shareable(type)` | whether an explicit native bound required and obtained this proof for this closed type ([part 9](09-concurrency.md#6-threads)). An absent proof answers false. |
| `copies(type)` |
| --- | --- |
| number, `boolean`, `string`, absence, `RegExp` | yes |
| class | yes if it is `Copyable` or `ImplicitlyCopyable`. The check of the declaration has looked at the fields: a loan for reading can be in such a class, a loan for change cannot |
| record, union | yes if each field or member has a copy. A program can still copy the active member of a union without one, after a test has excluded the others. The place then has the type that is left |
| `Shared`, `Weak` | yes: a further owner or a further observer |
| array, slice, view, list, map, set, function, interface value, `Mutex`, `Atomic`, `Guard`, task, sequence, `Error` | no |

A type without a layout, such as a number, answers by its kind. The others are recorded with the layouts, which cover every type that a slot, a place, a signature or another layout of the program names. They also cover the types an operation needs for release. An assignment, a conditional assignment or `replace` can release a value whose narrowed type occurs only in the view of the operation. When collecting the layouts of a function or an arrow, `program/applications/demand` takes this type from the store of the statement or the input of the replacement call. A class, a union or a record that is not among them throws.

A signature is the closed one that callers see. Its types can be missing in the body: with `class Box {}` and `function* run(): Sequence<Box> {}`, the body of `run` gives no value and names no `Box`, and that of an `async` function has the type inside the task as its result. So `Source.define` in `program/applications/translation` asks for the layouts of the signature after those of the body. `Source.translate` alone is for a constant or a question, which has no callers. An instance of a generic function needs nothing more: the call or the value that asks for it has the types of its closed signature.

`CallSignature { inputs, receiver, result, content, origins }`, and `Input { type, content }` with the same `Content` as a slot. `origins` is the result binding of the declaration, for clients that show or check the contract. `receiver` says that input 0 is the receiver. An origin names the receiver by null, and counts the inputs after it.

Instances, classes, class fields, module constants and externals have an `origin`: their declaration. `site(origin)` works for them as for operations.

A closed instance appears once for each distinct declaration, owner type, arguments and place of an `ast` argument ([part 23](23-code.md)). Only what a root can reach is in the program.

**Filled arrays.** `FilledConstant { type, changes: Run<ChangedElement> }` is an array in which every element has the zero value of its type, as after `ArrayFill`, except the ones that are listed. `ChangedElement { position, value: ConstantId }` rows are in `ProgramRows.changes`. The positions of one constant rise strictly and are below the length of the array. A listed value is not the zero value. An array of which at most half the elements are zero is an `AggregateConstant`, so each value has one form.

**What a client can hold.** A backend sees the types of `core`, the rows of `types` and the queries above. It never needs syntax, bindings, headers or typed bodies.

| Identity | Where a client gets it |
| --- | --- |
| instance, constant, external, module | the lists of `Program`, and targets and place roots in a body |
| closure, delivery | the operations `ClosureBuild` and `InterfaceBuild` |
| type | slots, places, signatures, layouts. A client never forms a type. |
| slot, place, operation, flag | the body that contains them. They mean nothing in another body. |
| field | its position in `ClassLayout` or `RecordLayout`. No declaration identity leaves the frontend. |
| origin | an operation or a declaration. `site(origin)` locates it. Use a declaration origin to look up its attributes. The instance it belongs to is the one that owns the body. |

**Nesting.** A target with expressions can write an operation at the place where its result is used. `nesting(verified)` in `program/reads/nesting` answers for each temporary whether that is correct:
1. The temporary is written by one operation and taken or read once, in the same block. A `Write` of the whole temporary is such an operation.
2. Every operation between the two is itself nested in the operation that uses it, in the order of its inputs. `Pin` and `Unpin` do not count, because they do nothing.
3. No operation between the two can change a place that the using operation reads as an earlier operand. An operation reads its operands when it runs, but `x + f(x)` in a target reads `x` first.
4. The temporary occurs in no release that is not plain, and does not live across a suspension.

**What nobody uses.** `spares(operation)` of the same answer says that a backend writes nothing for an operation: a `Test`, a `Not` or a loan for reading whose result no operation, release or suspension uses, apart from operations that are left out themselves. They cannot fail and have no effect. Such a `Test` is in an instance as a read for the [verification](05-generics.md#5-from-a-template-to-an-instance). It keeps its number, and so does every operation that the facts name. The `Bound` beside it, a call that makes the operand and a release are operations of their own and stay. For the rules above it does not count.

A `Choose` whose two blocks consist of nested operations and a last write to the same temporary counts as one operation that writes it: `test ? a : b`. The same holds for a `Scope`, if no way out of it has a release that is not plain. If other operations come before the nested ones in such a `Scope`, they stay before the use. So the test of `if (i === 3)`, which has a scope of its own, can be written in the `if`.

The rules assume a target that evaluates inputs from left to right. A backend can still give a nested temporary a name, for example to check its range. Then it names those that are nested before it in the same operation as well, because their order would change otherwise.

`lateNesting(contents, verified)` answers the same for a target that passes places and reads them only when the operation runs. The answer is also right if the target reads some of them earlier. For each nested expression it follows which slots the expression still refers to, since when, and what it needs of each: only which place it is, the way to that place, or the value. The expression is not nested if this can have changed before its use:
1. A write to the slot or into it, or a move out of it, changes all three.
2. If the way leads through a loan in a field, or through a loan in a variable that is not an input of the function, any write and any outside code between the two can change the way and the value. If somebody has a loan of the slot for change, outside code can change them as well.
3. The using operation itself can change a value before it reads it, if it runs outside code, or releases the previous value of a place before it stores. The place of an operand, with its indexes, is known before that code runs.

A field of a `@reference` object, the value in a `Shared` and the inside of a guard need no rule of their own. What an owned object contains changes only by an operation on the slot that owns it, or through a loan for change of that slot:
- A `@reference` object has one owner. It is copied neither silently nor with `copy` (CAP02, CAP04), a function cannot keep an input and also return it (LOCAL01), and a constructor cannot give `this` away (FIELD03).
- The value in a `Shared` cannot be written (FIELD06) or lent for change (ACCESS01). `Atomic` and `Mutex` change by operations, which are calls.
- A guard is alone in having its value, is not the root of a longer place while it is a temporary (LOCK01), and is not returned (BIND02).
- An external handle has no fields and lends nothing of its inside.
- A loan that a call returns comes from an input with a loan, which the expression keeps, or from a constant.

So the time of the last operation on the slot, and whether the slot is lent for change, say enough. A temporary that is used once is not lent for change to anybody else.

A conversion that changes nothing is a read of the place. The result of a call keeps what the inputs with loans refer to. An expression that refers to more than eight slots is not nested.

**Numbers and order.** `BodyList` gives instances and closures one number, and `SlotSpace` gives each slot of each body one. The result slots of a body share the number of its result. `Outline` numbers the blocks of a body: the root is 0, and a block has a larger number than the one around it. `written(rows, root)` lists the operations in the order of the source.

**Reach.** `Reach(program, entries)` marks the instances, bodies, closures, constants and external operations that a list of entries needs, and which of them another module than their own uses. It follows calls, function values, the implementations behind an interface, module constants and releases. Mark the selected entry instances in order, then follow the release of each owned outward result from its `Entry.root` before visiting the bodies. Use the closed signature of the instance. A borrowed result transfers no ownership. A built-in call can release elements even when the body has no step for releasing the collection. Follow the release of the element or mapped value from the module of the call, including the hooks of its parts ([part 24](24-native-targets.md#2-who-reaches-what)).

**Grouping by module.** On request `ReachedModules(program, reach)` groups reached functions and module constants by their defining module, in program order. A target can include a module for another reason, such as an export or a struct. It takes each selected group once in module order. This temporary index adds no table to the program or to `Reach`. Each target chooses how to write constructors, closures, names and files.

**Contents of a type.** `TypeContents(program)` answers for each closed type whether a value has loans for reading, loans for change, functions and interface values. A loan counts also if it is inside of what another loan, a `Weak` or a `Guard` refers to, because a target may have to write its origin into the type. Functions and interface values count if the value owns them. `group(type)` is the group of types that contain each other by ownership, or null. A `Weak` and a loan do not own. A field leads back to its class if the type of the field has the same group.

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
| `released(type)` | a value of the type while it is released |
| `outside` | everything that external code gets or gives |

An edge goes from a loan to what comes from it. It says three things.

`same` says that the edge gives on the very same loan: what a program does through the loan at the end, it does to what the loan at the beginning refers to, as a whole. Without `same` a new loan begins at the edge, of the place or of a part. Then a write to the whole of the new loan is only a change of a part of the old one.

`place` is the place that a `Borrow` or the plan of a release in a body lends: the body, the place, and `steps`, the number of the last steps of the place that belong to the edge. These are the steps after the last `TargetStep`, or all of them. Such an edge is never `same`, also if the place is a whole variable, because the loan begins there.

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
| an operation of a list that releases elements | the list | `released` of the type of the list | `same` |
| the hook of a type | `released` | the receiver of the hook | `same` |
| an operation that lends an element, an entry or a slice | the list, the array, the map or the slice | the slot with the result | a part |
| `Split` | the whole | each half | a part |
| a release | `released` of the whole | `released` of a field, of the elements, of an arm or of the content | a part |
| a release of a function value | the capture that owns its value | `released` of its type | a part |
| a release of a value of an interface | `released` of the interface | `released` of the class | a part |

A function value can also come from outside or go to an outside caller. For every closed function type that crosses in either direction according to [part 24](24-native-targets.md), join its inputs and result with `outside` in both directions, once per type. This includes a function in another value and the inputs and result of a function that crosses. Every backend uses these nodes. Neither caller can know which body a value of this type will name. A type used only inside the program keeps just its local connections.

A call through an interface can reach an implementation from outside. When there is no delivery in the program, its member inputs and result use `outside`. With a delivery, a missing member is an internal error. If `Outside.gives` also holds for the interface, a loan passed as an argument can go to both destinations and a borrowed result has both sources. The receiver is the object of the interface value.

For each operation, check the edges just added for its own result slot or slots, including both halves of a split. Each loan result must have an incoming edge from this operation or start directly at a constant or an absent value. `Pin` only holds a place stable. An earlier edge to the same slot cannot satisfy this check. A missing edge is an internal compiler error. Inputs, fields, interface views and the shared result node of a body are outside this check.

The scan names every operation. An operation without a loan edge has one of these reasons.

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

All targets use `LoanFlow`, and none has a calculation of its own. What a backend adds is what depends on its platform: which edges it follows, and which form a loan has. The content of a slot or a field says whether its loan is for reading or for change.

**Loans of a body.** `LoanSources(program, contents, code)` answers for one body:
- `of(slot)` lists the slots to which a loan in the slot can refer. An input or a capture that holds a loan stands for what the caller has lent.
- `lastUses(code, outline)` gives for each slot one more than the position, in the block of its scope, of the last operation that uses the slot or a loan of it. Zero says that there is none. A number above the size of the block says that the slot is needed until its scope ends. A release of a slot that holds a loan counts as a use at the end of the scope of that slot, except if it is plain.
- `lastOperations(code, outline)` gives one more than the identity of a single last operation, or zero if it cannot name one. Use the same slots and loans as for `lastUses`. Compare uses in written order, including uses in the same statement. A spare copy can name its original place until the reading call has ended. Count its use at the call. `Fillers.inputCopy` identifies the temporary, including through a widening, for both the verifier and this calculation. A use in a scope or an arm of a choice can be last. A loop can repeat an earlier use and a protected region can leave by a different way. Give no answer if either is between the operation and the scope of the slot, if a use is outside the scope or if a non-plain release of any of these slots must be counted. With uses in both arms of a choice, only the last in written order can be named. The answer gives no permission to move a borrowed value or to omit a release.

The connections between loans ignore the order of the operations. A variable that gets two loans after each other refers to both. So they can name too much and never too little. For a call they use the origins of the signature. If the callee is a function of an interface, every input counts. A call that gets a loan for change of a type that holds loans can put the loans of its other inputs there. If two slots have the same loan for change, or values that contain it, what is put in through one of them counts for both. A function cannot put its inputs or captures anywhere (ORIGIN02), so a function value does not count here. So a slot that can hold loans and was itself lent for change also names itself.

The [C# design](https://github.com/tsoniclang/tsonic-csharp/blob/main/docs/design/HLD.md) uses `LoanSources` within a body and `LoanFlow` across bodies to select storage for loans. The Mojo target uses `lastOperations` to transfer a narrowed optional on its last read.

**Two loans of one call are separate.** No answer is needed: verify has proved for every body in the program that nothing overlaps a loan for change while a call uses it, neither another input of the call nor anything the inputs refer to. A backend relies on it for two inputs of one call. It does not rely on it for two operations of which it changes the order.

**Text for people.** `textOfInstance` gives `combine<int32, Point>` or `Box<string>.get`, and `textOfType` the text of a type. An argument that is a type constructor has the name with which it is declared: `probe<Box, boolean, 3>`, or `Fixed` for an alias that fixes some of the arguments. `ProgramRows` keeps the name of every class, interface and alias that a closed type names, also if nothing has a value of it, and of every class with a constant. A text has at most 64 types and then `…`. It identifies nothing: two classes of different modules can have the same text.

### What only a native target asks

Who reaches the loop of the thread or a constant that is made once, what can lie in the frame of its function, which owners can reach another thread, and the other questions of .NET and Mojo have their answers in [part 24](24-native-targets.md).

**Start and end of a program.** An uncaught error ends the program with exit code 1. For an error of the language or the program the report on the error output contains a line `Error: <text>`. A platform library error can keep its platform name. The platform may give the location and trace before or after the line. This keeps the program's message and exit code portable while preserving the platform's diagnostics.

## 8. What each stage uses

| Stage | Writes | Reads |
| --- | --- | --- |
| lowering | `Body` through the builder | typed bodies |
| verify | `Verified` | `Body`, `core/bodies/walk`, signatures |
| instances | a new `Body` with closed types | `Verified` of a template |
| evaluate | values | `Verified`, `core/bodies/walk` |
| program | `Program` | all of the above |
| backend | its own tree | `Program` only |

## 9. Tests

1. A test client writes bodies by hand through the builder. Lowering is not needed for it. Verify is tested with the smallest body for each rule, and a backend with the smallest body for each operation.
2. A check that runs only in tests compares every `Body` with the statements of sections 2 to 5: temporaries written once, taken inputs are temporaries, slots used inside their scope, types of steps, one `ScopeExit` for each way out.
3. The same bodies run in the evaluator and as emitted JavaScript, and the results are compared.

## 10. Decisions

- One `Copy`. The closed type decides what it does, and `written` keeps the difference that templates need.
- `Choose` has two blocks. A chain is walked by a loop, and a backend can print a switch.
