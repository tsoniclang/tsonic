# 4. Functions

[Shared part 0](https://github.com/tsoniclang/tsonic/blob/checked-program/spec/current/lld/00-core-and-program.md) defines meaning. [Shared part 24](https://github.com/tsoniclang/tsonic/blob/checked-program/spec/current/lld/24-native-targets.md) supplies target queries.

How a verified body becomes a function of Mojo: `src/emit` without the bodies that wait, which are in [part 5](05-tasks-and-threads.md). Loans and releases are in [part 3](03-loans-and-releases.md).

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| `emit/routine` | the function of a body: its inputs, its result, its error | the statements |
| `emit/slots/incoming` | the inputs of a function and their names | |
| `emit/body` | one body: its operations in their order, `Protect`, `Leave` | |
| `emit/slots/store` | the variables that stand before an operation, and those that Mojo cannot follow | which slots these are |
| `emit/control/part` | a complete block with the value that it ends with | |
| `emit/frame/source` | access to verified operations and named Mojo homes | |
| `emit/slots/level`, `emit/slots/variable` | the blocks of the output, and the place where the variable of a slot is declared | |
| `emit/frame/frame` | names, prepared values and statements | |
| `emit/types/typing` | the type of Mojo for a value, a loan, an input and a function value | |
| `emit/slots/operand` | an operand as an expression, and where a result goes | how a place is written |
| `emit/operations/compute`, `emit/values/number` | arithmetic, comparison, conversion, their checks | places |
| `emit/operations/call` | conventions of the inputs, the result | which function: `Program` |
| `emit/types/arrow`, `emit/types/environment` | the code of an arrow, and the struct of what it has captured | |
| `emit/operations/closure`, `layout/environment` | environments and function values | the captures, which are in `Program` |
| `emit/values/view`, `layout/view` | construction and calls of interface values | the selected methods |
| `emit/types/dispatch`, `emit/types/callbacks` | dispatch structs, methods, native wrappers and their table | choosing legal targets |
| `emit/control/control`, `emit/control/jump` | branches, loops and jumps to enclosing loops | releases |
| `emit/operations/parts` | `Unpack`, `UnpackList`, `Split` | |
| `layout/raising` | Mojo signatures and `try` sites from the selected effects and routes | the language effect of a call or release |
| `emit/values/pattern`, `runtime/text/pattern`, `pattern_matches`, `pattern_steps`, `pattern_search` | patterns | the grammar of a pattern |
| `emit/module`, `emit/frame/link` | what a module contains and imports | names, which the printer chooses |

`build`, `array`, `constant`, `union`, `list`, `map`, `text`, `shared`, `unknown` and `struct` are in [part 2](02-values.md#1-files), `transfer`, `place`, `release` and `flags` in [part 3](03-loans-and-releases.md#1-files), the files for bodies that wait in [part 5](05-tasks-and-threads.md#1-files), `library` in [part 6](06-libraries.md#1-files).

## 2. Operations

Array literals use the closed result type. A typed variable supplies it even for a discarded result.

Cover all 36 operation tags of shared part 0, Operations. Apply `reached` before emitting anything, including imports. Use `completes` for ordinary continuations.

| Operation | Output | File | Section |
| --- | --- | --- | --- |
| `Move` | `x^`, `x` for a plain value, or `takefrom(place)` | transfer | [3.6](03-loans-and-releases.md#6-moves-stores-and-exchange) |
| `Copy` | `x` if the bits are enough, else the copy of the type | transfer | [2.10](02-values.md#10-copies) |
| `Borrow` | the place, a native reference, a view or a value, or the loan of a union | transfer | [3.3](03-loans-and-releases.md#3-which-form-a-loan-gets) |
| `Write` | assignment or a fill, after any required release | transfer | [3.6](03-loans-and-releases.md#6-moves-stores-and-exchange) |
| `Pin`, `Unpin` | no runtime operation. Hold the checked address dependencies across intervening reads, calls and failures. In `a[i]+=f()` evaluate the index once and preserve the granted destination until the write | transfer | 4 |
| `Arithmetic`, `Unary` | the operator, or a function of the runtime | number | 12 |
| `Compare` | the operator; object addresses or `is` for native identity; for positions a function that can fail | compute | 12 |
| `Not` | `not x` | compute | |
| `Convert` | `T(x)` or a checked runtime conversion | number | 12 |
| `Bound` | unsigned Below uses `i < n`, Through uses `i <= n`. Bind both once. Check when fails and (test, evaluation or unacknowledged). Keep the failed route even when omitted. | list | 11 |
| `Find` | one search for the entry. `fails` requires a hit. `misses` allows the caller to test for a miss before lending the value | map | [2.8](02-values.md#8-maps-and-sets), [3.4](03-loans-and-releases.md#4-loans-that-can-be-missing) |
| `Test` | `x is not None`, or a comparison of the tag | union | [2.4](02-values.md#4-absence-and-unions) |
| `Begin`, `Complete` | field assembly and change of state. Use the shared receiver. Constructor delivery follows part 0, Construction. | build | [2.3](02-values.md#3-classes-and-records) |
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
| `Call` with BuiltInTarget | dispatch by operation and type | call | 5 |
| `Background` | `background(task^.leave(), loop)` | suspend | [part 5](05-tasks-and-threads.md) |
| `Start`, `Await`, `Yield` | frame point | suspend, resume | [part 5](05-tasks-and-threads.md) |
| `Advance` | native request. Only waiting Produce has a frame point here | control, suspend | 9 |
| `Scope` | nothing; its slots are declared inside | control | 8 |
| `Choose` | `if`, `elif`, `else`, or a choice | control | 8 |
| `Loop` | `while` | control | 8 |
| `Protect` | `try`, `except` and a separate finalizer. Bind the handler error once at entry. | body, finalizer | 11 |
| `Leave` | `return`, `break`, `continue`, `raise` | body, scope | 8 |

A place starts with a slot or a module constant. Pass that root directly
to its reader. A branch joins two values only when both arms continue
with a value. If only one does, continue with that arm. A union test
with a known answer still evaluates the operand. Otherwise, after the
optional case, start the tag comparison with the first selected arm.

## 3. Instances

- Emit a function for each selected instance, or an initializer for a constructor. A closure with captures takes its environment first. Use only the freshly verified closed body. A folded arm can leave a block empty. Read its Empty start. Never reuse generic operation positions or template effects. In `try { const x=make<T>() } catch { recover() }` the instantiated end of x alone can select `except failure: recover()`.
- A generated function is an instance. Use its supplied origin for diagnostics.
- A slot can be without a name. Then the binding has none either, and the printer makes one.
- An arrow with fewer inputs than its type has all inputs in core. The ones that are left out are declared without a name of the program.

**Generic code.** Emit only closed instances. What each part of the language for generic code is here:

| Part | In Mojo |
| --- | --- |
| instance of a function, a class, a record | a function or a struct of its own ([part 2](02-values.md#2-the-form-of-each-type)), using the allocated name ([part 1](01-output.md#6-names)) |
| copy before a call | follow the shared placement view (§4). Bind scalars by value. |
| default of a type parameter, types that follow from a claim | nothing. The instance has the types that were found. |
| `...xs` as a list of types | nothing. The instance has one input for each. |
| union as a bound, `typefn` with an entry for each arm or each type of numbers | nothing. The instance has the arm or the type that was chosen, and the operation of this type. |
| higher kinds, `F<_>` | nothing. `F<int32>` is closed in each instance, and uses that type’s representation. |
| several constructors, methods or static functions with one name | [part 2](02-values.md#3-classes-and-records) |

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

**Order.** Ask shared `nesting(verified,Late)` once. At each ordered use nest only a consecutive suffix with `here` in operand order. Save preceding siblings first if one needs a name. Independently use the indicated original place only with `original`, preserving `via` conversions. Drop a silent result only with `spares`. Otherwise bind Copy, Borrow with saved indices, Move, constants and checks at their own operations. Preserve the return handoff.

For a proved original read through one Borrow use the place at the indicated read, preserving its grant. A checked address can outlive the native try that obtained it. Keep the typed pointer in the enclosing block and bind it only on success. Never repeat the check.

For `Pair(owner, fail())`, if Move precedes fail the temporary now owns the value. Use its failed route. Only Call transfers the prepared inputs to Pair. For `two(a,bump(a))` bind `var first = a` before calling bump. Declare each home in the least block covering uses and actions. Put partially filled values in Space where required by part 3.

**A temporary that is lent out of a block.** In `(when ? name.split("/")[0] : name).split(".")` the list of the first arm is lent, and the loan is used behind the branch. The list belongs to the full expression, but Mojo ends a variable with its block. So if a loan leaves a block, the lent temporaries of the block are declared further out, at most in the scope that they have in core. Only one way fills them, so each is a `Keep`.

```mojo
var t_5 = Keep[List[String]]()
var t_3: Pointer[String, ImmUnsafeAnyOrigin]
if when:
    t_5.fill(splittext(name, "/", place))
    t_3 = lend(t_5.at()[0])
else:
    t_3 = lend(name)
```

## 5. Calls and results

| Input | Declared | At the call |
| --- | --- | --- |
| read | `x: T` | the place, or a value |
| read of a union | the form selected by [part 3](03-loans-and-releases.md#4-loans-that-can-be-missing) | lend the stored arm or pass on its loan |
| read, a native class or an owner that must keep its address | `ref[ImmUnsafeAnyOrigin] x: T` ([part 3](03-loans-and-releases.md#3-which-form-a-loan-gets)) | `lend(place)[]` |
| `mut<T>` | `mut x: T` | the place, `rows[i]` for an element with the base taken once, `p[]` for a stored loan for change |
| `owned<T>` | `var x: T` | `x^`, `x` for a plain value, or a new value |
| `Slice<T>`, `mut<Slice<T>>` | `x: Span[T, wildcard]` | a part, or the whole |

- Prefix substitutions follow part 2 §§6–7 at Replace only.
- Source inputs keep the order of `Call.inputs`. The receiver is at position 0. Only an origin counts it separately.
- A result that is a loan has the form of [part 3](03-loans-and-releases.md#3-which-form-a-loan-gets): a `Pointer` with the access that the signature states, the loan of a union, a view, or the value of a number.
- Prepare disjoint projected addresses from the granted supports before using `mut`. Never lend a whole base instead of its two disjoint parts.
- Use the loop answer from part 1 §3. Pass the loop after any environment or constructor selector and before source inputs.
- Follow an inline marker when supported. Part 5 §7 covers generator helpers.
- Prepare all inputs by G1–G7 in part 3, including the receiver. For `fn(row[i],row[j])` evaluate the indices and checks in order, then pass the separately prepared places. A known closure, interface entry or native wrapper must use that same preparation. Keep the prepared function value live through inputs and the call. Never take its environment to invoke it. A known target may omit only the dispatch.

InstanceId calls the emitted routine. SlotTarget indexes the first input's delivery. ValueTarget reads its callee slot or constant without taking it. A known instance, closure or external calls the routine, environment entry or provider directly. A direct call without an environment needs no descriptor read. Keep any evaluation and cleanup of its producer at the supplied cuts. Null uses dispatch. ExternalId uses part 6. BuiltInTarget dispatches once below. The 84 cases execute the corresponding rows of shared part 0, Steps of built-in calls and Results. Preserve all failure and transfer cuts.

| Operation | Mojo implementation |
| --- | --- |
| `builtShared`, `builtAtomic`, `builtMutex` | shared block, atomic cell or lock constructor |
| `builtError`, `builtErrorText` | Failure construction or text read (§11) |
| `builtWeaken`, `builtUpgrade`, `builtLoad`, `builtStore`, `builtLock` | weak reference, optional strong claim, atomic load or store, or checked acquisition |
| `builtCount`, `builtAdd`, `builtInsert`, `builtAppend`, `builtAppendOwned` | count, list insertion or copied or consuming extension (part 2 §6) |
| `builtPop`, `builtRemove`, `builtExchange` | take last, take indexed or swap in native storage |
| `builtClear`, `builtReserve`, `builtResize` | clear, reserve or resize. Use Shorten and EndRemaining for detached parts |
| `builtPart`, `builtPartToChange` | construct read or mutable Span |
| `builtMap`, `builtSet`, `builtGet`, `builtPut`, `builtReplace`, `builtTake`, `builtInclude`, `builtExclude`, `builtFound` | map and set operations of part 2 §8. Found reads the saved Entry. Put keeps its held replacement through EndRemaining |
| `builtJoin`, `builtIsEmpty`, `builtByteCount`, `builtCharacterCount`, `builtCompare`, `builtContains`, `builtStartsWith`, `builtEndsWith`, `builtSplit`, `builtReplaceAll`, `builtTrim`, `builtUpper`, `builtLower`, `builtToBytes` | String operations, UTF-8 helpers and Unicode tables (part 2 §7) |
| `builtStart`, `builtEnd`, `builtFind`, `builtFindLast`, `builtSlice`, `builtOffset16`, `builtAt16`, `builtAfter`, `builtNext`, `builtPrevious`, `builtCode` | position operations on the retained text with byte offsets |
| `builtParse`, `builtFromCode`, `builtFromBytes` | numeric reader (part 2 §7), scalar or UTF-8 decoder |
| `builtRegExp`, `builtTest`, `builtMatch`, `builtMatches`, `builtSwap`, `builtSwapAll`, `builtRewrite`, `builtRewriteAll`, `builtDivide` | pattern reader, search and replacement (§13) |
| `builtMatchText`, `builtMatchStart`, `builtMatchEnd`, `builtGroup`, `builtGroupStart`, `builtGroupEnd`, `builtNamed`, `builtNamedStart`, `builtNamedEnd` | match register access by number or name (§13) |
| `builtUnknown`, `builtAsText`, `builtAsTruth`, `builtAsNumber`, `builtIsAbsent` | box and projections (part 6) |
| `builtReplaceValue` | exchangeplace (part 3 §6) |

## 6. Function values

[Fixed functions](../lowering.md#4-fixed-functions-4) need no binding, descriptor construction, disposal or declaration when the only uses are direct calls and vacuous ends. Keep any effects of evaluation and projected flag changes. An unknown supplier keeps the full obligation.

A closed example without outside suppliers uses a dispatch number and an environment pointer. The example number is private.

    struct Function_3[origin_r: ImmOrigin](Movable, TrivialRegisterPassable):
        var code: UInt32
        var object: Pointer[NoneType, Self.origin_r]      # the environment

        def call(self, n: Int32) raises Failure -> Int32:
            if self.code == 0:
                return total_closure(known[Captures[Read]](self.object), n)
            return plus(n)

- **Why a number.** Mojo 1.3.0 refuses a function whose address is needed to instantiate that function. A recursive function that makes a closure around a call of itself can create such a cycle. Direct calls in a cycle are allowed. [P31](https://github.com/tsoniclang/tsonic-mojo/blob/f91e8c3756b46a9af58c46ecdcc1ee8b7260f6f2/docs/design/measurements.md) compares five numbered alternatives with calls through an address.
- Number selected alternatives. Use part 1 §3 for the loop and the checked effects for failure. A known supplier permits direct invocation.
- Read copies the descriptor bits. Change points to the variable. Only the owner ends the environment.
- **Storage.** With `inside` use one stable caller slot per build, in the frame across waits. Otherwise use an independent block. Give local and independent storage distinct dispatch numbers, even for one delivery. Transfer prepared captures in order. Never reread `Capture.source`. Empty environments need no allocation.
- **Incoming values.** When `Selection.outside.gives(type)` holds, reserve code `0xffff_ffff` for an incoming supplier, even with no local cases. Test local numbers before this case. The descriptor points to `Native_<descriptor>` in the same module. Its fields are a context of the descriptor's erased pointer type, one thin address per call (`call` or `call_N`) and one for `release`. Each takes context first, then the exact method inputs including any loop. Keep the method result, access and failure channel. A mismatched required binding gives MOJO_LINK at first use.
- Lend a stable record with `objectof`. Transfer an owned one with `newobject`. Read its entry with `known`. On an owned end, including a release step, use `takeobject` to remove the record before invoking its consumer. A consuming receiver transfers its context the same way to the selected method. No second end on failure. Test an external increment and an interface method, alone and beside a local supplier, including call and end failures.
- Dispatch end once at the checked action, even without invocation. For `move(()=>f(a,b))` end b then a, including on error. Free only a separate block.
- Store each capture by position as `capture_N`, including loans. The routine beside its environment takes that pointer first. Omit both for an empty environment.
- A function value that is stored in a field, a list or a map is the same two fields.

The same descriptor covers all suppliers of one closed signature. Use `Outside.crosses` for boundary representation. Only `gives` introduces a native supplier.

**Function inputs of native files (P33).** A call to such a file constructs `Edge_3(f)` at the argument. Emit one struct per combination of the function type, native trait and ownership. Its only field holds the ordinary function representation. The module of function types imports the trait, which depends on the runtime and native declarations alone. The function type itself has no native traits and never changes when a use is added. A loan wraps the same two fields for reading for the duration of the call. The native function cannot consume the borrowed argument, including when the callback changes its captures.

- `invoke(self, mut loop: Loop, …) raises Failure` takes the declared inputs after the loop. It loads the address of the ordinary `call` method and invokes it with exactly the inputs that method takes, including the loop only when required. A failure leaves through the same typed error. There is no change to calls made by the program itself.
- `end(deinit self, mut loop: Loop) raises Failure` consumes the function. With a planned release it calls that release once with its ordinary arguments. The wrapper for an owner is `not Deinitable`, so native code must end it or transfer it on every exit. With no planned release the method needs no operation.
- **Recursive registration (P31).** A library may take the address of its own generic handler. Instantiating the handler reaches `invoke` or `end`, which can enter user code and register a handler of the very same type. Mojo can then require the address before it has finished instantiating that function. Break this cycle at the native boundary for every callback. Store the typed call address once per function type, plus the address of its release if an owner needs one, in one table per loop. The wrapper reads the corresponding address before passing the loop to it. The function itself still uses a number for ordinary dispatch. Only loop construction takes addresses. See [part 5](05-tasks-and-threads.md).
- `emit/types/callbacks` takes the receiver convention, parameter run and outcome from the method itself. Its thin signature includes the concrete receiver type.
- P33 measures the trait call against a direct call, and checks the import, the move-only type and the bound in the document of the native module.

## 7. Interface values

Each interface has the same number and pointer convention. Example with two local suppliers only

    struct Shape[origin_r: ImmOrigin](Movable, TrivialRegisterPassable):
        var code: UInt32
        var object: Pointer[NoneType, Self.origin_r]

        def call_0(self) raises Failure -> Int32:
            if self.code == 0:
                return area(known[Circle](self.object)[])
            return area_1(known[Square](self.object)[])

- Use `InterfaceLayout.requirements` by position. Match native members by their supplied ids. Local cases use `Delivery.methods`. With `Outside.gives` include the incoming case of §6 with a typed entry per requirement, respecting receiver access, and an owned end. A slot with neither kind is unreachable.
- **A call that never returns** has the result `Never`, also through a function value or an interface value. Mojo then knows that nothing follows it.
- For owning InterfaceBuild use §6 storage by `inside`. Move the object once. End it before reclaiming storage.
- **A loan for reading** has the same type and fields. Its object is the place that is lent. From an owned value it is a copy of the fields. So nothing is stored for a loan, and it can leave the function, also as an arm of a union:

      function either(a: Tile): borrow<Shape | Dot, a> { return a; }

- A Change loan of an existing interface variable points to that variable and can replace the owned descriptor. For InterfaceBuild use its actual access. Own transfers the object, Read preserves a read view, Change retains the original mutable backing for the granted projection. Never point into a temporary descriptor for a returned right. If a native provider cannot preserve a required replacement through its representation, report MOJO_LINK at that use.
- **From a slice.** A slice as `Indexed<T>` has no object that a pointer could name, because a loan of it is the view itself. If `delivery` has a slice for an interface type, the struct has a third field, the count, and `object` is the address of the first element. For every other class behind this interface the count is 0.
- A branch gives the object the access of the receiver.
- An interface as a bound of a type parameter needs none of this: the instance is closed and calls the function directly.
- Traits of Mojo are not used, because a trait has no value that hides its type.

## 8. Control flow

[Ordinary control and results](../lowering.md#5-ordinary-control-and-results-6-r5-r6-r13) governs the direct return, native loop guard, match, known alternatives and a single return through a finalizer. The explicit forms below apply where additional work requires them.

[Lowering §18](../lowering.md#18-ordered-cases-from-the-shared-choice-proof-6) owns selection of a native match from the shared ordered choice query. Keep branch bindings and failure routes in the ordinary body writer.

| Operation | Mojo |
| --- | --- |
| `Choose` | With only one possible edge, evaluate the condition once and enter that arm unconditionally with its projected work. Otherwise use `if` and `else`. Two values with shared placement permission can use a conditional expression, `and` or `or` |
| chain of `Choose` in successive no blocks | walk and print a flat `elif` chain iteratively. Read `here` on the test use even when its producer is a `Write` into a temporary. Preserve each condition's preparation and boundary exits |
| `Test` | evaluate the place and test its tag against arms, even when the comparison folds |
| `Choose` with a value, of which one side leaves | `if` for the side that leaves; the other side goes on after it without a block |
| ordinary `Loop` | Shared Body guard as `while test:` where representable. Otherwise `while True:` with the test at its original place and the actual step |
| BreakExit, ContinueExit | `break`, `continue` at the named loop phase |
| `continue` in a loop with a step | use LoopStep from the body and LoopBody from the step. A step with suspension points appears once after an inner loop for the body. Never run the step twice |
| `Leave` of a loop that is not the innermost | an `again` or `leave` flag set to `True`, then `break`. Behind each loop between stands `if leave_1: break`, and behind the last of them the `break` of the loop that is named, or its step and `continue`. |
| `ReturnExit` | `return` or `return value`, with a transfer when needed |
| `ThrowExit` | `raise error^` |

Use a native flag only to cross an intervening loop. Reset it at the named round. First and Next enter the named block or statement. Completed uses the composite's completed edge. LoopBody and LoopStep enter those phases. AfterLoop reaches the loop's completed edge. Handler binds Raising. Finalizer saves a Waiting activation. ResumeWaiting continues its route. Paused saves a frame. Caller returns a value or void, CallerError raises or delivers failure, Closer returns the close outcome and Stop ends the root. Use `arrival` for each change of context.

The saved reason tells which native home to use. Normal carries none. Returning keeps Void or the Value slot with its mode. Raising moves the current error. Breaking and Continuing carry a loop id. ClosingBody keeps the close link and any error. Use each EdgeWay directly. For completed take the ordinary continuation, for failed enter error handling and for closed use part 5 §6. Use left on Leave, yes and no at Choose and ended at exhaustion. A handler initializes its scope before taking the error. A finalizer binds the pending error or return. Follow the given loss boundary and ResumeWaiting once.

Closing with an error is a failing transfer. At the end of a finalizer resume exactly one recorded arrival. Make alternatives mutually exclusive so each saved owner can be taken only once.

## 9. Loops over values

`request(loop)` is the sole switch. Null uses §8 with the actual operations, including any count and at calls. Otherwise use the named Advance and its Item. Keep one prepared source per activation. The examples show rounds without extra exit actions. Element and Entry use addressable record payloads here. Scalar loans can use value bindings. The exhaustion break abbreviates the ended route into the end block and its Leave. A break in the body follows its own left edge. At each item emit completed before the supplied bindings. Run all actions of those routes. Fallthrough or a surviving local continue enters the empty step before another request.

**Element.** For `for (const x of slice) use(x)` take the view including its offset. Apply [the read-round rule](../lowering.md#3-read-rounds-and-presence-1-3-7-12). Retain explicit progress when the frame needs a position or exhaustion has additional work. In that case save the position before advancing and use `view[Int(at)]` after the test.

```mojo
for x in view:
    use(x)
```

**Entry.** For `for (const [k,v] of m) use(k,v)` skip holes in insertion order. A set omits the value. A finally uses the same at through the end of that round.

```mojo
var progress = 0
while True:
    while progress < len(m.keys) and m.keys[progress] is None:
        progress += 1
    if progress == len(m.keys): break
    var at = progress
    progress += 1
    ref k = m.keyat(at)
    ref v = m.valueat(at)
    use(k, v)
```

**Scalar.** For `for (const c of text) use(c)` obtain a flat UTF-8 view once. Keep the private byte cursor separate from the uint32 result. Use native Int for byte offsets and lengths in the decoder.

```mojo
var offset = 0
while True:
    if offset == len(text.as_bytes()): break
    var c = characterat(text, offset)
    offset += Int(characterwidth(c))
    use(c)
```

**Produce.** Apply part 5 §7 to a synchronous sequence. In a consuming round the callback takes the place of the request and receives the actual item. Keep the checked item bindings, round, step, changes and departures. The following is the request form. For `for (const row of rows) use(row)` test presence of the answer even when Row can be absent. Take the item through the single occupancy of part 5.

```mojo
while True:
    var found = rows^.next(loop)
    if found is None: break
    rows = Sequence_2(found.value())
    var row = takeitem[Row](found.value())
    use(row)
```

For `for await (const row of rows) use(row)` split that same while at its one pending request as in part 5 §8. Only Value restores rows before the item. Exhausted enters ended. Error enters failed without a producer. The checked action closes a remaining producer on early departure. No prefetch.

When a body pauses, save progress with its live source and current indices with the live places that use them. Restore enclosing cursors first. Resume inside the round, even in a finalizer. Neither the request nor the bindings run twice.

## 10. Taking values apart

| Operation | Output |
| --- | --- |
| `Unpack` | Take every field once in layout order into its part slot, including loans, String and unnamed fields. Use `takefrom` for manual storage. A String leaves no original bytes to destroy. Forget only the empty shell. |
| `UnpackList` | Use the shared symbolic partition (part 24, State) at actual count. Transfer each present position once. For each interval with no destination, end any native storage in reverse, clipped to the original count, before `spentlist` or `forget`. Test a long String in a fixed-array gap and a list tail under the memory checker. Retain separate ends of skipped owners. |
| `Split` | `splitcheck` if failure is possible, then `firstpart` and `secondpart`. Preserve the backing and checked read or change grants on the two disjoint intervals. Never split a second time |
| `SharedStep` | use the tag and MemberField position from part 3 §2 |
| `Test` with several arms | [part 2](02-values.md#4-absence-and-unions) |

For `const [x]=move(xs)` with two strings, `takeelement` gives the first. Destroy the second before freeing empty storage. An empty list gives absence. A tail beginning at width excludes all prior gaps. Use one pass over transferred and remaining elements. Keep a failed split or bound at its own site. No additional language failure arises from the native partition.

## 11. Errors

- `effect()` selects no escaping error for NeverFails and a failure channel for ReleaseFailureOnly or WrittenFailurePossible. Use `fails(operation)` at each direct step and the action's own failure answer at cleanup. A linked native entry can narrow the failure bound as in part 6 §8. Omit its impossible failed edge both at the call and when finding the sources of a handler. Emit an except for a checked Handler destination, including one reached only from a failed end or resumed transfer. A synchronous routine uses `raises Failure`, a waiting body delivers through its result.
- At a failed language check select the exact string by check kind from shared part 0, Language faults, including the shared reader's first reason. For example zero division uses `Division by zero`. Store immutable text and the operation origin in Failure. No provider prefix. Forward the same error across callback, await, cleanup and rethrow.
- `builtError` calls `makefailure(text, place)` at construction. `builtErrorText` reads the text alone. The private offered bit only records notification.
- [P10](https://github.com/tsoniclang/tsonic-mojo/blob/f91e8c3756b46a9af58c46ecdcc1ee8b7260f6f2/docs/design/measurements.md) compares the cost of raising `Failure` with Mojo’s `Error`.
- For a provider error use part 6, Errors. Preserve the text even when a provider supplied no message.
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
        raise error.take()
    if way == 1:
        a^.release()
        return result^

- Place native handlers around the checked body and its actions using the Protect blocks and boundary starts. An empty block still has a boundary. Do not catch a failure from the same handler or its finalizer.
- Save a continuation per active finalizer. Use a local `way` to encode the checked resume route and reason, with the payload in its typed home. Bind parent, closing link and payload home to this entry. A nested entry uses a different home from its parent. Static Waiting and Closing ids identify local rows. A parent can be implicit in structured code or a field of a parked frame. Never specialize the finalizer to the set of possible outer stacks. Empty cleanup on `if(c) break; else continue;` still gives two jumps.
- On a failed end advance past the consumed owner. Use the failure answer of that action. Run Lose only where supplied. A pending owned return gets one consume, by delivery or displacement. A pending loan is relinquished without destroying its referent.
- Write the source finalizer once. Its last ordinary edge or its empty boundary resumes the saved transfer on ResumeWaiting. An overriding exit takes its own route. Do not add a final success event or resume twice. Context changes apply only on arrival. A successful local handler leaves the enclosing binding intact. Resume only the matching entry. A displaced result is unavailable after Lose, even on failure. A missing binding or a jump to a different entry stops emission.
- For `try { return open() } finally { fail() }` keep a result cell and an optional error. If open failed there is no result to lose. If fail throws after open succeeded, `result.take().release()` precedes propagation. A failure of that release wins. Otherwise deliver the saved error or `return result.take()`. A nonreturning path needs no invented delivery.
- Use `Keep` or `Space` only where the checked path join needs a cell under part 3.
- If the finalizer has points, the required variables are fields of the frame ([part 5](05-tasks-and-threads.md#2-the-frame)).

For `try{return make()} finally{try{note()}catch{recover()}}` bind the saved outcome of make before entering the finalizer. On local failure emit `except failure: recover()`. If recovery succeeds, `return result.take()` belongs only to the saved return. An earlier failure of make instead continues raising its saved error. Both callers use the same code for note. No handler may infer the outer reason from the presence of a native error.

## 12. Numbers

Use shared part 0, Scalar operations at the closed width of part 2 §2. Generate these cases directly.

| Selector | Mojo |
| --- | --- |
| Exact, Wrapping, Checked, IEEE | exact-width instruction, low bits, checked helper or native floating operation respectively. Preserve the check at its given cut. |
| Add, Subtract, Multiply, Positive, Negate | native arithmetic or checked helper. Positive evaluates its input once. |
| Divide, Remainder | signed magnitude helper below, unsigned `//` or `%` after zero check, floating division or truncated remainder helper |
| Power | integer exponentiation by squaring with the selected product checks, or platform floating power |
| BitAnd, BitOr, BitXor, Complement | native bit operators |
| ShiftLeft, ShiftRight, ShiftRightUnsigned | check count before the shift where required, check the left product under Checked, use unsigned bits for zero fill then restore the domain |
| Preserve, IntegerModulo, RoundInteger, TruncateOrFault, RoundFloat | exact cast, narrow or checked cast, direct one-round conversion, checked truncation below, destination rounding. Use a bit conversion helper if an intermediate native cast would round twice. |
| Equal, NotEqual, Less, LessEqual, Greater, GreaterEqual | `==`, `!=`, `<`, `<=`, `>`, `>=`. Use the domain or checked Position comparison. Truth, Text and Identity permit equality tests alone. Compare text by value and identity by address or native `is`. |

**Division.** `//` of Mojo rounds down, and Tsonic rounds toward zero. The function of the runtime divides the magnitudes as unsigned numbers and sets the sign. It uses only documented operations:

| ns (P4, Mojo 1.3.0, Linux x64, `-O3`) | our function | the instruction itself | correcting `//` |
| --- | ---: | ---: | ---: |
| 32 bits, unknown divisor | 1.46 | 1.37 | 10.60 |
| 64 bits, unknown divisor | 1.39 | 1.38 to 1.39 | |
| 32 bits, divided by 10 | 0.75 to 0.76 | 0.49 to 0.55 | 1.65 |

[P4](https://github.com/tsoniclang/tsonic-mojo/blob/f91e8c3756b46a9af58c46ecdcc1ee8b7260f6f2/docs/design/measurements.md) runs 200 million operations per measurement in `P4_div2` and `P4_div3`. Only the comparison uses `__mlir_op`.

**Integers from floats.** `Int32(3e10)` gives 0 and `Int32(nan)` an arbitrary number (P4), so the check comes first: truncate toward zero, then require the integer part to be at least the minimum and strictly below the exclusive upper bound. NaN fails this test.

**Rounding.** Follow shared part 0, Scalar operations and Where targets may differ. Permit only the stated default fusion and floating power latitude. For `-5.5 % 2.0` require `-1.5`. Preserve order, signed zero and subnormals. Convert directly to half widths with guard and sticky bits. Use the [same native reduction](../lowering.md#8-host-runtime-boundary-21-27-28) of unsigned significands on host and device, including the half widths.

## 13. Regular expressions

Use the reader, dialect and Unicode version of shared part 0, Language faults. The runtime implements that same reader for dynamic arguments.

| File | Owns | Excludes |
| --- | --- | --- |
| `runtime/text/pattern_steps` | from the text of a pattern and its flags to its table | whether the pattern is right |
| `runtime/text/pattern_search` | one search from a place in a text | what is done with the match |
| `runtime/text/pattern` | RegExp, Match and the pattern calls of §5 | |
| `runtime/text/pattern_matches` | the frame of `findAll` | |
| `runtime/text/unicode` | the characters of each property, and the simple case folding, of Unicode 17.0 | |
| `emit/values/pattern` | the calls, and the constants of the literals | |

**Steps.** Use wide offsets for positions and instruction distances. Compare normalized decimal digit runs before encoding a repetition. Preserve a large finite bound as digits with a counter of the required width. A large finite upper bound never denotes infinity. For example `a{2147483649,2147483648}` is invalid. The instruction table has four numbers at the front (the number of groups, the number of registers, the flags, the place of the names), then steps and group names. A step is a kind and its numbers, and every distance in it counts from its own place. So the steps of a part can be moved as they are, and a part around it is written after it.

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

**Search.** It goes from character to character on the bytes of UTF-8, never into the middle of one. It tries the ways in the order of the edition and goes back to the last fork when one fails. The open forks and the previous values of the registers are in one list on the heap, so neither a long text nor 256 nested groups need a deep native stack. An empty round fails once the minimum is met. A literal character in the first step allows a first-byte search when case folding is off. Some patterns need very long for some texts.

**`RegExp`** is a pointer to the table, and the owner of the table if it is on the heap.

- **A literal** is computed when the program is built: `literalpattern["ab+c", "i"]()` has its table as a `comptime` value in static memory. A program does not read the text of a literal while it runs. The same form ran with a small list of steps (P24). Literals with the same text and flags are one constant, because they are one instance of this function.
- **A pattern with a name outside of functions** is kept by the loop like a text ([part 2](02-values.md#11-constants)), because a loan of it can leave a function.
- **`new RegExp(text, flags)`** makes the table at run time, in a block that `ArcPointer` of Mojo counts. It is atomic, because a `RegExp` can go to another thread. Copying a literal counts nothing.
- At a dynamic call run the same checks in the same order and report the first reason verbatim. A literal already passed.

**`Match`** has the text that was searched, start and end in bytes, a list of registers containing group ranges and any repetition or lookaround state, and the `RegExp` for the names. The text of a group is made when it is asked for.

| Operation | Function of the runtime |
| --- | --- |
| `r.test(t)`, `r.find(t)`, `r.find(t, from)` | `testpattern`, `searchpattern`, `searchfrom`. With a position first the check that it belongs to the text. What stands before it can be seen by `^`, `\b` and a look behind. |
| `r.findAll(t)` | a frame of the runtime with the number 0, which owns text, pattern and place, and searches only when the next item is asked for. The struct of `Sequence<Match>` knows it beside the generators of the program. |
| `t.replace`, `t.replaceAll` with a text | `swapfirst` or `swapevery`, copying literal spans |
| the same with a function | a loop in the program over `Rewriting`, a type of the runtime with the text, the place and the parts so far: `next` finds a match, `put` takes the text for it, `finish` gives the result. The program calls the function between them, because the runtime cannot call a function value. If it fails, the error goes on. |
| `t.split(r)` | separate piece and search offsets for Divide |
| `m.text`, `m.start`, `m.end` | a new text; positions |
| `m.group`, `groupStart`, `groupEnd` with a number or a name | text or position, or absence. Raise `missinggroup` if the pattern has no such group |

Implement Matches, Swap, Rewrite and Divide by shared part 0, Results. Keep the search cursor distinct from text still owed after an empty hit.

**Limits.** Apply the reader limits in shared part 0, Language faults. Saved byte positions and captures use Int32, reserving the negative sentinel for an unmatched group. Before searching a text longer than 2,147,483,647 bytes, stop with the explicit size error from `checklength`.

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
            var row = rows[i]
            if row == limit:
                raise makefailure("limit", "main.ts:4:31")
            sum += quotient(row, 2)
            i += 1
        return sum


### Two mutable elements

For [lowering §14](../lowering.md#14-two-distinct-elements-at-a-known-call-8), `selection/elements` owns the selected shapes and uses. A private shape lives in the callee module and has a distinct local name when the ordinary shape also has users. `emit/operations/call` passes the common owner and indices. `emit/slots/incoming` and `emit/routine` give the two places to the ordinary body. The writer never rechecks or relaxes a loan.

### Common fault construction

For [lowering §20](../lowering.md#20-a-selected-failure-report-and-the-private-rust-service-21),
register the closed checked factory at each origin and the checked
decoder at the corresponding external adapter. Handle provider issues
before ordinary entry selection issues. The source instance returned
for each reached request supplies its function identity and signature.
Require one class identity for all report results. No absent request can
justify emitting an operation. Keep the checked constructors total.

In the generated fault module alias `Failure` to that class. Give the
factory owned text, the place at the origin and an optional detail.
The standard fault strings and errors constructed by users carry no
detail. A typed host call constructs its own report at the origin. A
private `hostFailure` projection takes a loan and returns an independent
optional copy of the detail. Carry that report through handlers and
pending storage without extracting its fields for transfer. End a
displaced report once. Keep the initial offered flag false, even for
a repeated literal. Reading the public message observes text alone.
