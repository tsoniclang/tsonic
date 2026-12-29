# 4. Functions

[The checked program](../../../shared/design/HLD.md#5-core-program) defines meaning. [The target interface](../../../shared/design/hld/writers.md) supplies target queries.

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
| `emit/types/dispatch`, `emit/types/callbacks` | dispatch structs, methods and native wrappers | choosing legal targets |
| `emit/control/control`, `emit/control/jump` | branches, loops and jumps to enclosing loops | releases |
| `emit/operations/parts` | `Unpack`, `UnpackList`, `Split` | |
| `layout/raising` | Mojo signatures and `try` sites from the selected effects and routes | the language effect of a call or release |
| `emit/operations/machine`, `emit/operations/word` | [machine instructions](10-machine.md#2-actions) | ordinary package code |
| `emit/module`, `emit/frame/link` | what a module contains and imports | names, which the printer chooses |

See [part 2](02-values.md) for construction, arrays, constants, unions, lists, text and structs.

## 2. Operations

Array literals use the closed result type. A typed variable supplies it even for a discarded result.

Cover each operation tag of the operations. Apply `reached` before emitting anything, including imports. Use `completes` for ordinary continuations.

| Operation | Output | File | Section |
| --- | --- | --- | --- |
| `Move` | `x^`, `x` for a plain value, or `takefrom(place)` | transfer | [3.6](03-loans-and-releases.md#6-moves-stores-and-exchange) |
| `Copy` | duplicate the permitted representation, preserving read origins | transfer | [2.10](02-values.md#10-copies) |
| `Borrow` | the place, a native reference, a view or a value, or the loan of a union | transfer | [3.3](03-loans-and-releases.md#3-which-form-a-loan-gets) |
| `Write` | assignment or a fill, after any required release | transfer | [3.6](03-loans-and-releases.md#6-moves-stores-and-exchange) |
| `Pin`, `Unpin` | no runtime operation. Hold the checked address dependencies across intervening reads, calls and failures. In `a[i]+=f()` evaluate the index once and preserve the granted destination until the write | transfer | 4 |
| `Arithmetic`, `Unary` | native operator or width-specific helper. Unary reads once and always proceeds. | number | 12 |
| `Compare` | compare in the supplied domain, retaining native identity where required | number | 12 |
| `Not` | `not x` | compute | |
| `Convert` | `T(x)` or a checked runtime conversion | number | 12 |
| `Bound` | unsigned Below uses `i < n`, Through uses `i <= n`. Bind both once. Check when fails and (test, evaluation or unacknowledged). Keep the failed route even when omitted. | list | 11 |
| `Test` | `x is not None`, or a comparison of the tag | union | [2.4](02-values.md#4-absence-and-unions) |
| `Begin`, `Complete` | field assembly and change of state. Use the shared receiver. Constructor delivery follows the construction rules. | build | [2.3](02-values.md#3-classes-and-records) |
| `ArrayBuild`, `ArrayFill` | a list in brackets, or `Array[T, N]()` | array | [2.5](02-values.md#5-fixed-arrays) |
| `Unpack`, `UnpackList`, `Split` | the parts into their slots | parts | 10 |
| `ClosureBuild` | an environment and a function value | closure | 6 |
| `InterfaceBuild` | a delivery number, an object pointer and any slice count | view | 7 |
| `Widen` | nothing if the form is the same. Else for a value the wider struct with the same tag, and for a loan the arm or its typed loan with the tag. | union | [2.4](02-values.md#4-absence-and-unions), [3.4](03-loans-and-releases.md#4-loans-that-can-be-missing) |
| `Join` | a join or a checked in-place suffix append | text | [2.7](02-values.md#7-text) |
| `Call` of a function of the program | `f(a, b)`; the receiver is the first input | call | 5 |
| `Call` of a function value | direct supplier or `f.call(executor, a)` when required | closure | 6 |
| `Call` through an interface | selected requirement with its receiver and any executor | view | 7 |
| `Call` of an external function | the link with its conversions | library | [6.7](06-libraries.md#7-links-and-calls) |
| `Call` with MachineTarget | [dispatch by typed operation](10-machine.md#2-actions) | machine | 5 |
| `Background` | hand off the task at the marked operation | suspend | [part 5](05-tasks-and-threads.md) |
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
- Ask `key.made()` before reading a declaration. A made copy body has only the closed owner key, without a declaration, quotes or type arguments. Name it from that type. Use the published module of the class or the first requesting module of a record or union and the first request site in program order. Emit the checked instance once even for multiple call sites and Resize. Keep its ordinary callees, failure and cleanup.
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
- Use the selected executor loan after the environment or constructor selector and before source inputs, including a call with no source arguments. See [part 10 §4](10-machine.md#4-closed-selection-and-instruction-dispatch).
- Follow an inline marker when supported. Part 5 §7 covers generator helpers.
- Prepare all inputs by G1–G7 in part 3, including the receiver. For `fn(row[i],row[j])` evaluate the indices and checks in order, then pass the separately prepared places. A known closure, interface entry or native wrapper must use that same preparation. Keep the prepared function value live through inputs and the call. Never take its environment to invoke it. A known target may omit only the dispatch.

Read `selection.index.target(body, operation, call)` at every reached call. An instance names its one routine. A slot selects the delivery of the first input. A function value uses the supplied target or the stored callable. An external keeps its checked identity, native ABI and conversions. The [machine action](10-machine.md#2-actions) consumes the same prepared inputs. Imported receivers and order overloads are resolved before emission.

Define a direct synchronous receiver method in the object's own struct. Bind the first input to `self` with the original access, then pass the other inputs in order. Keep the source name in that scope. Exclude published functions, specializations, callbacks, hooks and receiver types whose native declaration belongs elsewhere. Do not emit a second forwarding function.

### Two changes in a call

Pass one mutable collection and two saved indices for two directly borrowed mutable elements of the same list or fixed array. Shared access checking refuses overlapping loans, including two arbitrary dynamic indices without proof. Require two different constant indices in this form. No movement is necessary. Do not turn a declared unchecked subscript into a checked access. The indirect call and a loan returned through a result have their own rules.

Select the form from the two temporary borrows in the verified body. Use the shared producers and steps, including a leading dereference of a borrowed collection. Preserve the two checks and their failure routes in input order. Keep each index where the source computed it. Neither temporary needs an address. At the call supply the owner once before the first index. The indices take the positions of the original element parameters. Preserve other inputs, including the loop if present.

In the owning module, write one form for the target, the two argument positions and the collection type. Bind its two original inputs to native subscripts of the mutable parameter. Use the same body writer, outcomes, release plan and calling module import rules. A second ordinary use or public entry keeps its ordinary declaration. A private free function reached only through that pair needs no ordinary copy. Do not duplicate an exported symbol on a specialized declaration. Verify in-place updates in both index orders, a failure before the call, a failure inside it, an ordinary use beside a pair and a second module.

Apply the direct rule to the ordinary synchronous method too. Keep the receiver and pass the collection once with the two checked positions. Exclude receiver aliases and preserve the normal entry for any ordinary call.

### Indirect calls

At an indirect call apply the direct call's two checked, distinct constant
subscripts to a single direct, exclusive list root. Require exactly
these two mutable inputs and an ordinary synchronous scalar or void
result by value. The arguments must be temporary loans used only
at this call. Accept a local owner or a mutable list parameter
with no other loan of that root in the body. Exclude a retained
address or a pin of an element. A pin of the collection during
index evaluation does not move any element. Use the verified
producers, access modes and uses. Never infer that a third element
is free to move from the difference of the first two indices.

Keep the function value, original bounds and argument order. At
the call, save both indices and the last index. Exchange the second
element with the last and pop it into a local. If the first index
was last, the first element now occupies the second index. Pass the
list element there or at its unchanged position, and the local,
to the original function value. No reference to either moved
element may survive the exchange. Keep the selected executor argument
and ordinary failure channel.

In one finally block append the changed local and undo the
exchange. Pop keeps capacity, so append cannot allocate. Restore
the list before exposing the result or the failure to the caller.
Do not copy the elements or shorten the list during input checks.
Check each order, neither index last, a mutation followed by a
throw, a failed second bound and a returned value. A live loan
of element two at a call with zero and one in a three-element
list excludes this form even when the two arguments are disjoint.

* **8 and 23.** Use only proved distinct element positions. A constant
  stored in a temporary is usable through its unique initialization
  as well as directly. Preserve the original evaluation and the
  shared joint activation requirement. Neither two distinct variable
  names nor two active loans permit moving a third element. Keep the
  indirect rule above.

## 6. Function values

The checked program publishes the called body and the supplier at an end. A direct call with no environment needs only its routine. The variable plan already excludes those callee reads and ends. After all other reads are known it may omit the empty build and its initial installation together. Require an empty capture list, one direct producer to installation edge, an unused whole local and no displaced value. A bare unread construction needs no installation. Run all edge actions in either case. Never erase argument work, a replacement end, the filling of a returned value or construction of a real environment.

A function type needed only for checking a direct call has no physical descriptor. The module linker records first use of each callable type while it assigns native bindings. Root the common declarations at actual uses in program and frame modules, exported aliases, native suppliers, public types, other stored types and end steps. Writing a descriptor can require another one through its signature. Follow those uses once per type, including cycles. Numbering of indirect calls and selected routines is unchanged. Omit an empty common module. No test of printed text participates in selection.

Output checks distinguish a local direct call from a function that leaves the body. A producer passed to unknown code must still supply its full value.

### Alternatives without captures

A function value with only local suppliers and no captures stores
only its existing dispatch number. A function declaration, an
imported routine taken as a constant and a capture-free arrow all
qualify. A direct call still follows the direct rule. Do not allocate a place,
supply a placeholder address or introduce an origin for the tag.
A value copied or moved into a list or another record has the same
representation. No separate lifetime or generation exists for a
number carried in the value itself.

Compute the need for an environment with the other closure storage
facts. Count every selected creation with captures, even when the
environment stays local. Use the shared outside answers for incoming
function values. If either kind can supply the type, preserve room
for the environment for every alternative of that type. An
interface uses its receiver layout, independently of this rule.
Spread origin requirements from the actual fields, including the
fields of containing types. Use the same answer at declaration,
construction and call. Do not change release duties.

Check a returned function, a choice between local suppliers through
a record, and a function type with both a captured and an empty
alternative. Inspect the generated types and run the chosen calls.
- **Why a number.** Mojo 1.3.0 refuses a function whose address is needed to instantiate that function. A recursive function that makes a closure around a call of itself can create such a cycle. Direct calls in a cycle are allowed. [P31](../measurements.md) compares five numbered alternatives with calls through an address.
- Number selected alternatives. Use part 1 §3 for executor demand and the checked effects for failure. A known supplier permits direct invocation.
- Lend the selected environment by its typed origin. A change loan addresses the variable. Only the owner ends the environment.
- **Storage.** With `inside` use one stable caller slot per build, in the frame across waits. Otherwise use an independent block. Give local and independent storage distinct dispatch numbers, even for one delivery. Transfer prepared captures in order. Never reread `Capture.source`. Empty environments need no allocation.
- Use Outside.gives on the closed type to admit an incoming supplier. Give it a typed receiver, a call entry and one consuming end. Preserve the source signature, results, failure and executor answers for each entry.
- Lend the existing typed record or transfer its owner. Keep the capture address stable through its last access. Use the tag to select the matching field before a read, call or consuming end.
- Dispatch end once at the checked action, even without invocation. For `move(()=>f(a,b))` end b then a, including on error. Free only a separate block.
- Store each capture by position as `capture_N`, including loans. The routine beside its environment takes that pointer first. Omit both for an empty environment.
- A callable has the same closed representation when stored in an aggregate or passed as an argument.

The same descriptor covers all suppliers of one closed signature. Use `Outside.crosses` for boundary representation. Only `gives` introduces a native supplier.

**Function inputs of native files (P33).** A call to such a file constructs `Edge_3(f)` at the argument. Emit one struct per combination of the function type, native trait and ownership. Its first field holds the ordinary function representation. The module of function types imports the trait, which depends on the runtime and native declarations alone. The function type itself has no native traits and never changes when a use is added. A loan wraps the same two fields for reading for the duration of the call. The native function cannot consume the borrowed argument, including when the callback changes its captures.

- For a borrowed synchronous input, invoke takes only the declared arguments. When the closed function needs the caller's executor, keep its read loan in the argument wrapper through the call. End both loans on return or failure. No deferred operation may retain either loan. A borrowed wrapper has no consuming end.
- For the fresh region, the native method receives its token as an ordinary immutable parameter. Forward that place to the closed function with the function's own loan convention. Keep the native parameter convention in the wrapper identity.
- Invoke uses the declared receiver and parameters. A consuming end takes the function once, even if the native code never called it. Each method has its own selected executor and failure answers.
- Call the ordinary numbered dispatch method on the stored function. Pass the selected executor only to a method that needs it. A recursive registration makes a direct call, so no method address depends on its own instantiation. A consuming end takes the stored owner. Neither operation needs a slot on an executor.
- P33 measures the trait call against a direct call, and checks the import, the move-only type and the bound in the document of the native module.

## 7. Interface values

Choose one representation for each selected closed interface. Read
the reached InterfaceBuild operations and their deliveries from the
same selection used for dispatch. A nonempty set of local read
deliveries with read receivers, no owner and no incoming native case
needs only a typed view. Resolve it once before output. Keep the
source owner live through every read. Never take the address of a copy
of an object or of a temporary slice descriptor.

One delivery needs just its receiver. Store a typed read pointer to
the existing object with the receiver origin, or the read span itself
for a slice. Use the ordinary checked pointer constructor. For several
deliveries keep the existing dispatch number with one optional typed
field per delivery. The constructor sets exactly that field and leaves
the rest absent. Select a field only in its matching arm. Read the
concrete object through the typed pointer. A slice already carries
its element type, length and origin. Keep one evaluation of the source
and the existing requirement order. No untyped address, cast, backing
allocation or separate count belongs to this view.

A loan of an owner still needs to represent the live owner. Do not
apply this representation to an ownership transfer, a mutable
receiver, or a separately supplied native implementation. Test a
single receiver, two unrelated receivers, two generic applications
and a slice, with calls across a module boundary and on failure.

* **9 and 16.** A closed local read view needs only the selected typed
  arms. A concrete value cannot enter a mutable interface slot by
  conversion (the generic contract). An existing interface keeps its own
  access. Never turn an incoming or owning receiver into a read.
  Preserve the storage of each consuming capture and its zero-call
  end under part 5 §13. A temporary callable used only in a known
  call can pass its environment directly when no owner or published
  callback retains it.

- Use `InterfaceLayout.requirements` by position. Match native members by their supplied ids. Local cases use `Delivery.methods`. With `Outside.gives` include the incoming case of §6 with a typed entry per requirement, respecting receiver access, and an owned end. A slot with neither kind is unreachable.
- **A call that never returns** has the result `Never`, also through a function value or an interface value. Mojo then knows that nothing follows it.
- For owning InterfaceBuild use §6 storage by `inside`. Move the object once. End it before reclaiming storage.
- A read of an owner refers to the live object. Preserve that reference, also when returned through a union arm.

      function either(a: Tile): borrow<Shape | Dot, a> { return a; }

- A Change loan of an existing interface variable points to that variable and can replace the owned descriptor. For InterfaceBuild use its actual access. Own transfers the object, Read preserves a read view, Change retains the original mutable backing for the granted projection. Never point into a temporary descriptor for a returned right. If a native provider cannot preserve a required replacement through its representation, report MOJO_LINK at that use.
- A slice delivery retains the typed span, length and origin. No pointer to a temporary span descriptor can leave the call.
- A branch gives the object the access of the receiver.
- An interface as a bound of a type parameter needs none of this: the instance is closed and calls the function directly.
- Traits of Mojo are not used, because a trait has no value that hides its type.

## 8. Control flow

The writer interface supplies the placement at each ordered read, with late operand reads in Mojo. Use it for an expression, including consecutive producers inside an argument. A direct return is the handoff of the already prepared result. Do not count its own Leave as a second consumer. Keep a saved result if any write cannot go straight to that return, if any other read or cleanup needs it, if it crosses a finalizer, or if the native result needs storage. Do not move evaluation past an end. Keep an explicit type where inference would change numeric or optional conversion.

Ask `guard(code, nesting, loop)` for an ordinary loop, using the same placement answers as the body. A Body answer permits spelling the existing first test as `while condition:` when the native block starts with only that exit. A Step answer leaves the test at the end. Mojo has no post-test loop syntax. Its continue executes the step too. Null grants no movement. Traversals use §9. A body reached through a resume cannot repeat the original guard.

Select a single reached way without spelling a discarded boolean literal or an empty alternative. A discarded computation with effects still runs exactly once. A selected branch needs separate lexical scope only when flattening could change a declaration's lifetime. The tree represents a native `match` for a chain of distinct literal integer equalities on the same stable binding. Evaluate the subject once. Require at least two cases, no test work between them and no change of conversions, labels or exits. Retain a wildcard for the remaining path.

A single terminal return through a non-suspending finalizer with one returning continuation needs neither a one-trip loop nor a numeric selector. Keep the result before the finalizer. Emit the finalizer once, then perform its published resume actions and return. If the finalizer fails or replaces the result, the original loss and failure edges still apply. Distinct transfers, loops crossed by a jump, competing errors and pauses keep the saved control state. Tests require the old result after the finalizer changes its input, both branch outcomes, fall-through to the next iteration and one evaluation of an effectful operand.

Ask the writer interface, `chain(program, code, nesting, choice)`, before writing the alternatives. The proof owns equality, order, distinctness, stability and the right to omit intermediate observations. Use the initial checked comparison's nonliteral operand once, on either side of an integer literal. Keep ordinary control on a missing proof, a noninteger label, an already selected branch, a device specialization or a resume point. The target must not infer a chain by scanning completed statements.

For each supplied branch use its original choice, yes edge and body. Retain the last no edge and the whole remaining block as the default. Preserve the original starts, exits and ends. A branch carrying a pending value assigns the same typed result binding before it exits. Empty cases have their usual statement block. The tree records a subject expression, an ordered run of literal and block pairs and a default. The printer spells this decision without inspecting conditions. Check ordinary and reversed operands, duplicates, a changing subject and an effect in the default.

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

`request(loop)` is the sole switch. Null uses §8 with the actual operations, including any count and at calls. Otherwise use the named Advance and its Item. Keep one prepared source per activation. The examples show rounds without extra exit actions. Element uses addressable record payloads here. Scalar loans can use value bindings. The exhaustion break abbreviates the ended route into the end block and its Leave. A break in the body follows its own left edge. At each item emit completed before the supplied bindings. Run all actions of those routes. Fallthrough or a surviving local continue enters the empty step before another request.

The traversal rules give one private source, the first request in a round, a position meaningful only for projection of that source and exclusion of mutation until exit. The target takes these facts from `request(loop)` and `Advance`. It does not rediscover a source loop from text.

* An immutable private loan of a named collection uses that name. Bind a computed place by `ref` at its installation. Neither form copies the collection or takes a pointer with an unknown origin. A stored source across a wait belongs to row 24.
* With an Element request for a read, no pause, no work before the request and only a local break on exhaustion, emit `for item in source:`. In this form the native item represents every element projection by that private position. Do not write out a count, advance or conversion to an index. For a direct, immutable scalar binding, the native item takes the source name. Retain a binding where the program owns a distinct value, changes it, destructures or converts it. Decide the representation before emitting any progress or body statement from the shared request, its exit routes and suspension facts, binding the native item directly to the private position.
* Keep the normal completed route, user body and every exit from the round. A request with extra work on exhaustion or a pause needs explicit progress. Only an ordinary iterator supplies the item directly. Scalar advances by character width and Produce uses the sequence protocol.
* An arm, request result or pending error whose presence was established on the selected edge uses `value()` to keep it and `take()` to consume it. Preserve the existing check and its position. A present outer item may contain an absent value. Native presence checks never stand in for a source branch or its failure route.

The native tree has a distinct iteration statement with binding, view and body. Its printer only spells the statement. The writer owns the decision and the binding of the verified projection. Tests exercise direct, nested, mutable-local, early-exit and optional reads.

**Element.** Retain the actual span including its original offset.

```mojo
for x in view:
    use(x)
```

**User iteration.** Preserve the supplied source and cursor scopes, ordinary advance call, absence branch, fresh binding, substituted backing and every departure. A table walk uses the package body.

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
    var found = rows^.next(executor)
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
| `UnpackList` | Use the shared symbolic partition (the storage facts) at actual count. Transfer each present position once. For each interval with no destination, end any native storage in reverse, clipped to the original count, before `spentlist` or `forget`. Test a long String in a fixed-array gap and a list tail under the memory checker. Retain separate ends of skipped owners. |
| `Split` | `splitcheck` if failure is possible, then `firstpart` and `secondpart`. Preserve the backing and checked read or change grants on the two disjoint intervals. Never split a second time |
| `SharedStep` | use the tag and MemberField position from part 3 §2 |
| `Test` with several arms | [part 2](02-values.md#4-absence-and-unions) |

For `const [x]=move(xs)` with two strings, `takeelement` gives the first. Destroy the second before freeing empty storage. An empty list gives absence. A tail beginning at width excludes all prior gaps. Use one pass over transferred and remaining elements. Keep a failed split or bound at its own site. No additional language failure arises from the native partition.
### Whole unpack

Mojo rejects field moves out of a local even when every field moves.
For a checked complete unpack with ordinary destruction and no
interior loans, give the declaring struct one consuming method if a
field needs to move. The method takes `deinit self` and returns the field
or a tuple of the fields in layout order. Mojo permits only one
`out` parameter. Bind all tuple members in one declaration before
giving any one of them to the checked destinations. Reserve the method
name in the same scope as the user's methods and fields. Plain scalar
reads and the separate plan for explicit ends stay unchanged. Only a
complete unpack may call the consuming method.

## 11. Errors

- Use `selection.failures.body` for a synchronous signature and `selection.failures.operation` for each direct step and the action's own failure answer at cleanup. Use the same selection’s value and requirement failure answers for callable and interface methods. Native callback traits keep their declared ABI. A linked native entry can narrow the failure bound as in part 6 §8. Omit its impossible failed edge both at the call and when finding the sources of a handler. Emit an except for a checked Handler destination, including one reached only from a failed end or resumed transfer. A synchronous routine uses `raises Failure`, a waiting body delivers through its result.
- At a failed language check select the exact string by check kind from the language faults. For example zero division uses `Division by zero`. Store immutable text and the operation origin in Failure. No provider prefix. Forward the same error across callback, await, cleanup and rethrow.
- ErrorAction constructs the typed Failure at the source site. Message reads it without consuming it or changing its offer state. Keep native conversion at the boundary. Preserve the original payload and identity with an optional uint32 kind and an int32, string or absent code. The package checks the kind range and rejects a code without a kind. Project only the active code arm into the two native optional fields. Explicit host detail precedes native cause and errno. Keep zero, empty text and absence distinct. Use the selected host and claim ids where required. Transfer the complete error through each handler. A new failure supersedes and ends the displaced one. All copies share one atomic claim cell. Claim before the first offer, including a rejected one. Claim a listener’s replacement before propagation.
- [P10](../measurements.md) compares the cost of raising `Failure` with Mojo’s `Error`.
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

Use the scalar operations at the closed width of part 2 §2. Generate these cases directly.

| Selector | Mojo |
| --- | --- |
| Exact, Wrapping, IEEE | exact-width operation, low bits or native floating operation |
| Add, Subtract, Multiply, Positive, Negate | evaluate each operand once. Preserve native floating rules or wrap integer bits at the domain width. Unary has no failure field. |
| Divide, Remainder | signed magnitude helper below, unsigned `//` or `%` after zero check, floating division or truncated remainder helper |
| Power | exponentiation by squaring with each integer product reduced at its width, or native floating power |
| BitAnd, BitOr, BitXor, Complement | native bit operators |
| ShiftLeft, ShiftRight, ShiftRightUnsigned | check the count at the specified operation. Discard high shifted bits. Use the unsigned representation for logical right shift. |
| Preserve, IntegerModulo, RoundInteger, TruncateOrFault, RoundFloat | exact conversion, low bits, one rounding from the exact integer, finite truncation and bounds check, or one rounding to the selected width |
| Equal, NotEqual, Less, LessEqual, Greater, GreaterEqual | compare in the checked domain. Preserve IEEE unordered results and UTF-8 scalar order. |

**Division.** `//` of Mojo rounds down, and Tsonic rounds toward zero. The function of the runtime divides the magnitudes as unsigned numbers and sets the sign. It uses only documented operations:

| ns (P4, Mojo 1.3.0, Linux x64, `-O3`) | our function | the instruction itself | correcting `//` |
| --- | ---: | ---: | ---: |
| 32 bits, unknown divisor | 1.46 | 1.37 | 10.60 |
| 64 bits, unknown divisor | 1.39 | 1.38 to 1.39 | |
| 32 bits, divided by 10 | 0.75 to 0.76 | 0.49 to 0.55 | 1.65 |

[P4](../measurements.md) runs 200 million operations per measurement in `P4_div2` and `P4_div3`. Only the comparison uses `__mlir_op`.

**Integers from floats.** `Int32(3e10)` gives 0 and `Int32(nan)` an arbitrary number (P4), so the check comes first: truncate toward zero, then require the integer part to be at least the minimum and strictly below the exclusive upper bound. NaN fails this test.

**Rounding.** Preserve operation order, signed zero and subnormals. Only the specified fusion and floating power latitude apply. For `-5.5 % 2.0` require `-1.5`.

For remainder use a common exact reduction on host and device. Interpret the absolute significands as unsigned integers, align by the exponent difference and reduce modulo the nonzero divisor in shifts that fit the working width. Normalize the residue and restore the sign of the dividend, including zero. A zero divisor, a nonfinite dividend or a NaN divisor produces NaN. A finite dividend modulo infinity returns the dividend. Apply the same rule to both half widths. Check large finite inputs, subnormals, ties at exponent boundaries and negative zero against independent bit patterns.

A host Float64 fast path is permissible only for finite operands with nonzero divisor under round-to-nearest and gradual underflow. Require a measured improvement. Work on magnitudes. When the rounded quotient is below 2^53, truncating it gives the floor of the exact quotient or the next integer. Every integer in that range is representable. A rounded division cannot cross one without first rounding to it. Use a single fused multiply-add to subtract that integer times the divisor from the dividend. A negative residue identifies the one-step overshoot. Add the divisor once in that case. Both the difference and the corrected residue are integer multiples of the divisor's least significant place and smaller in magnitude than the divisor, hence exact. For a smaller dividend return it directly. Restore the dividend sign, including zero. Use the exact integer reduction outside the proved range. Compare both paths on bit patterns before admitting an optimization. A separate multiply and subtract is never equivalent.

### Wide integers

Use shared LLD 1, details 01 §§1–3. Map the two integer domains to
Mojo Int128 and UInt128, including DType selection and the native
reader. Publish the four words most significant first. Form a wide
scalar from two exact unsigned halves and cast at the destination
width. For narrower negative values sign-extend from the declared
width. Floating values, characters, booleans and indices use only
their checked low words. Do not truncate through a machine Int.

Keep all sixteen bytes through division, shifts, wrapping power, formatting and conversion. Check zero divisors before division and use unsigned magnitudes including minimum divided by minus one. Preserve the low result bits on overflow. Foreign scalars require matching size, alignment and domain. Use low byte first on the typed bridge. Check extrema, high-only words, signed shifts and exact midpoint rounding.

## 13. Source operations

Ordinary source calls implement library functions. Preserve any selected native declaration at its actual boundary. [Part 10 §5](10-machine.md#5-source-and-package-declarations) specifies the division of responsibility.
## 14. Tests

| Proof | Group |
| --- | --- |
| the text of small bodies | output |
| every shared case with calls gives the results that it states: calls, loops, unions, errors, finalizers, function and interface values, `UnpackList` | cases |
| a function of a library as a value, an environment with captures that end in steps beside others, an owner behind an interface that slices have too | programs: `foreign` |
| boundary samples of the integer domains, shifts, narrowing and conversion from floats | runtime |
| calls, loops, divisions against Mojo written by hand | cost |
| made clones of records and unions, a user hook failing during growth, same-spelled source methods, ordinary cursor and projected update | output and cases |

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
        for row in rows:
            if row == limit:
                raise makefailure("limit", "main.ts:4:31")
            sum += quotient(row, 2)
        return sum

### Call selection

For §5, `selection/elements` owns the selected shapes and uses. A private shape lives in the callee module and has a distinct local name when the ordinary shape also has users. `emit/operations/call` passes the common owner and indices. `emit/slots/incoming` and `emit/routine` give the two places to the ordinary body. The writer never rechecks or relaxes a loan.

### Traversal exits

An element traversal can leave its loop by a handler that consumes
the list, or keep borrowing it through another iteration. If the
source owns a list with manual cleanup, use the existing `Space`
for that source. Fill it at initialization, borrow from it for
iteration and take it only on the selected release path. A later
throw then leaves the empty storage. The checked release actions
still decide the order and which failure escapes. A borrowed list
or a list with automatic destruction needs no such storage.

The loop keeps a loan even for a list that a call just returned.
Follow that loan through its unique assignment
with `Fillers.lent`. For a loan of a whole temporary put the
owned temporary in `Space` when its release is planned. Never
transfer the obligation to the loan or end a caller's list.

Mojo's `List` iterator requires a copyable element. Use the
native loop only when the program permits copying the element
and the existing exit and suspension conditions hold. Otherwise
use the checked index and the original element access, including
for an immutable loan. Never add a copy operation to a ticket.

**Two direct loans.** For an owned root, use shared `jointActivation`
to establish the common call interval. Distinct proved positions of
one collection are still required. Keep the existing separate case
for a borrowed input. A saved named loan gets no new permission,
and the fact grants no right to move a third element.
