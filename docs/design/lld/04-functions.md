# 4. Functions

How a verified body becomes a function of Mojo: `src/emit` without the bodies that wait, which are in [part 5](05-tasks-and-threads.md). Loans and releases are in [part 3](03-loans-and-releases.md).

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| `emit/routine` | the function of a body: its inputs, its result, its error | the statements |
| `emit/slots/incoming` | the inputs of a function and their names | |
| `emit/body` | one body: its operations in their order, `Protect`, `Leave` | |
| `emit/slots/store` | the variables that stand before an operation, and those that Mojo cannot follow | which slots these are |
| `emit/control/part` | a complete block with the value that it ends with | |
| `emit/frame/source` | the body and the answers about its slots: written at its use, only the name of a place, or a variable | |
| `emit/slots/level`, `emit/slots/variable` | the blocks of the output, and the place where the variable of a slot is declared | |
| `emit/frame/frame` | names of slots, open expressions, statements written so far | |
| `emit/types/typing` | the type of Mojo for a value, a loan, an input and a function value | |
| `emit/slots/operand` | an operand as an expression, and where a result goes | how a place is written |
| `emit/operations/compute`, `emit/values/number` | arithmetic, comparison, conversion, their checks | places |
| `emit/operations/call` | conventions of the inputs, the result | which function: `Program` |
| `emit/types/arrow`, `emit/types/environment` | the code of an arrow, and the struct of what it has captured | |
| `emit/operations/closure`, `layout/environment` | environments and function values | the captures, which are in `Program` |
| `emit/values/view`, `layout/view` | construction and calls of interface values | the selected methods |
| `emit/types/dispatch`, `emit/types/callbacks` | dispatch structs and methods, native wrappers and their table | numbering in `selection/callables` |
| `emit/control/control`, `emit/control/jump` | branches, loops and jumps to enclosing loops | releases |
| `emit/operations/parts` | `Unpack`, `UnpackList`, `Split` | |
| `layout/raising` | which operations and bodies can end with an error | |
| `emit/values/pattern`, `runtime/text/pattern`, `pattern_matches`, `pattern_steps`, `pattern_search` | patterns | the grammar of a pattern |
| `emit/module`, `emit/frame/link` | what a module contains and imports | names, which the printer chooses |

`build`, `array`, `constant`, `union`, `list`, `map`, `text`, `shared`, `unknown` and `struct` are in [part 2](02-values.md#1-files), `transfer`, `place`, `release` and `flags` in [part 3](03-loans-and-releases.md#1-files), the files for bodies that wait in [part 5](05-tasks-and-threads.md#1-files), `library` in [part 6](06-libraries.md#1-files).

## 2. Operations

An array literal gets its type from the place that receives it. When its result is discarded, a typed variable supplies that context and the elements still run in order.

Every operation of core has a row. An operation without a rule here is an internal error and never left out.

| Operation | Output | File | Section |
| --- | --- | --- | --- |
| `Move` | `x^`, `x` for a plain value, or `takefrom(place)` | transfer | [3.6](03-loans-and-releases.md#6-moves-stores-and-exchange) |
| `Copy` | `x` if the bits are enough, else the copy of the type | transfer | [2.10](02-values.md#10-copies) |
| `Borrow` | the place, `lend(place)`, `lendmut(place)`, a view or a value, or the loan of a union | transfer | [3.3](03-loans-and-releases.md#3-which-form-a-loan-gets) |
| `Write` | assignment or a fill, after any required release | transfer | [3.6](03-loans-and-releases.md#6-moves-stores-and-exchange) |
| `Pin`, `Unpin` | nothing | transfer | |
| `Arithmetic`, `Unary` | the operator, or a function of the runtime | number | 12 |
| `Compare` | the operator; object addresses or `is` for native identity; for positions a function that can fail | compute | 12 |
| `Not` | `not x` | compute | |
| `Convert` | `T(x)` or a checked runtime conversion | number | 12 |
| `OpenCompute`, `Quoted` | internal error: a published program has none | compute, build | 3 |
| `Bound` | `checkindex(i, n, place)` when the check can fail | list | 11 |
| `Find` | one search for the entry. `fails` requires a hit. `misses` allows the caller to test for a miss before lending the value | map | [2.8](02-values.md#8-maps-and-sets), [3.4](03-loans-and-releases.md#4-loans-that-can-be-missing) |
| `Test` | `x is not None`, or a comparison of the tag | union | [2.4](02-values.md#4-absence-and-unions) |
| `Begin`, `Complete` | a constructor writes its fields or the byte for an empty class. A literal combines the named fields in one call. | build | [2.3](02-values.md#3-classes-and-records) |
| `ArrayBuild`, `ArrayFill` | a list in brackets, or `Array[T, N]()` | array | [2.5](02-values.md#5-fixed-arrays) |
| `Unpack`, `UnpackList`, `Split` | the parts into their slots | parts | 10 |
| `ClosureBuild` | an environment and a function value | closure | 6 |
| `InterfaceBuild` | a delivery number, an object pointer and any slice count | view | 7 |
| `Widen` | nothing if the form is the same. Else for a value the wider struct with the same tag, and for a loan the arm or its words with the tag. | union | [2.4](02-values.md#4-absence-and-unions), [3.4](03-loans-and-releases.md#4-loans-that-can-be-missing) |
| `Join` | a join or a checked in-place suffix append | text | [2.7](02-values.md#7-text-and-positions) |
| `Call` of a function of the program | `f(a, b)`; the receiver is the first input | call | 5 |
| `Call` of a function value | `f.call(loop, a)` when a loop is needed, or the known function | closure | 6 |
| `Call` through an interface | `x.call_0(loop, a)` for method zero with a loop | view | 7 |
| `Call` of an external function | the link with its conversions | library | [6.7](06-libraries.md#7-links-and-calls) |
| `Call` of an operation of the language | the rows of part 2 for its type; patterns in 13 | list, map, text, shared, unknown, pattern | |
| `Background` | `background(task^.leave(), loop)` | suspend | [part 5](05-tasks-and-threads.md) |
| `Start`, `Await`, `Yield`, `Advance` | a point of a frame, or a request of a sequence | suspend, resume | [part 5](05-tasks-and-threads.md) |
| `Scope` | nothing; its slots are declared inside | control | 8 |
| `Choose` | `if`, `elif`, `else`, or a choice | control | 8 |
| `Loop` | `while` | control | 8 |
| `Protect` | `try`, `except`, and the finalizer behind it. Bind the error only for a read, storage or propagation during close. | body, finalizer | 11 |
| `Leave` | `return`, `break`, `continue`, `raise` | body, scope | 8 |

An operation that `spares` names has no output.

A place starts with a slot or a module constant. Pass that root directly
to its reader. A branch joins two values only when both arms continue
with a value. If only one does, continue with that arm. A union test
with a known answer still evaluates the operand. Otherwise, after the
optional case, start the tag comparison with the first selected arm.

## 3. Instances

- Emit a function for each selected instance, or an initializer for a constructor. A closure with captures takes its environment first.
- **A function made by `code`** is an instance like every other. It has no place in a source and no name in it, so its messages name the place of the `code` and its name comes from the function around it ([part 1](01-output.md#6-names)). It has captured nothing, and calls of it are known.
- **`ast` never reaches a backend.** `Quoted` exists only in a body that the compiler runs. The check of a finished program refuses it before.
- A slot can be without a name. Then the binding has none either, and the printer makes one.
- An arrow with fewer inputs than its type has all inputs in core. The ones that are left out are declared without a name of the program.

**Generic code.** Emit only closed instances. What each part of the language for generic code is here:

| Part | In Mojo |
| --- | --- |
| instance of a function, a class, a record | a function or a struct of its own ([part 2](02-values.md#2-the-form-of-each-type)), named with a number ([part 1](01-output.md#6-names)) |
| input that is copied before the call (`T` with `ImplicitlyCopyable`) | a `Copy` of core. For numbers it is nothing. For the permitted substitutions see section 5. |
| default of a type parameter, types that follow from a claim | nothing. The instance has the types that were found. |
| `...xs` as a list of types | nothing. The instance has one input for each. |
| union as a bound, `typefn` with an entry for each arm or each type of numbers | nothing. The instance has the arm or the type that was chosen, and the operation of this type. |
| higher kinds, `F<_>` | nothing. `F<int32>` is closed in each instance, and uses that type’s representation. |
| several constructors, methods or static functions with one name | [part 2](02-values.md#3-classes-and-records) |
| `ast`, `code` | `ast` stays in the compiler. A function from `code` is an ordinary instance.|

## 4. Order of reading

Mojo passes a variable by reference and reads it when the function or the operator runs. An operand that comes later can change it before that (P3). `a` starts at 1, and `bump` adds 10 to it and returns 1:

| Written in Mojo | Result | Tsonic |
| --- | --- | --- |
| `a + bump(a)` | 12 | 2 |
| `two(a, bump(a))` | `two` gets the new `a` | the old one |
| `s + append(s)` with texts | the new text comes first | the old one |
| `(a + 0) + bump(a)` | 2 | 2 |
| `o.inner.value + replace(o)` | 51 | 6 |
| `a[0] + set(…)` with a change through another loan | 71 | 11 |

A computed value can be read later. A projected place, a call returning a loan and a loan with a name still refer to storage. P3 also tests a same-type conversion that forces the read.

**Rule.** The whole calculation of a place is part of the read: its root, each index, each loan and each parent. `lateNesting` of the shared compiler answers for each temporary whether nothing between can change one of them. If it says no, the value is taken into a name first:

    var left = a
    return left + bump(a)

- The name is a value of its own. A loan would be read late again.
- A real loan, such as an input `mut<T>`, is never replaced by a copy. Its base and its indexes get names instead.
- Checks and errors keep their order: the check of an index runs where core has it.
- A type test in a closed instance can have a known answer. If a nested expression for the place cannot be read late, evaluate it once before giving the answer. A read of an already computed place needs no statement.
- An operation that becomes a statement first gives a name to every open expression. A place, a loan of one and a constant stay open: the answer above says that they mean the same at their use, so a text is not copied for this.
- `Frame.push` names a pending expression when its operation height would exceed 100. When naming a deeper expression or computing an earlier operand, reuse the fresh name of an owner already stored by the emitter. A branch that wrote its result into such a name has already computed it. The operation that consumes it moves it out once.

Only `emit/frame/source` asks this, once for each body. Address, copy and block choices also use the access, ownership and layout facts.

**Taking inputs.** A read that can wait and a transfer are different. In `Pair(owner, fail())`, the error of `fail` releases `owner` in its original place. A `take` inside the first argument would empty it too early. At the common reader of `Inputs`, if an operation takes an owner with a planned release or takes from a space and a later input still has work, `emit/body` first asks `emit/frame/frame` to compute the open expressions in order. Reads already proved stable can stay open. The operation then takes its inputs. With no open work after a transfer the expression stays as it was. This applies to calls and construction, including containers and captures. An object written with named fields combines only consecutive field writes with no intervening computation.

**Slots.** A local can be declared at its first write. If branches write it, it is declared before them without a value, and Mojo checks that every way fills it. A slot that nothing reads has no variable. A scope uses the output block of the operation that contains it. The root scope uses block zero. Each mention contributes to the declaration point, including the use of a returned value at each enclosing finalizer. The usual rule for a variable written inside and used outside a protected region therefore covers a result too. A caught error assigned under a nested finalizer can need local storage even without a suspension.

**A temporary that is lent out of a block.** In `(when ? name.split("/")[0] : name).split(".")` the list of the first arm is lent, and the loan is used behind the branch. The list belongs to the full expression, but Mojo ends a variable with its block. So if a loan leaves a block, the lent temporaries of the block are declared further out, at most in the scope that they have in core. Only one way fills them, so each is a `Keep`.

```mojo
var t_5 = Keep[List[String]]()
var t_3: Pointer[String, ImmUnsafeAnyOrigin]
if when:
    t_5.fill(splittext(name, "/", place))
    t_3 = lend(t_5.at().unsafe_get(0))
else:
    t_3 = lend(name)
```

## 5. Calls and results

| Input | Declared | At the call |
| --- | --- | --- |
| read | `x: T` | the place, or a value |
| read of a union | the form selected by [part 3](03-loans-and-releases.md#4-loans-that-can-be-missing) | lend the stored arm or pass on its loan |
| read, a native class or an owner that must keep its address | `ref[ImmUnsafeAnyOrigin] x: T` ([part 3](03-loans-and-releases.md#3-which-form-a-loan-gets)) | `lend(place)[]` |
| `mut<T>` | `mut x: T` | the place, `rows.unsafe_get(i)` for an element with the base taken once, `p[]` for a stored loan for change |
| `owned<T>` | `var x: T` | `x^`, `x` for a plain value, or a new value |
| `Slice<T>`, `mut<Slice<T>>` | `x: Span[T, wildcard]` | a part, or the whole |

- **A copy that nobody can see.** `code.facts.spare` proves that the loan of an implicit copy for a call could have used the original place instead. For a stable path of fields to a place, name it directly, even if another input of the call needs a temporary. The path runs no operation. Keep a temporary owner alive as for any other loan. For other places, omit the copy only when `lateNesting` and the order of the operands allow it at the use. Widening into an owned union and planned releases still need their own storage. A written copy or a change that would invalidate the loan prevents this substitution.
- Source inputs keep the order of `Call.inputs`. The receiver is at position 0. Only an origin counts it separately.
- A result that is a loan has the form of [part 3](03-loans-and-releases.md#3-which-form-a-loan-gets): a `Pointer` with the access that the signature states, the loan of a union, a view, or the value of a number.
- **Overlap.** Mojo may assume that a `mut` input overlaps with no other input. The shared compiler has proved this for every call, and G4 keeps the proof.
- `Layout.looped` adds a loop input for operations such as starting a task or using a retained constant. It follows any closure environment or constructor selector and precedes the source arguments ([part 5](05-tasks-and-threads.md#5-the-loop-of-a-thread)).
- Mojo decides whether to inline ordinary source functions. [Part 5 §7](05-tasks-and-threads.md) gives the generator-specific requests.
- **A known target.** `ValueTarget.known` permits a direct call to an instance or closure. Only a closure with captures takes the extra environment input. `nameOnly` in `emit/types/environment.ts` identifies a named loan used for a direct call without an environment. Both host and device calls use this decision. The call does not read the variable. Count its other uses, including releases. If there are none, omit the binding and keep any effects of its initializer in their original order.

`operations/call` selects the built-in target once. Each family receives
that target or its operation and returns the expression to place at the
call. Map insertion with release by steps writes the replacement and
release directly, so it returns no expression. A library call uses its
own result slot. A loan returned by a library already names its place.

## 6. Function values

A number and a pointer: which function it is, and its environment. Each function type of the output has a struct:

    struct Function_3[origin_r: ImmOrigin](Movable, TrivialRegisterPassable):
        var code: UInt32
        var object: Pointer[NoneType, Self.origin_r]      # the environment

        def call(self, n: Int32) raises Failure -> Int32:
            if self.code == 0:
                return total_closure(known[Captures[Read]](self.object), n)
            return plus(n)

- **Why a number.** Mojo 1.3.0 refuses a function whose address is needed to instantiate that function. A recursive function that makes a closure around a call of itself can create such a cycle. Direct calls in a cycle are allowed. [P31](../measurements.md) compares five numbered alternatives with calls through an address.
- `selection/callables` gives the numbers. In each function type they begin with 0 and belong to every selected `ClosureBuild` and every function of the program that is used as a value of this type. A declared function needs no adapter: its branch calls it with the inputs that it has. The branch of a function of a library has the conversions and the `try` of a direct call ([part 6](06-libraries.md#7-links-and-calls)), and its place in an error is the name of the function, because the value does not know who calls it.
- If the shared compiler has followed a value to one closure with captures (`known` of a `ValueTarget`), the call is a direct one: `add_closure(known[add_captures[Read]](f.object), n)`. It raises only if this function can fail.
- `emit/types/dispatch` writes the structs into the module `tsonic_types`. `call` has the loop as an input if `Reached.value` says so, and gives it to the branches whose function needs it. It can always raise, because the shared compiler treats each such call so.
- **A loan for reading** is the same two fields, copied as bits. The struct is `TrivialRegisterPassable` and the value and its loan have one type. The plan of releases says who ends it. `mut<F>` is a pointer to the variable, because another function can be stored there.
- **Environment in the frame.** The enclosing activation owns the struct. Three things must hold: the closure does not outlive the function that makes it, no second environment of the same place is alive when it is made, and nothing in it has a planned release. The second fails in a loop that keeps its closures:

      for (const k of keys) list.add(move((): int32 => k));      // as many environments as rounds

- For each inline site `emit/operations/closure` asks `Frame` for one empty `Keep` of the environment. In an ordinary function declare it at entry, outside all branches and loops. In a task, generator or async generator give the frame a field, even when the last use precedes the first suspension. A local of a branch or of a step ends too soon. No further lifetime analysis is needed.
- Evaluate the captures and fill the storage where the function value is made. Only then give `objectof` the place `storage.at()`. Check that the storage is the variable just declared at entry or the field just added to this frame. A later iteration can fill it again. The earlier function is dead and `Keep.fill` ends the previous automatic contents.
- **Environment in a block** otherwise. It has one owner, and the plan says when it is released.
- `Stays.inside` of `Program` answers the first two. "In a block" is always correct.
- **A known nonthrowing release.** For the supplier in `Facts.ends`, the output uses the same end of the environment as its branch below. A value with no block is simply consumed. For a block, the end takes its object once and releases its owned captures in reverse order. A known captured function uses the proof from its source slot at construction. Every capture has a slot, including one initialized with a constant. Only the shared compiler supplies the proof in `Facts.ends`. The proof belongs to that release of that value. If a capture might hold a different function at a general release, the ordinary end of the environment always dispatches on the current value. A second, nonthrowing end is emitted only if a proved release needs it and the ordinary end can raise. Each closure has one construction site. Follow the proofs of its captures at that site once, even when several exits use the same end. A release through an input, a choice, a field, a list or a changed function keeps the general dispatch.
- **The general release** is the method `release` of the struct, which exists if the type has a planned release. It has a branch for each environment in a block: `takeobject[Captures[Read]](self.object)` gives the struct and frees the block, and the planned captures are released, the last one first.
- **The environment** is a struct in the module of its closure, with a field for each capture: a value, or a loan as in a field of a class. Each field has the name `capture_N` for its zero-based position in the capture list. Two captured places can have the same root name, and a local can have the name of a generated method. All accesses use the position, including those during release. The code of the closure is a function beside it, which gets a pointer to the environment before its other inputs. Without captures there is neither the struct nor this input.
- A function value that is stored in a field, a list or a map is the same two fields.

The same function type can hold any of the program’s closures of that signature. A generic function with an interface bound instead works with the concrete type of each instance.

Mojo gives different types to different native closures. The common representation above lets one field hold functions from different sites.

**Function inputs of native files (P33).** A call to such a file constructs `Edge_3(f)` at the argument. Emit one struct per combination of the function type, native trait and ownership. Its only field holds the ordinary function representation. The module of function types imports the trait, which depends on the runtime and native declarations alone. The function type itself has no native traits and never changes when a use is added. A loan wraps the same two fields for reading for the duration of the call. The native function cannot consume the borrowed argument, including when the callback changes its captures.

- `invoke(self, mut loop: Loop, …) raises Failure` takes the declared inputs after the loop. It loads the address of the ordinary `call` method and invokes it with exactly the inputs that method takes, including the loop only when required. A failure leaves through the same typed error. There is no change to calls made by the program itself.
- `end(deinit self, mut loop: Loop) raises Failure` consumes the function. With a planned release it calls that release once with its ordinary arguments. The wrapper for an owner is `not Deinitable`, so native code must end it or transfer it on every exit. With no planned release the method needs no operation.
- **Recursive registration (P31).** A library may take the address of its own generic handler. Instantiating the handler reaches `invoke` or `end`, which can enter user code and register a handler of the very same type. Mojo can then require the address before it has finished instantiating that function. Break this cycle at the native boundary for every callback. Store the typed call address once per function type, plus the address of its release if an owner needs one, in one table per loop. The wrapper reads the corresponding address before passing the loop to it. The function itself still uses a number for ordinary dispatch. Only loop construction takes addresses. See [part 5](05-tasks-and-threads.md).
- `emit/types/callbacks` takes the receiver convention, parameter run and outcome from the method itself. Its thin signature includes the concrete receiver type.
- P33 measures the trait call against a direct call, and checks the import, the move-only type and the bound in the document of the native module.

## 7. Interface values

A number and a pointer: which class it is, and the object. Each interface that is used as a type has a struct in its module:

    struct Shape[origin_r: ImmOrigin](Movable, TrivialRegisterPassable):
        var code: UInt32
        var object: Pointer[NoneType, Self.origin_r]

        def call_0(self) raises Failure -> Int32:
            if self.code == 0:
                return area(known[Circle](self.object)[])
            return area_1(known[Square](self.object)[])

- Each requirement gives the closed signature of the interface method. Only a delivery supplies a dispatch destination. With no selected delivery the interface needs no dispatch methods.
- **A call** is a method for each function that the interface asks for, with a branch for each delivery to this interface and a direct call of the function of the class. The reasons are those of [section 6](#6-function-values). `emit/types/dispatch` writes them, and `release`. `Reached.requirement` says whether a method has the loop as an input.
- **An interface without a class** has no value. A call through it hands over its inputs one by one, an owned nonplain value to `forget` and any other slot to `handed`, and is then `noclass[T]()` of the runtime, which gives a result of the right type, can fail like every such call, and ends the program if it is ever reached. So the rules of [part 3](03-loans-and-releases.md#7-releases) hold for the inputs as in every call. A function type with no selected implementation keeps its `call` method. Its body calls `unreached()`.
- **A call that never returns** has the result `Never`, also through a function value or an interface value. Mojo then knows that nothing follows it.
- If the value owns its object, the object is in a block, and `release` ends object and block.
- **A loan for reading** has the same type and fields. Its object is the place that is lent. From an owned value it is a copy of the fields. So nothing is stored for a loan, and it can leave the function, also as an arm of a union:

      function either(a: Tile): borrow<Shape | Dot, a> { return a; }

- `mut<Shape>` is a pointer to the variable with the owned value, because another class can be stored there. The variable must already hold an interface. The shared compiler forbids converting a mutable loan of a concrete object. `emit/values/view` checks that neither the access nor the result of `InterfaceBuild` is mutable. It never takes the address of a temporary interface.
- **From a slice.** A slice as `Indexed<T>` has no object that a pointer could name, because a loan of it is the view itself. If `delivery` has a slice for an interface type, the struct has a third field, the count, and `object` is the address of the first element. For every other class behind this interface the count is 0.
- A branch gives the object the access of the receiver.
- An interface as a bound of a type parameter needs none of this: the instance is closed and calls the function directly.
- Traits of Mojo are not used, because a trait has no value that hides its type.

## 8. Control flow

| Operation | Mojo |
| --- | --- |
| `Choose` | `if` and `else`. Two values without preceding statements can use a conditional expression, `and` or `or` |
| a chain of `Choose`, each in the block `no` of the one before | `elif`. It is followed in a loop, so a `switch` with many cases needs no deep stack here and no deep nesting in the output. |
| a test whose answer the type gives, such as the last arm of a union | no test. In a chain it is the `else`. In front of a chain the block stays as `comptime if True:`, so that its names stay apart, and the other side is left out. |
| `Choose` with a value, of which one side leaves | `if` for the side that leaves; the other side goes on after it without a block |
| `Loop` with a step | `while True:` with the body, then the step. `while c:` if the loop begins with its condition. |
| `Leave` of a loop | `break`, `continue` |
| `continue` in a loop with a step | run the step before continuing. A step with suspension points appears once, after an inner loop for the body. Continue leaves that inner loop. |
| `do … while (c)` | a `Loop` whose step tests `c` and leaves: `while True:` with the body, then `if not c: break`. So `continue` goes to the test. |
| `Leave` of a loop that is not the innermost | an `again` or `leave` flag set to `True`, then `break`. Behind each loop between stands `if leave_1: break`, and behind the last of them the `break` of the loop that is named, or its step and `continue`. |
| `switch` | a chain of `Choose` in core, so `if`, `elif`, `else` |
| `ReturnExit` | `return` or `return value`, with a transfer when needed |
| `ThrowExit` | `raise error^` |

`Leave` names its loop. Mojo has neither labels nor `goto`. The truth value of a jump is a variable of the round of the named loop and begins with `False`, so a `continue` does not leave it set. A loop without such a jump has none. A body that waits goes back to its place by skipping ([part 5](05-tasks-and-threads.md#2-the-frame)).

## 9. Loops over values

| Source | Goes on by | Item | Cost |
| --- | --- | --- | --- |
| `T[N]`, `T[]`, `Slice<T>` | an index in range while the source is stable | `rows.unsafe_get(i)` with the base taken once | [P8](../measurements.md) compares loop times |
| class with `Indexed<T>` | a number up to `count()`; `at` is an ordinary call that can fail | the value or loan returned by `at` | one call for each item |
| interface value `Indexed<T>` | the same through the dispatch method | the same | one dispatch per access |
| `string` | the next character in the bytes | the number of the character | not measured |
| `Map`, `Set` | the next entry that is not a gap | pointers to key and value in the entry | [prototype measurements](02-values.md#8-maps-and-sets) |
| `Sequence<T>` | `next(loop)`: the sequence with an item, or nothing at the end; an error is `raises` | `takeitem` moves it out of the frame | [P11 prototypes](05-tasks-and-threads.md#2-the-frame) |
| `AsyncSequence<T>` | the same, after a wait | the same | [part 5](05-tasks-and-threads.md#8-async-sequences) |

An absent item is an item: the answer of `next` says that there is one, not its value.

**Leaving a loop over a sequence.** The sequence is a planned value of the loop. After the end or an error of its own it is given up. On every other way the item is released first and then the sequence is closed, once:

    var rows = numbers(3)
    try:
        while True:
            var found = rows^.next(loop)
            if found is None: break
            rows = Sequence_2(found.unsafe_value())
            var row = takeitem[Row](found.unsafe_value())
            if row == stop:
                row^.release()
                rows^.release(loop)
                break
            …
            row^.release()
    except failure:
        …

This ran with the address checker for the end, `break` and an error, with items that Mojo releases by itself (P11).

## 10. Taking values apart

| Operation | Output |
| --- | --- |
| `Unpack` | Name the object. Read plain fields and loans in layout order and take each other owned field with `takefrom`. If any field moved out, `forget` ends the empty object. |
| `UnpackList` | the value gets a name, and a requested `count` is read first. An element that has a name is taken with `takefrom`; one of a list goes into an `Optional` through `takeelement`, or into another union after a written test. `skippedof` gives the elements in gaps as a list, `skippedfrom` those and the ones behind the last position, `tailof` those from `width` on. At the end `spentlist` frees the block of the list, and `forget` ends an array. Numbers are only read, and Mojo ends the object. |
| `Split` | `splitcheck` if failure is possible, then `firstpart` and `secondpart`: two `Span` with the same base and access |
| `SharedStep` in a place | a branch on the tag ([part 2](02-values.md#4-absence-and-unions)) |
| `Test` with several arms | [part 2](02-values.md#4-absence-and-unions) |

These cannot fail, except for `Split` and a `Bound` beside them. Each is one pass over what is moved.

## 11. Errors

- **`raises Failure`** marks a routine that can propagate an error. Waiting bodies report errors through their result. The facts of a body say it for operations. They include the failure of an `Advance`. Its block on exhaustion only breaks out of the loop. A release can fail too, because closing a task can, and for a type parameter only the closed types say whether it does. So `layout/raising` adds the releases that can fail and spreads the answers from the called bodies to their callers until nothing changes. An error leaves a `try` with a handler only through the handler or the finalizer, and a handler counts only if its body can fail. Others have no `raises`, so their calls need no `try`.
- `Failure` has text, an `offered` flag and a source place, such as `main.ts:3:9`. The text of a failure of the language is a constant, so raising it allocates nothing. No stack is recorded. `error.message` is a copy of the text.
- `new Error(text)` calls `makefailure(text, place)`. This function borrows the message and copies it into the new `Failure`. Keep the call out of line so that a check that succeeds does not initialize the failure buffer. A source expression that constructs an error without raising it still constructs it at that expression.
- [P10](../measurements.md) compares the cost of raising `Failure` with Mojo’s `Error`.
- **An error of a library.** A native function can raise `Failure` itself. The handler passes it on unchanged, including its original place and whether it has been offered to a listener. For a Mojo `Error` or another native type, the handler makes a `Failure` with the place of the call and the text that the error writes at that moment (P16). An error that cannot write itself gives the name of its type. See [part 6](06-libraries.md#7-links-and-calls).
- **What nobody caught** is in [part 5](05-tasks-and-threads.md#11-an-entry-that-waits).

**Written `try`.** A `try` with a handler is `try` with `except`. The `finally` of Mojo is not used for a finalizer of the program: what the scopes around it release comes behind the finalizer and depends on the way that led there, a way out of the finalizer takes the place of the one that waits, and in a body that waits the finalizer can contain points. So each finalizer stands behind its `try` once, and the ways through it are kept in up to two variables (`emit/control/finalizer`):

    var way: UInt32 = 0
    var error: Optional[Failure] = None
    while True:                            # one round, only if a way leaves the body
        try:
            …
            way = 1; break                 # return
        except failure:
            error = failure^
        break
    …                                      # the finalizer
    if error is not None:
        a^.release()                       # the scopes further out, up to the next finalizer
        raise error.unsafe_take()
    if way == 1:
        a^.release()
        return result^

- `return`, `break` and `continue` of the body first release the scopes inside of the `try`, then set `way` and leave the loop with one round, as they leave every inner loop. The value of a `return` waits in the slot of the result.
- **An error of a release on such a way.** If a release inside of the `try` fails after a `return`, the scopes further out release what they release for this `return`, and then its result, which nobody gets.
- **A way over a handler.** `try { return f(a); } catch { … }` releases `a` behind the `try`, because the error of this release does not belong to the handler. In Mojo everything inside of `try` belongs to its `except`. So if a release further out can fail, the `return` waits in `way` too, and the output has the form above without a finalizer (`Source.guards`). If no such release can fail, it stays inside of the `try`.
- Only ordinary exits use a handler as a boundary for delayed releases. A close passes the handler and its delayed exits, even after an inner finalizer ([part 5](05-tasks-and-threads.md)).
- `continuations` of `Verified` names the ways that wait. Those with the same releases further out and the same target have one number. Compare all possible errors and sequence closures before assigning numbers. If they release the same things behind the finalizer, emit that release sequence once without testing a number. Otherwise declare `way` and give each distinct nonempty release sequence a positive number, including the first one encountered. Zero then means no remaining releases. A numbered exit requires an enclosing finalizer. If it has already ended, the emitter has lost the destination and stops with a compiler error.
- Behind the finalizer each way goes on as if it began there: to the next finalizer around it, or to its target.
- If the finalizer never ends, nothing is written behind it. What waited is released by the lists of the ways out of the finalizer.
- **Slots.** Mojo does not know which value goes with which way. A slot that is declared outside of such a `try` and gets a value or gives it away inside uses `Keep` unless `emit/slots/space` requires `Space` ([part 3](03-loans-and-releases.md#7-releases)).
- If the finalizer has points, the required variables are fields of the frame ([part 5](05-tasks-and-threads.md#2-the-frame)).

## 12. Numbers

| Operation | Output |
| --- | --- |
| `+ - *`, bits, unary minus | the operator. All integer types wrap (P4). |
| `/`, `%` of signed integers | functions of the runtime |
| `/`, `%` of unsigned integers | `//` or `%` for a proved nonzero divisor. Otherwise use the checked runtime call |
| `%` of floats | a function of the runtime, because the one of Mojo follows the divisor: `5.5 % -2.0` is -0.5 (P4) |
| shifts | the operator for a proved count without overflow checks, otherwise a runtime call |
| `>>>` of a signed integer | the same check, then through the unsigned type of the same width for the four signed integer domains of the shared compiler, as in `Int32(UInt32(x) >> n)` |
| `**` of integers | `power` of the runtime: at most two products for each bit of the exponent. It wraps, and with `checked` it fails. The exponent 0 gives 1. |
| `**` of floats | `**` of Mojo at run time. [VALUES.md](https://github.com/tsoniclang/tsonic/blob/main/spec/current/VALUES.md) rules out compile-time evaluation and specifies the limits of agreement. |
| `checked(…)` | functions of the runtime that find an overflow |
| comparison | the operator. For object identity compare addresses, or use `is` or `is not` for an external class with identity. |

**Checks.** The emitter uses the operation’s failure facts. The runtime checks the divisor, shift count, overflow or conversion when required. The nonthrowing forms omit those checks.

**Division.** `//` of Mojo rounds down, and Tsonic rounds toward zero. The function of the runtime divides the magnitudes as unsigned numbers and sets the sign. It uses only documented operations:

| ns (P4, Mojo 1.3.0, Linux x64, `-O3`) | our function | the instruction itself | correcting `//` |
| --- | ---: | ---: | ---: |
| 32 bits, unknown divisor | 1.46 | 1.37 | 10.60 |
| 64 bits, unknown divisor | 1.39 | 1.38 to 1.39 | |
| 32 bits, divided by 10 | 0.75 to 0.76 | 0.49 to 0.55 | 1.65 |

[P4](../measurements.md) runs 200 million operations per measurement in `P4_div2` and `P4_div3`. Only the comparison uses `__mlir_op`.

**Integers from floats.** `Int32(3e10)` gives 0 and `Int32(nan)` an arbitrary number (P4), so the check comes first: truncate toward zero, then require the integer part to be at least the minimum and strictly below the exclusive upper bound. NaN fails this test.

**Rounding.** Use native floating-point arithmetic. Mojo can round a product and a sum or difference together. Preserve grouping, subnormals, signed zero, infinities and NaN. Keep conversions explicit. A 16-bit floating literal takes its exact bit pattern from the compiler. Round a conversion to `float16` or `bfloat16` once, to nearest with ties to even. In particular the discarded low bits of a `float64` or a large integer can break a tie. Widening 16-bit inputs to `float32` before the checked integer conversion keeps the input exact and the integer limits representable. On the host the floating remainder widens both small inputs and rounds the exact result to their original format. A device cannot call the host's `fmod`. It reduces the unsigned significands modulo the divisor at the divisor's exponent, returning the dividend sign even for zero. This works on the bits of subnormals on devices that flush them to zero. A zero divisor, an infinite dividend or a NaN gives NaN. A finite dividend modulo infinity gives that dividend. Programs cannot rely on agreement in the last digits across targets.

## 13. Regular expressions

[Part 19 of the specification](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/19-regular-expressions.md) says what a pattern matches: ECMA-262, edition of 2024, with the flag `u`, and the flags `i`, `m`, `s`. The runtime matches UTF-8 text with an engine written in Mojo.

| File | Owns | Excludes |
| --- | --- | --- |
| `runtime/text/pattern_steps` | from the text of a pattern and its flags to its table | whether the pattern is right |
| `runtime/text/pattern_search` | one search from a place in a text | what is done with the match |
| `runtime/text/pattern` | `RegExp`, `Match`, and the operations of part 19 | |
| `runtime/text/pattern_matches` | the frame of `findAll` | |
| `runtime/text/unicode` | the characters of each property, and the simple case folding, of Unicode 17.0 | |
| `emit/values/pattern` | the calls, and the constants of the literals | |

**Steps.** A pattern becomes one table of `Int32`: four numbers at the front (the number of groups, the number of registers, the flags, the place of the names), then the steps, then the names of the groups. A step is a kind and its numbers, and every distance in it counts from its own place. So the steps of a part can be moved as they are, and a part around it is written after it.

| Step | Does |
| --- | --- |
| a character, a set, any character | takes one character. Each has a form that goes backwards, for a look behind. |
| the start and the end of a group | writes a register |
| a fork, a jump | alternatives, in their order |
| a run | a greedy repetition of one step that takes a character: it takes all it can, and gives them back one by one. It needs one entry in the list of forks, for any length. |
| the beginning, the head and the end of a repetition | all other repetitions, with one register for the count and one for the place where the round began. The head sets the groups of the round to "took no part". |
| a reference back, `^`, `$`, `\b`, `\B` | as the edition says |
| the beginning and the end of a look | the end of a positive look gives up the forks inside of it and keeps its groups. The end of a negative one goes back to the beginning, and the way fails. |
| the end | a match |

- **A set** has 128 bits for the characters of ASCII, where the answer is complete, then sorted ranges, then references to the ranges of properties in `unicode`. A property has a start and a count. Membership is tested in the shared table.
- **With `i`** a character of the pattern is folded here and one of the text in the search. The ranges of a set get the folded form of each character that has another one. In a look behind the parts of a sequence are written in the opposite order, as the edition says.

**Search.** It goes from character to character on the bytes of UTF-8, never into the middle of one. It tries the ways in the order of the edition and goes back to the last fork when one fails. The open forks and the previous values of the registers are in one list on the heap, so neither a long text nor 256 nested groups need a deep native stack. An empty round fails once the minimum is met. A literal character in the first step allows a first-byte search when case folding is off. Some patterns need very long for some texts, which part 19 allows.

**`RegExp`** is a pointer to the table, and the owner of the table if it is on the heap.

- **A literal** is computed when the program is built: `literalpattern["ab+c", "i"]()` has its table as a `comptime` value in static memory. A program does not read the text of a literal while it runs. The same form ran with a small list of steps (P24). Literals with the same text and flags are one constant, because they are one instance of this function.
- **A pattern with a name outside of functions** is kept by the loop like a text ([part 2](02-values.md#11-constants)), because a loan of it can leave a function.
- **`new RegExp(text, flags)`** makes the table at run time, in a block that `ArcPointer` of Mojo counts. It is atomic, because a `RegExp` can go to another thread. Copying a literal counts nothing.
- **Right or wrong** is decided by the reader of the compiler, `src/patterns`. For a literal the check has done it. For `new RegExp` the runtime needs the same reader. It is written in Tsonic. The build of this repository compiles it with this backend and the files of `platform`, and joins the output into one file, `dist/mojo/tsonic_runtime/pattern_reader.mojo`. `createpattern` in `pattern_create` asks it and throws its reason. A call of `builtRegExp` needs both. The command copies the runtime package together. `pattern_steps` gets a pattern that is right.

**`Match`** has the text that was searched, start and end in bytes, a list of registers containing group ranges and any repetition or lookaround state, and the `RegExp` for the names. The text of a group is made when it is asked for.

| Operation | Function of the runtime |
| --- | --- |
| `r.test(t)`, `r.find(t)`, `r.find(t, from)` | `testpattern`, `searchpattern`, `searchfrom`. With a position first the check that it belongs to the text. What stands before it can be seen by `^`, `\b` and a look behind. |
| `r.findAll(t)` | a frame of the runtime with the number 0, which owns text, pattern and place, and searches only when the next item is asked for. The struct of `Sequence<Match>` knows it beside the generators of the program. |
| `t.replace`, `t.replaceAll` with a text | `swapfirst` or `swapevery`. Append each intervening part and its replacement, then the remaining suffix. |
| the same with a function | a loop in the program over `Rewriting`, a type of the runtime with the text, the place and the parts so far: `next` finds a match, `put` takes the text for it, `finish` gives the result. The program calls the function between them, because the runtime cannot call a function value. If it fails, the error goes on. |
| `t.split(r)` | the parts without the groups |
| `m.text`, `m.start`, `m.end` | a new text; positions |
| `m.group`, `groupStart`, `groupEnd` with a number or a name | text or position, or absence. Raise `missinggroup` if the pattern has no such group |

After an empty match `findAll`, `replaceAll` and `split` go on by one character.

**Limits.** 256 nested and 32,767 groups, which the reader checks. A search accepts at most 2,147,483,647 bytes of UTF-8. The engine checks the byte length before looking for the first match and faults on a longer text. Its capture offsets and saved positions are signed 32-bit integers.

## 14. Tests

| Proof | Group |
| --- | --- |
| the text of small bodies | output |
| every shared case with calls gives the results that it states: calls, loops, unions, errors, finalizers, function and interface values, `UnpackList`, patterns | cases |
| a function of a library as a value, an environment with captures that end in steps beside others, an owner behind an interface that slices have too | programs: `foreign` |
| boundary samples of the integer domains, shifts, narrowing and conversion from floats | runtime |
| calls, loops, divisions against Mojo written by hand | cost |
| the engine against a list of patterns, texts, matches and groups, including random samples. Omit random rows when the reference takes 5 ms or more. `test/support/patterns` writes the list with a version of Node that has Unicode 17.0. Node also finds matches between the two halves of a character, which the edition does not allow, so the list asks for each place by itself | runtime |

**Example.**

    function total(rows: Slice<int32>, limit: int32): int32 {
        let sum: int32 = 0;
        for (const row of rows) {
            if (row === limit) throw new Error("limit");
            sum += row / 2;
        }
        return sum;
    }

has this shape, with generated names shortened

    def total(rows: Span[Int32, ImmUnsafeAnyOrigin], limit: Int32) raises Failure -> Int32:
        var sum: Int32 = 0
        var i = 0
        while i < len(rows):
            var row = rows.unsafe_get(i)
            if row == limit:
                raise makefailure("limit", "main.ts:4:31")
            sum += quotient(row, 2)
            i += 1
        return sum
