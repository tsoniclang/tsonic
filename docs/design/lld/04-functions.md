# 4. Functions

How bodies, calls, function values and control look in JavaScript. The rules are in parts [2](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/02-functions.md), [6](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/06-closures.md) and [8](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/08-failure.md) of the specification. `layout` decides, once for the whole program, how values and loans are represented. `emit` translates one body after the other and asks `layout`.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| layout/model/view | the names in an interface value: its fields, and for each interface the functions of its tables | the functions themselves |
| emit/frame/source | the body that is translated: its rows, its number, nested temporaries, the answers of `layout` about its slots. Read only. | |
| emit/frame/storage | for each slot the expression of its variable, its key and its array. These expressions can be used more than once. | |
| emit/slots/levels | the blocks of `Outline` and the `try` blocks of `regions` as one tree | |
| emit/slots/plan | what is known about a body before it is written: the answers of `Outline`, `exits`, `regions` and `homes` | |
| emit/control/depth | whether the blocks of a body are nested too deep, with those of its closures | |
| emit/slots/homes | for each slot the block and the operation where it is declared, and whether it is a constant | |
| emit/slots/variable | for each operation or `try` the slots that are declared before it | where a slot belongs: `emit/slots/homes` |
| emit/frame/expression | short functions that add one expression to the tree, and the block that only gives one | |
| emit/frame/frame | the state of one body: the binding of each slot, open expressions, the statements written so far | |
| emit/slots/result | gives the value of an operation to its slot: an open expression, a declaration, an assignment or a statement | |
| emit/operations/compute | the operations that compute a value: their operands, the check, the result | how a number is computed |
| emit/values/number | arithmetic, comparison, conversion and their checks, and the smallest and the largest number of an integer type | places |
| emit/control/part | a complete block with the values that it ends with, and two of them as one test | |
| emit/operations/call | calls, inputs, results, the operations of a resource | the operations of lists and texts |
| emit/operations/closure | the expression for each capture, and the release of a closure | the body of the closure |
| emit/values/view | interface values, the names in their tables, and how a function gets the value inside | |
| emit/adapters/table | the constructor of the interface values of one class, with its table: the functions of the class and its release | how an interface value is made and read: that is `emit/values/view` |
| emit/operations/parts | `Unpack` and `UnpackList`: the parts of a value in the variables of their slots | the scope of a pattern, defaults and releases: lowering writes them as operations |
| emit/values/pattern | patterns and matches ([section 13](#13-regular-expressions)) | reading a pattern |
| emit/control/control | `Choose`, `Loop`, `Protect`, `Leave` | |
| emit/body | one body: operations in order, and the operations with blocks | |

The files for values are in [part 2](02-values.md#1-files), those for loans and releases in [part 3](03-loans-and-releases.md#1-files).

## 2. Operations

Every operation of core has a row. An operation without a rule here is an internal error and never left out: the compiler checks that no case is missing.

| Operation | Output | File | Section |
| --- | --- | --- | --- |
| `Move` | the value of the place | transfer | [3.6](03-loans-and-releases.md#6-moves-stores-and-exchange) |
| `Copy` | the value, or a copy of the type | transfer | [2.10](02-values.md#10-copies) |
| `Borrow` | the value, the object, or a base and a key | transfer | [3.3](03-loans-and-releases.md#3-which-form-a-loan-gets) |
| `Write` | `x = v;`, with the release of the old value | transfer | [3.6](03-loans-and-releases.md#6-moves-stores-and-exchange) |
| `Pin`, `Unpin` | nothing | body | 8 |
| `Arithmetic`, `Unary`, `Convert` | the operator and the wrapping of the type, with a check in place if it can fail | number | 12 |
| `Compare` | `===`, `<` and so on; for texts `compareText`; for objects of a `@reference` class `===` | compute, number | 12 |
| `Not` | `!x` | compute | |
| `Bound` | `if (i >= n) throw bounds(…);` when `check(test)` holds | compute | 11 |
| `Find` | `m.get(k)`, `m.has(k)`, or `entry(m, k, …)` if it fails without an entry | map | [2.8](02-values.md#8-maps-and-sets) |
| `Test` | a comparison with `null`, a `typeof`, or a comparison of the tag | union | [2.4](02-values.md#4-absence-and-unions) |
| `Begin`, `Complete` | one object literal, or an object whose fields are assigned | build, literal | [2.3](02-values.md#3-classes-and-records) |
| `ArrayBuild`, `ArrayFill` | `[a, b]`, `new Array(n).fill(0)`, `new Uint8Array(n)` | array | [2.5](02-values.md#5-fixed-arrays) |
| `Unpack`, `UnpackList`, `Split` | read the source slot and put the parts into the variables of their slots | parts, slice | 10 |
| `ClosureBuild` | an arrow, with a property `release` if it owns something | closure | 6 |
| `InterfaceBuild` | `new Circle_view(circle)` | view | 7 |
| `Widen` | nothing if the form is the same, else the value with a tag or without it | union | [2.4](02-values.md#4-absence-and-unions) |
| `Join` | `a + b + c` | text | [2.7](02-values.md#7-text-and-positions) |
| `Call` | section 5; operations of the language in part 2, patterns in section 13 | call, list, map, text, shared, unknown, pattern | 5 |
| `Start`, `Await`, `Yield`, `Advance`, `Background` | native await, yield, iteration or transfer to the thread | suspend, body | [part 5](05-tasks-and-threads.md) |
| `Scope` | nothing, or a `try` if something has to be released after an error | scope | 8 |
| `Choose` | `if`, `? :`, `&&`, `\|\|` | control | 8 |
| `Loop` | `for (;;)` | control | 8 |
| `Protect` | `try`, `catch`, `finally` | control, handler | 11 |
| `Leave` | `return`, `break`, `continue`, `throw` | control, scope | 8 |

An operation that `spares` names has no output.

## 3. Instances

- Each closed instance is a function of its own in the module of its declaration. Each closure is an arrow in the function that builds it.
- **A function made by `code`** is an instance like every other. It has no place in a source, so its messages name the place of the `code`.
- **`Quoted` and `OpenCompute`** belong to `ast` and to generic definitions. No closed program has one, so each is an internal error.
- No function has a type as an input, and none looks at types while it runs.

`writeBody(frame, source, plan)` gives the function of the output with its form: plain, generator, async or async generator. Functions and closures use it in the same way.

## 4. Order of reading

`emit/body` goes over the operations once, in order. It keeps a list of **open expressions**: the results of nested temporaries (`Nesting` in Program) that no operation has used yet.

- An operation with a nested result adds an expression to the list. Its own nested inputs are the last entries, and it takes them from there.
- An operation takes as many entries as it has nested inputs and reads them from left to right. A nested loan with a key that is passed has two entries, the base and the key.
- If an operation needs the object of a nested input twice, all entries get a name before it takes them.
- An operation that becomes a statement first gives a name to every open expression, in order. So everything runs in the order of the operations. An open expression that is a constant or a variable that nobody assigns again stays open.

An operation has no output either if the frontend says that nobody uses what it computes (`spares` in `Nesting`): a test of which an instance knows the answer, and what only this test reads. `emit/slots/homes` does not count such an operation as a use, and `emit/body` passes over it. The check of an index before it is an operation of its own and stays.

An operation that control cannot reach has no output: `emit/body` ends a block after the first operation that does not complete, and drops the open expressions, which are names and constants. In `return two(1, stop())` with `stop(): never` the output is `stop();`. If the operation is itself an open expression, as in `return 1 / 0`, the operations that use it are written. A side of a branch that does not complete can be without a value.

There is no recursion over expressions. The printer does recurse, so an expression that has more than 100 others inside each other gets a name. A chain of any length works. An arrow counts as the highest expression in its body, and has it inside. So expressions around closures in closures do not add up either.

| Case | Output |
| --- | --- |
| result nested | part of a larger expression |
| result not nested, written once | `const name = …` |
| slot written several times, first where it is declared | `let name = …` |
| slot written first in an inner block | `let name` before the operation that contains the first write |
| result not used | `…;` |

A check needs its value twice, so the value gets a name:

    const sum = a + b;
    if (sum !== (sum | 0)) overflow("Add", site, 120, 125);

## 5. Calls and results

**Calls.** The function comes first, then the inputs in their order. A loan with a passed key is two inputs.

| Target | Output |
| --- | --- |
| instance, function without a body | the binding from `emit/frame/link` |
| function value | the value |
| position of an interface | `shape.draw(shape.value, …)`. The interface value is used twice, so it gets a name first. |
| create `Error` | `new Error(text)` |
| `message` of an error | `error.message` |
| operation of a list or a text | [part 2](02-values.md#6-lists-and-slices), sections 6 and 7 |

If the function returns a loan with a passed key, it gets the array for the key also if the result is not used.

The operations of a `Shared`, a `Weak`, an `Atomic` and a `Mutex` are in [part 2](02-values.md#9-shared-weak-atomic-and-mutex).

**Returns.** A body can have several result slots (part 8 of the specification, section 4), and a `ReturnExit` names one. If every write of a result slot is followed by the `Leave`, the value is written in the `return`, and the slot has no variable. If a release comes in between, the value gets a name first. The object of a constructor that is one literal ends at the `Leave`, so it is written in the `return` too.

## 6. Function values

An arrow is emitted where it is built and uses the variables around it. There is no environment object.

| Capture | In the closure |
| --- | --- |
| loan of a place | the place itself. A base or an index that could be assigned later is put into a constant first. |
| copy of a value that neither side changes | the original variable |
| other copy, or a moved value | a variable of its own beside the closure. In a loop every round has its own. |

`emit/body` writes the body of the closure with a frame of its own in the same module. `emit/operations/closure` puts the expression from the slot of each capture into the storage of that frame. The source place of the capture tells which place to keep when the slot holds a loan.

**A loan.** The compiler makes a temporary with `Borrow` for a captured place. A core body can also move a loan from a variable into the temporary. In that case the closure keeps the base and key of the loan at the move, even if the variable later holds another loan. A capture by value owns its copy or moved value and has no key. A constant with the value of the place would be wrong, because the closure can assign the place. So this temporary gets no variable. The operation that makes the loan writes only the constants that the place needs, and the storage of the temporary is the place.

    const $1 = position;
    const clear = () => { row[$1] = 0; };

- The loan of a whole variable is the variable, also if it is a `let`. Nobody else can assign it while the closure lives.
- In a closure inside a closure, the loan of a captured place is the same place again.
- A loan that is passed to a function which needs an address has a base and a key in the closure as well. A key that is not known is put into a constant.
- A temporary that is the root of the place, or an index in it, has a variable, because the closure needs it later.

**An assignment in a closure.** If the closure replaces a whole variable of the function around it, the variable is a `let`. `Loans.replaced` tells this for each captured loan, also through closures inside the closure. For `emit/slots/homes` it is one more write of the slot.

**A value.** The expression of the copy or of the moved place is the variable itself if the variable is never assigned again and the copy is the value (cases 1 and 2 of [part 2](02-values.md#10-copies)). Then the closure uses this variable. Every other value gets a constant before the closure. It is a `let` if the closure assigns it, and an array with one element if the closure needs its address.

**Calls of a function value.** The callee is a loan of the place that has the function, or a temporary with a computed function (part 6 of the specification, section 7). It is evaluated before the inputs. The frontend guarantees that nothing changes the place before the call, so the loan is written as the place: `k(next())`. If the loan has an address, the function is read from it: `it[key](next())`. The backend does not use which function is known to be called (`ValueTarget.known`). `k(x)` is as short as a direct call, and all functions of one type take their inputs in the same form.

**Release.** A closure that owns something with a release gets the function `release`, which releases the captures, the last one first:

    const send = () => { … };
    send.release = () => { close(second); close(first); };

If a release can throw, the others are in a `finally` ([part 3](03-loans-and-releases.md#7-releases)). `Releasing` knows for each function type whether any closure in the program has the function. If not, values of this type have nothing to release. A function of the program that is used as a value has no `release`, so the output tests for it. A closure whose type can own another one of the same type has a function `step` as well ([part 3](03-loans-and-releases.md#9-deep-structures)).

## 7. Interface values

**Interface values.** The object comes from the slot of the `InterfaceBuild` operand. If it began as a constant, the operation that filled the slot already made the loan or the owned value. The names in a table are those of the functions of the first class in `Program` that is seen through the interface. `release`, `step`, `value`, or a name that the interface has twice, gets a number: `draw_1`. A call finds the function by the same name:

    function Circle_view(value) { this.value = value; }
    Circle_view.prototype = { draw: draw, release: close };

    const shape = new Circle_view(circle);
    shape.draw(shape.value, 3);

`value` is the object of the class. There is one exception: if a function behind the interface replaces its receiver as a whole, it needs an address. Then `value` holds a one-element array and the object is `shape.value[0]`. A new interface value takes an owned object or a loan for reading. It cannot take a loan for change of a class (frontend part 5). A caller that needs a loan for change borrows existing interface storage. Even when another caller of the method passes a variable key, the interface call supplies the known key zero. The view has no key field. A mutable conversion is an internal error.

An object with a constructor is the ordinary form of JavaScript, and Node recognises the class of a value by it. So a call that sees a few classes can still be compiled into their functions. Two other forms have the same meaning and were measured as slower in Node 26.13.1 (J9): a literal with `__proto__` takes about ten times as long to create, and a table in a field makes a call that sees two to four classes two to four times slower. With eight classes at one call Node looks the function up each time. Such a call takes about 1.2 times as long as with handwritten classes, and there a table in a field would be faster, by a factor of 2.5. There is one form for all values, and it is the one that is fast for few classes.

## 8. Control flow

**Blocks.** `emit/body` calls itself for a block inside an operation; the depth is limited ([high-level design, section 5](../HLD.md#5-limits-and-refusals)). The files `control`, `scope` and `suspend` get blocks that are complete and put them together, so they do not know `body`. Each block has its own statements and its own open expressions. A statement in it gives names only to the open expressions of that block. Those of the block around it get their names before the operation that contains the block, if it becomes a statement.

**Held places.** The output has nothing for `Pin` and `Unpin`, and no variable for the slot of a pin. They tell the frontend that a place stays the same while an index or a value is evaluated. So the place can be computed at the end:

| Core | Output |
| --- | --- |
| `pin = Pin(s)`, a value, `Unpin(pin)`, `Write(s.red, value)` | `s.red = value;` |

**Branches.** The two blocks of a `Choose` are translated first, each into a list of its own. Open expressions from before the `Choose` stay open meanwhile.

- If the result is nested and neither block has a statement, the values become `test ? a : b`, `test && b` or `test || b`.
- Otherwise the open expressions get their names, then comes an `if`. A nested result gets a `let` before it, and each block ends with an assignment.

**A `switch` of the language** is a chain of `Choose` in the core, and the output is `if … else if`. V8 makes the same jump of such a chain as of a `switch` of JavaScript: with 4, 8, 16 and 64 numbers, tags or texts both take the same time (J20). So the output has no `switch`.

**Loops.** The general form of a `Loop` is a `for (;;)`.

For a shared loan of a whole list or fixed array represented directly by
a JavaScript array or typed array, use `for (const item of source)` when
the loop has the private traversal slots, starts at zero, tests against
its length, steps by one and binds the indexed element directly. The loan
excludes a change in length. Keep the body, labels and releases. An
address, a view, a packed list with extra capacity, a different step or
any intervening work keeps the general form.

For a local `int32` or `uint32` counter in `i < n` with a step of one, drop the
step's final `| 0` or `>>> 0` when the only writes are initialization and
the step. The comparison uses the same integer domain for both operands.
On entry to an iteration, `i + 1` is at most the value of `n` at that point.
Exclude captures, indirect storage and mutable loans. Keep the narrowing
for other tests and steps, including `i <= n` and larger increments.

- The step is translated before the body. If it has only expressions, it goes into the head. If it needs a statement, the body gets a label, `ContinueExit` is a `break` of that label, and the step follows the body.
- If the body begins with an `if` that does nothing but leave this loop, its test moves into the head, also if the body has a label.
- If the step is only such an `if`, the loop is `do { … } while (test);`. This is what the frontend makes of a `do` of the language. `continue` goes to the test in both. A test that needs statements, for example one that waits, is a step like any other.
- `break` and `continue` name a label only if another loop is in between. The core names the loop and not the label of the source, so the printer gives the label a name of its own.

**Declarations**

**Where a slot is declared.** `emit/slots/homes` decides it before the first statement is written.

- Every operation belongs to a block. Both sides of a `Choose`, body and step of a loop, and each part of a `Protect` are blocks. The body of a scope belongs to the block around it, because a scope adds no braces: the frontend makes one for every full expression, and a value of it is often used after it. Only the operations that the `try` of a scope contains are a block, inside the one of the scope. `emit/slots/levels` computes this.
- A slot is mentioned where an operation reads or writes it, and where a release needs it. A release on a normal way out is at the operation that leaves. A release in a `catch` or `finally` is outside the `try`.
- The slot is declared in the innermost block that contains all its mentions, before the first operation there that contains one.
- It is a `const` if it is written once and that operation is where it is declared. If it is written more often and the first write is where it is declared, it is a `let` with that value. Otherwise it is a `let` without a value. A slot that is kept in an array is a `const` that holds the array.
- A slot that is never read gets no variable. Its operation becomes a statement. A read of a place of the program does nothing by itself, so it is left out. The fields of a library are read with functions of their own, and those stay.
- A pattern first gives each part to a slot without a name, and then a declaration takes it from there. So does the head of a loop. If such a slot is written once, its only use is the copy or the move for the first write (for a loan for reading, a copy of what it refers to, if the loan is that value itself) of a named slot in the same block, and the name is declared there, the slot gets no variable. The operation that would write it gives the value to the name directly: `const a = v.a;`. Nothing in between can see the name. A part with a default, or one that a release needs before it has its name, keeps its own variable. The recorded consumer of such a value is always a write. Its destination must be a whole slot other than the result.
- An input is a parameter. The last inputs are left out if they have no name and the body neither uses nor releases them: the caller gives them, and nothing reads them. With a place for a returned key all are written. The error of a handler is the binding of the `catch`. A slot whose value every write passes directly to a return needs no variable.
- A loan with a key that is passed has two variables with the same declaration.

A scope or a `Choose` without a `try` or `if` adds no braces, so its declarations are in the block around it. The printer keeps the names apart.

## 9. Loops over values

| Goes on by | Output |
| --- | --- |
| a number | the loop with an index that one would write by hand. No check, except for `at` of a class. |
| cursor in a text | `codePointAt(i)`, then one or two units on. 0.2 ms for a text of 80,000 units, where the iterator of JavaScript took 0.9 ms (J4). |
| cursor in a map or a set | the iterator of `values()` |
| step of a sequence | `next()` of the generator |

The frontend writes the first two with operations that exist: a comparison, a loan of the element, an addition. Only the step of a sequence is an operation of its own, `Advance`:

    for (;;) {
        const next = numbers.next();
        if (next.done) break;
        const item = next.value;
        …
    }

The block of the end is written inside the `if`. It leaves in every case, so what follows needs no `else`. The sequence stays in its variable. On the edges `failed` and `ended` it is gone, so nothing closes it there. `yield*` is the same loop with a `yield` in it.

**The loop.** An entry of a loop is a cursor: an object `{ rest, done, value }` with an iterator of the platform. `first(m)` makes it, and `following(c)` moves it on and gives it back, so one object serves the whole loop. The question whether there is an entry is `!c.done`. The key is `c.value.key`, the value `c.value.value`, and the key of a set is `c.value`. `emit/frame/source` knows which slots hold a cursor: the results of `first` and `following`, the slot of the loop, and copies of it. Every other entry comes from a `Find`.

**Steps of a synchronous sequence.** `Advance` asks for the next item and has a block for the end:

    const next = numbers.next();
    if (next.done) break;
    const item = next.value;

It is written like an operation that can fail: the numbers and flags of its `failed` edge come before the call and are taken back after it. The block follows inside the `if`, with the flags of the edge `ended`. It always leaves, so the numbers of the regions are afterwards those from before it. The result is never an open expression.

**Steps of an async sequence.** Native `for await` requests an item before entering its body. In `emit/control/scope`, associate the loop with its waiting `Advance`. Select the failure and close edges before the first request and on every back edge, including a continue to this loop. A break selects the release edge of the loop before JavaScript calls the iterator's return method. A return from the function or a jump to an outer loop has its own releases. A flag used only to decide whether to close this iterator needs no variable. JavaScript closes it once and preserves an error already leaving the body. This keeps the language's order of releases without spelling out the iterator protocol.

## 10. Taking values apart

**A field that several members have.** A `SharedStep` is `x.age`. If the union has tags it is `x.value.age`: a member with a field is never absence, so its object is always in `value`. A loan of the field has this object as its base and the name as its key, as for a `FieldStep`. A write or a loan for change marks every member of the step as changed, because each of them can be the object ([part 2](02-values.md#10-copies), fixed types).

**A value that is taken apart.** The operation owns the value, and each part gets a variable. A part that nothing reads is left out.

| | Output |
| --- | --- |
| `Unpack` | `const one = make(); const a = one.a; const b = one.b;`. With a single part that is read, `const a = make().a;`. |
| a name of an array | `xs[1]` |
| a name of a list | `xs[1] ?? null`. A list of `Unknown` uses `foundUnknown`, as `pop` does. |
| a name of a list of bytes | `1 < xs.count ? xs.data[1] : null`, because there can be old bytes behind `count` |
| the count | `xs.length` or `xs.count`, before anything is taken out |
| the rest | `xs.splice(0, 2);` and then `xs` itself. For bytes `dropBytes(xs, 2)`. |
| elements in gaps, beside a rest | `gaps(xs, [1])`, before the rest is made |
| elements without a name, and no rest | `leaveOut(xs, [0, 2])` |

- The rest keeps the storage of the list, so its elements are not copied. V8 moves the start of a long array and not its elements.
- **A type whose objects never change** can have several owners for one object ([part 2](02-values.md#10-copies)). Then the rest is `xs.slice(2)`, and the object stays as it is. The parts of such an object are of such types too, so they need no copy. `leaveOut` never meets such an object: its elements have something to release, so they have one owner.
- The rest of a `Uint8Array` is a list in memory of its own: `makeBytes(xs.slice(2))`.

**`Split`** gives two slices of the same storage ([part 2](02-values.md#6-lists-and-slices)). Nothing is copied. The position is checked as that of a slice, with "Split" as the operation of the error, and not at all if the frontend has proved it. A half that nothing reads is not made. The loan can have an address, and the value behind it is read after the position was computed. If the halves can change, the type of the source counts as changed, as for a part ([part 2](02-values.md#10-copies), fixed types).

## 11. Errors

An error is an `Error` of JavaScript, and `throw` is `throw`.

`error.message` is the field of the JavaScript error. For a failure of the language it is the text that the common specification gives, and `error.category` has the name of the failure. What a library throws can be any value. It becomes an `Error` with a text where it arrives.

**Names of the errors.** The categories of `fault.mjs` are the names of the faults of the frontend (`@types/domains/operators`), and the messages are its texts. `test/runtime/runtime.test.mjs` reads both from that file and compares them with every function here, so neither side has one more. `Foreign` is a position that belongs to another text, `Order` a part whose end is before its start, `Separator` an empty separator of `split`. An end of a part of an array or a list that is not inside of it is `Bounds`. `LockReentry` is a lock that its own thread holds. `Key` is `m[k]` without an entry, and `Group` a group that a pattern does not have.

**Checks are written in place.** `Frame.fault` emits a conditional throw. Only a failed check calls the runtime.

    if (index >= row.length) throw bounds("Index", site, 599, 616);

The helpers in `fault.mjs` already throw, including when the runtime calls them directly. The explicit
`throw` at the check shows that the failure branch cannot reach the next operation even when the engine
does not inline the helper. It preserves the original error and source position. The same rule applies to
arithmetic, conversions and comparisons of text positions.

Measured with Node 26.13.1 (J10) on a loop with one division, one index and one checked addition:

| Shape | ns per round |
| --- | ---: |
| helper functions in the same module, as in 0.2.0 | 3.18 |
| helper functions imported from a runtime file | 3.63 |
| test in place, failure imported | 2.15 |

`site` is a constant of the module with the package and the source path.

**Written `try`.** `Protect` becomes `try`, `catch` and `finally`. The body, the handler and the finalizer are one scope each. With a finalizer the `Protect` is alone in a scope of its own (part 8 of the specification, section 4). These scopes add no braces. An error owns nothing, so neither the slot of the handler nor the slot of the waiting error is ever released, and the second one has no variable. JavaScript keeps a waiting return or error while `finally` runs. If the finalizer leaves by itself, the exits contain the release of the waiting value. Then the result or the error is kept in a variable.

How releases run beside handlers is in [part 3](03-loans-and-releases.md#8-releases-that-fail).

## 12. Numbers

| Type | Wrapping | Checked |
| --- | --- | --- |
| 8 to 32 bits | `a + b \| 0`, `>>> 0`, shifts for narrow types, `Math.imul` | the result is compared with its wrapped value. This is right for a product of 32 bits too: a product that is rounded is at least 2^53, and no wrapped value is that large. |
| 64 bits | `BigInt.asIntN(64, …)`, `BigInt.asUintN(64, …)` | the exact result is compared with its wrapped value |
| `float16` | `Math.f16round(…)` for each operation | |
| `bfloat16` | `roundBFloat(…)` for each operation | |
| `float32` | `Math.fround(…)` for each operation | |
| `float64` | plain | |

`>>>` of a signed type takes the bits as an unsigned number, shifts it and brings the result back into the type: `a >>> n | 0`, `(a & 255) >>> n` for `int8`, `BigInt.asUintN(64, a) >> BigInt(n)` for `int64`. For an unsigned type the frontend gives `>>`.

`**` of a float is the `**` of JavaScript. For an integer it is a function of the runtime, which squares the base and multiplies as often as the exponent has digits in base 2. JavaScript has no form for the wrapping result, and `**` of numbers is not exact in every engine. The checked function gives the exact result up to 2^53, and a larger one stays larger, so the comparison with the wrapped value is right here too. With 64 bits the exponent is limited to 64 or 65: from there on only 0, 1 and −1 have a result that fits.

A conversion from a float to an integer up to 32 bits uses the same comparison, which also finds NaN and the infinities. For 64 bits the truncated number is compared with the limits of the type.

`Arithmetic`, `Unary`, `Convert` and `Bound` say with `fails` whether they can fail (part 8 of the specification, section 2). If they cannot, there is no test, and the exact result needs no comparison. For `Bound`, use the shared decision `check(test)` from
[part 28](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/target-access/28-access.md).
The command copies `plan.test` through the options and layout. It is false
by default. An acknowledged access can omit the test only outside test mode.
Each operation decides for itself, even on the same array and index. If they can, a part of the test can still be needless: a divisor that is a constant other than zero, or a count that is a constant and smaller than the width. `-0` never leaves an integer operation.

The compiler widens both 16-bit encodings exactly for the literal printer. Conversions from an existing number round directly. For `bfloat16` the binary64 exponent gives the spacing, at least 2^-133. Divide by that power of two, take the nearest integer with ties to even, and restore the scale. The runtime rounds a `bigint` directly to eight significant bits for `bfloat16`. An integer too large to fit exactly in a JavaScript number is already beyond the finite range of `float16`.

`-0` as a text and the shortest digits of floating values are in [part 2](02-values.md#7-text-and-positions).

## 13. Regular expressions

The engine is that of JavaScript. The rules are in [part 19](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/19-regular-expressions.md) of the specification.

| | Form |
| --- | --- |
| `RegExp` | an object `RegExp` of JavaScript with the flags of the program and `d`, `g` and `u` |
| `Match` | the array that `exec` gives. It has the text that was searched, the groups and their places, and nobody changes it. |

- **A literal** is a constant of the module: `const pattern = /\d+/dgu;`. Two literals with the same text and flags are one constant. The text is the one of the source. It is right there too, because the ends of a literal are the same in both languages.
- **The place** in the object, `lastIndex`, is set immediately before each `exec`. An operation that goes on after a match keeps its own place, and moves it on before it calls the program. So nothing is read from the object later.
- **`exec` gives a new array each time**, so a match needs no copy. A group that took no part is `undefined` there and becomes `null`. The names are looked up as own fields, because a match that goes to another thread gets an ordinary object for them.

| Operation | Output |
| --- | --- |
| `r.test(t)`, `r.find(t)` | `test(r, t)`, `search(r, t, 0)` |
| `r.find(t, from)` | `search(r, t, placeIn(t, from, …))` |
| `r.findAll(t)` | `matches(r, t)`, a generator |
| `t.replace(r, by)`, `t.replaceAll(r, by)` | `swap(t, r, by)`, `swapAll(t, r, by)`. `by` is put in as it is. With a function, `rewrite` and `rewriteAll`. |
| `t.split(r)` | `divide(t, r)` |
| `m.text` | `m[0]` |
| `m.start`, `m.end` | `matchStart(m)`, `matchEnd(m)`: a `Position` of the text that was searched |
| `m.group(n)`, `m.groupStart(n)`, `m.groupEnd(n)` | `groupText(m, n, …)`, `groupStart(m, n, …)`, `groupEnd(m, n, …)`. For a name `namedText`, `namedStart` and `namedEnd`. |
| `new RegExp(t, flags)` | `createPattern(t, flags)` |

- **`split` does not use `split` of JavaScript.** That one puts the groups between the parts, and makes a new object for each call.
- **An empty match** at the place where the last one ended goes on by one character, not by one unit.

**The reader.** `createPattern` asks `src/patterns` of the frontend whether the pattern is right, and only then makes the object. So an engine that knows more changes nothing. When this repository is built, the compiler that was just built compiles these files as a library. `scripts/pattern-reader.mjs` puts the output modules and the functions of the platform that they use into one file, `dist/runtime/reader.mjs`: each module becomes a function that gives its exports, in the order of their imports. A program gets this file only if it has a `new RegExp`. The message of the `Error` is the reason of the reader.

## 14. Tests

1. **Bodies by hand.** A test client builds a small `Program` from plain numbers: types, instances, bodies and facts. Each operation is emitted, printed and run in Node. `test/program/build.ts` has the types, constants and functions of such a program, `body.ts` one body and its facts, and `client.ts` the output and the answers of `layout`. `test/emit/slots/objects.test.mjs` does this for objects and arrays, `test/layout/model/views.test.mjs` for unions and interface values, `test/emit/values/constants.test.mjs` for constants and modules, `test/layout/loans/keys.test.mjs` for loans with a key and for shared memory, `test/emit/operations/closure.test.mjs` for closures, `test/emit/operations/callee.test.mjs` for calls of function values and for each kind of capture in part 6 of the specification.
2. **Order.** The random bodies of the nesting test are emitted and run. The trace must be the one of the core interpreter. The bodies must contain calls: without an effect in between, a wrong order of open expressions cannot be noticed. If `flush` in `emit/frame/frame` leaves the expressions open, this test has to fail.
3. **Numbers.** Every operation, type and policy with limits and random bits, compared with exact arithmetic on `bigint`.
4. **The interpreter of the frontend.** `test/evaluate/evaluate.test.mjs` writes random bodies with every operation that the compiler can compute, and with scopes, owners, loops, handlers and finalizers. Each runs in `@evaluate/*` and, emitted, in Node. Events, values and faults must be equal. The test prints its seeds. `test/program/writer.mjs` writes the control and the owners, also for the test of the releases.
5. **Interface values.** `interfaces/through-values` of the shared corpus: calls and changes through an interface, a generic class behind one, and the release of what is behind one.
6. **Patterns.** `test/runtime/runtime.test.mjs` and the shared cases of `patterns`.
