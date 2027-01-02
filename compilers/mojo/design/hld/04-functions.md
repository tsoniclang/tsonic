# 4. Functions

[The checked program](../../../shared/design/HLD.md#5-core-program) defines meaning. [The target interface](../../../shared/design/hld/writers.md) supplies target queries.

The same selected writer emits ordinary, waiting and producer bodies. [Part 5](05-tasks-and-threads.md) specifies the runtime conventions.

## 1. Files

The [declaration tree](writer.md#file-disposition) names all files. The two recursive families are [statement](../lld/src/emit/statements/statement.ts) and [expression](../lld/src/emit/expressions/expression.ts). They share the current native frame and the calls to [cleanup](../lld/src/emit/cleanup/entries.ts). Suspension uses that same frame. Native arithmetic, value, type, link and machine helpers consume prepared operands. A closure references another selected body.

## 2. Operations

Array literals use the closed result type. A typed variable supplies it even for a discarded result.

Read each selected kind at its actual statement or operand position. [The forty decisions](body-answers.md) assign the fields. Source order, implicit inputs, effects and cleanup belong to shared. The writer owns native forms, temporary names, checks, helpers and the completed tree.

| Selected family | Native responsibility |
| --- | --- |
| Sequence, Evaluate, Declare | scope, discarded result and successful initialization |
| Destructure, PatternCheck, Split | ordered extractions, checks and grants |
| Store, Update | one destination, selected condition and installation |
| Branch, Choose, Loop, Traversal | arms, rounds and transfer destinations |
| Protected, ReturnValue, ThrowValue, BreakLoop, ContinueLoop, CloseBody, Offer | pending payload, lexical destinations and resume entries |
| Literal, Read, Projection, TypeTest, Cast | exact value, location, test and conversion |
| Scalar, Negate, Compare | width, policy, operands and fault site |
| Prefix, Conditional, ShortCircuit, Coalesce | local order and conditional evaluation |
| Construct, Fill, Interpolate, FunctionValue | construction progress, closed layout, text and capture |
| Call, Start, Wait | invocation, ownership transfer, delivery and failure |

## 3. Instances

- Emit one routine per selected body and domain. A constructor binds ConstructorBody.receiver. Use only the selected closed signature and actuals. The sequence still has an exit when its children are empty. In `try { const x=make<T>() } catch { recover() }` the instantiated end alone may reach the handler.
- Ask `key.made()` before reading a declaration. A made copy body has only the closed owner key, without a declaration, quotes or type arguments. Name it from that type. Use the published module of the class or the first requesting module of a record or union and the first request site in program order. Emit the checked instance once even for multiple call sites and Resize. Keep its ordinary callees, failure and cleanup.
- For a generated binding without a source name reserve a local symbol in the surrounding scope.
- An arrow with fewer inputs than its type has all inputs in core. The ones that are left out are declared without a name of the program.

**Generic code.** Check and select closed instances. Apply rule 62 to the definitions that Mojo writes. What each part of the language for generic code is here:

| Part | In Mojo |
| --- | --- |
| instance of a function, a class, a record | one function or struct per native family ([part 2](02-values.md#2-the-form-of-each-type)), using the allocated name ([part 1](01-output.md#6-names)) |
| copy before a call | bind the observed value before later effects, using a scalar only under part 3 §3 |
| default of a type parameter, types that follow from a claim | nothing. The instance has the types that were found. |
| `...xs` as a list of types | nothing. The instance has one input for each. |
| union as a bound, `typefn` with an entry for each arm or each type of numbers | nothing. The instance has the arm or the type that was chosen, and the operation of this type. |
| higher kinds, `F<_>` | nothing. `F<int32>` is closed in each instance, and uses that type’s representation. |
| several constructors, methods or static functions with one name | [part 2](02-values.md#3-classes-and-records) |

### Static requirements

A method chosen through a variable's declared interface constraint uses the ordinary method of each selected struct. Use a Mojo trait for the operations actually reached through that constraint. Bind by declaration, receiver and member. Keep the closed method, including its name, passing convention and precise failure behavior, for a direct call. A trait with a throwing method accepts a total implementation. The trait signature uses the final shared failure of the member. At a call use the failure of that occurrence in its family. Only shared can prove direct propagation from a total witness through the caller. Preserve every already selected handler and release.

Give each qualifying struct the conformance and bind the variable to the trait alongside its independent storage capabilities. Share identical demands for the same contract. A static call uses the existing receiver, without a descriptor, lookup or second body. Keep separate definitions whenever a witness lacks a native method, has a different native name or calling convention, or the bound cannot express every selected type and effect.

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

**Collection construction.** A list built without operands or staged cleanup may go straight to an owned destination. It has no earlier element or failing append to protect. The same rule does not apply to a receiver saved for a later transfer, a loan or a suspended frame. Finish the construction event once and retain observation and handoff.

**Initial reads.** Use the shared binding's `lendInitial` proof for a constant initialized from a native place. A local reference retains the same address and observes the declaration's handoff and completion exactly once. It needs an identical representation, with no conversion, saved operand or frame slot. Keep value semantics for a converted read view, a computed temporary or a source without that proof. All subsequent access and transfer decisions still belong to the selected body.

**Order.** Use.observe, save, selectors, support and activation fix the cuts. Place an operand inline only when Mojo reads it at the named observation and the failure and ownership boundaries stay unchanged. For the examples above, save the old scalar, projected value or text before the changing sibling. An arm-local Prefix remains inside the arm.

For `Pair(owner, fail())`, if MoveValue precedes fail the prepared owner follows its failed departure. If the transfer instead belongs to handoff, leave the earlier owner live up to that cut.

**A copy before a transfer.** In `new Named(name, new Subject(move(name)))` the copy of the first operand gets a variable before the statements of the second one. This holds for every owned copy that is no plain number: the source reads it first, and a later operand can change or move its owner.

**A loan leaving a block.** In `(when ? name.split("/")[0] : name).split(".")` give the first list a typed optional home in the scope of the full expression. Evaluate the branch once. In the first arm fill that home and check the element once. Keep the selected place with its actual read origin through the second split. The other arm borrows `name` directly. End only an occupied list on success or failure. [Part 3 §12](03-loans-and-releases.md#12-typed-homes-and-remaining-operations) governs the home and its release.

### Standalone blocks with planned releases

A source block directly inside another sequence keeps its own scope when it declares an owner with a planned release. Mojo has no plain block. Use `comptime if True:` for this case. The true condition has no runtime cost. A branch or loop already provides a suite. A block containing only ordinary locals needs no wrapper.

For example, the executor takes a lock, reads the questions, releases the guard, polls the questions and takes the lock again. The first read and the last timeout can each fail. Flattening both blocks makes Mojo report an abandoned guard even with the releases in place.

    comptime if True:
        var first = lock(state)
        # Read the questions and release first on each exit.
    poll()
    comptime if True:
        var second = lock(state)
        # Read the timeout and release second on each exit.

The suite sets the limit of the local name. The selected cleanup still determines the actions, exits and order.

## 5. Calls and results

| Input | Declared | At the call |
| --- | --- | --- |
| read | `x: T` | the place, or a value |
| synchronous read of text without an address demand | `x: StringSpan` | literal, text place or existing span |
| read of a union | the form selected by [part 3](03-loans-and-releases.md#4-loans-that-can-be-missing) | lend the stored arm or pass on its loan |
| read, a native class or an owner that must keep its address | `ref[r] x: T` with the actual read origin r ([part 3](03-loans-and-releases.md#3-which-form-a-loan-gets)) | the original place |
| `mut<T>` | `mut x: T` | the place, `rows[i]` for an element with the base taken once, `p[]` for a stored loan for change |
| `owned<T>` | `var x: T` | `x^`, `x` for a plain value, or a new value |
| `Slice<T>`, `mut<Slice<T>>` | `x: Span[T, o]` with the actual read or change origin o | a part, or the whole |

- Reuse a prefix for growth only at its Event.giveTo store.
Use the text loan representation in §2 for concrete read inputs and
results. An argument requiring the original String address keeps that
object through all forwarders. A constructor that stores the text takes
the span with the class origin. A helper that stores it only in its own
locals takes a span as well. The writer of an input and each of its
callers ask the same rule, so a caller never copies a text that it holds
as a span. Preserve the common signature of an
indirect call and its implementations. Apply the same rule to library
routines and the executable. Keep an actual copy at its observation.
Only shared `readOnlyInput` for the formal together with
`sourceUnchanged` for the use permits lending the source instead of its
selected copy.

Keep each native preparation at its operand. If a later operand needs a statement, first evaluate the pending earlier expressions in source order. A selected save already owns that evaluation. A prepared place, literal or final transfer out of its home needs no second evaluation. Apply the rule to the callee, receiver, arguments, text parts, indices and both sides of an eager operation. A conditional arm keeps its own preparations. Never move an end, activate a loan early or take a prepared owner before its handoff.

For example, when the second interpolation needs a native check, the first call has to precede that check.

```mojo
var first = shown(path)
var second = shown(paths[checked])
return String("Both ", first, " and ", second)
```

- Visit Call.callee, then Call.receiver, then Call.inputs in order. A receiver does not shift the formal positions in Invocation.suppliers or Submissions.launches.
- A result that is a loan has the form of [part 3](03-loans-and-releases.md#3-which-form-a-loan-gets): a `Pointer` with the access that the signature states, the loan of a union, a view, or the value of a number.
- Prepare disjoint projected addresses from the granted supports before using `mut`. Never lend a whole base instead of its two disjoint parts.
- Use the selected executor loan after the environment or constructor selector and before source inputs, including a call with no source arguments. See [part 10 §4](10-machine.md#4-closed-selection-and-instruction-dispatch).
- Follow an inline marker when supported. Part 5 §7 covers generator helpers.
- The type and the access of an input come from the signature of a function, or from the function type of a called value. A callback gets the same conversion and the same loan as a function: `notice.call(lendmaybe(reason))` for an input `borrow<string | null>`.
- Prepare all inputs by G1–G7 in part 3, including the receiver. For `fn(row[i],row[j])` evaluate the indices and checks in order, then pass the separately prepared places. A known closure, interface entry or native wrapper must use that same preparation. Keep the prepared function value live through inputs and the call. Never take its environment to invoke it. A known target may omit only the dispatch.

Use Call.target's selected Invocation. Its target, signature and domain fix the direct, dispatch, machine, known callable, dynamic or external invocation. Handle an Expression.kernel Forward on either Call or FunctionValue by its host number. Use Submissions.launches at formal positions. Bind device calls by Invocation.device. Never scan callee bodies to find suppliers.

Define a direct synchronous receiver method in the object's own struct. A direct loan field keeps this rule when the body can use its native origin. An optional or tagged loan wraps the pointer inside a carrier. Its field type then depends on the receiver origin even if its payload has no origin parameter. Two independent mutable pointer fields also cannot share the receiver's abstract mutable origin at a joint call. Mojo treats their projections as overlapping, even when the native pointers denote disjoint places. These receivers need the closed receiver parameter described below. Do not discard either address, copy a mutable input or cast away its origin. A field whose own type takes origin parameters can expose a nested type with the enclosing struct's origin. Mojo does not equate that nested type with the closed type required by the selected body. In that case keep one module function with the selected receiver parameter and its original passing mode. Do not cast the origin or add a forwarding method. Mojo infers the receiver type from its enclosing struct and the struct's origin parameters. Read and mutable methods retain the same field origins as the corresponding ordinary argument. Distinct instantiated owner structs can each use the same authored method name. Bind the first input to `self` with the original access, then pass the other inputs in order. Keep the source name in that scope. Exclude published functions, specializations, callbacks, hooks and receiver types whose native declaration belongs elsewhere. Do not emit a second forwarding function.

When a method's own requirement fixes a class argument through an associated type, place a free generic function immediately after the struct in the same module because Mojo 1.3.0 rejects a specialized self and does not use a where equality to convert the class argument to that associated type. When a requirement needs such a module function, apply the single operation decision in [part 1](01-output.md#native-generic-declarations) to every answer of that member. Keep the source name unless the receiver cannot distinguish overloads and the name collides. For example, `run[R: Rule & Merge](mut data: Forward[R.Key, R.Value], rule: R, ...)` binds both arguments through R. Retest the method form on the next Mojo version.

An interface type parameter supplied by a varying argument of the enclosing declaration becomes an associated type of the native trait. Resolve the parameter by its declaration and position. A witness struct defines the associated type once. In a requirement use `Self.Key`, in its caller use `R.Key`. Declare and supply R once. A second trait can make the same demand of R. The associated names and types must then agree. Two independent receivers cannot stand for a single argument unless Mojo proves their equality. Fixed arguments retain their closed types. Refine where the representation, projection or equality is unavailable.

### Two changes in a call

Prepare each granted projection at its selected place, with both bounds checked in evaluation order before joint activation. Keep the original collection and the two evaluated coordinates. Use ordinary native mut arguments where Mojo recognizes disjoint access. Otherwise pass constrained typed projections of the one live backing through the selected calling convention. The native representation must preserve both access intervals and the original owner. Never select a second body by inspecting a producer. A checked grant to two elements gives no permission to move a third element.

### Indirect calls

Use the same preparation, rights, selected executor and handoff through a method, closure, interface or native adapter. An indirect call cannot pop an element, swap with the last one or shorten the list. Retain all other grants. An address or loan returned by the call uses the published support. Exercise both index orders, failure of the second bound, mutation followed by a throw, and a live loan to an unchosen third element.

## 6. Function values

A direct call requiring no environment needs only its native symbol. A FunctionValue evaluates the selected captures once in order. An independent body has its own visit. Use the selected callable and environmentFree fact for direct invocation and native storage.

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
- A supplier keeps one number across all the types that receive it.
  The shared dispatch links give the alternatives of each type after
  widening. An input that changes its function or interface type changes
  its descriptor once, keeping the same environment, receiver and end.
  A local read keeps the origin of the actual pointer or span.
- A function type whose values are only called as direct arrows has no struct in the output, and no module imports one.
- Number selected alternatives. Use part 1 §3 for executor demand and the checked effects for failure. A known supplier permits direct invocation.
- **An arrow that is only called.** Shared says so with `Storage.directCallOnly`. The arrow is then its native function, and a call names that function. Its captures stand in a struct in a local variable, lent to each call. It needs no block on the heap and no function value. In a frame the field has the type of this struct, in a `Keep` where the plan can end it, and the wrapper starts it with the same type. The answers for the executor and for a failure are those of this arrow, not those of its function type. A call lends the captures where they stand. A call of a `once` arrow takes them over: its operand has the same type and ends them.
- **A function that is called once.** `call` consumes the value: it takes the environment out of its block and ends what the body left in it, on every way out. Whoever calls it releases nothing afterwards, also a worker and the `Entry` of an executor. A native record behind the value ends in the same call. Each owned capture that needs an end stands in a `Keep` of the environment, because the body can take it out. Without a call the end of the value takes all of them.
- **A callback that native code owns.** Its trait has `invoke(self)` and `end(deinit self)`, and native code always ends what it owns, called or not. For a function that is called once `invoke` therefore uses the entry `call_kept`: it runs the body and leaves the environment in its block, and `end` ends what is left. The function type has this entry only if such an edge exists.
- Lend the selected environment by its typed origin. A change loan addresses the variable. Only the owner ends the environment.
- **Storage.** Use the selected sharing, escape and suspension answers for the environment. Preserve a stable origin wherever a capture needs an address. An independent environment has a single typed owner.
- **Loans at a native entry.** The context is the native object's own untracked handle. A place input keeps its typed pointer. A read input, including an optional text span, is lent only for the call. Keep the inferred origin of each such input in the thin function field and forward the argument directly. Two inputs can have different owners. The handler cannot keep a read in longer-lived storage. Moving an optional span into the handler moves its view alone. An owned source argument transfers its value and the corresponding duty to end it.
- Use Outside.gives on the closed type to admit an incoming supplier. Give it a typed receiver, a call entry and one consuming end. Preserve the source signature, results, failure and executor answers for each entry. A read that needs the original address stays a `ref` on the dispatch method. Its stored thin entry takes a typed immutable pointer because a `ref` parameter would make the function generic in its origin. Lend the same place under G1 for the authorized lifetime. No copy or change of access occurs.
- Lend the existing typed record or transfer its owner. Keep the capture address stable through its last access. Use the tag to select the matching field before a read, call or consuming end.
- Dispatch end once at the checked action, even without invocation. For `move(()=>f(a,b))` end b then a, including on error. Free only a separate block.
- Store each capture by position as `capture_N`, including loans. The routine beside its environment takes that pointer first. Omit both for an empty environment.
- A callable has the same closed representation when stored in an aggregate or passed as an argument.

The same descriptor covers all suppliers of one closed signature. Use `Outside.crosses` for boundary representation. Only `gives` introduces a native supplier.

**Function inputs of native files (P33).** A call to such a file constructs `Edge_3(f)` at the argument. Emit one struct per combination of the function type, native trait and ownership. Its first field holds the ordinary function representation. The module of function types imports the trait, which depends on the runtime and native declarations alone. The function type itself has no native traits and never changes when a use is added. A loan wraps the same two fields for reading for the duration of the call. The native function cannot consume the borrowed argument, including when the callback changes its captures.

- For a borrowed synchronous input, invoke takes only the declared arguments. When the closed function needs the caller's executor, keep its read loan in the argument wrapper through the call. End both loans on return or failure. No deferred operation may retain either loan. A borrowed wrapper has no consuming end.
- For the fresh region, the native method receives its token as an ordinary immutable parameter. Forward that place to the closed function with the function's own loan convention. Keep the native parameter convention in the wrapper identity.
- Invoke uses the declared receiver and parameters. A consuming end takes the function once, even if the native code never called it. Each method has its own selected failure answers.
- **An owned edge never takes an executor from the native code.** Its methods are `invoke(self, …)` and `end(deinit self)` for every closed type. Where the call or the end of that closed type needs the executor, the edge has a second field `executor` with a counted handle of its own. The call that makes the edge takes it with `retained()`, and both methods lend it. A type that needs no executor has no such field and pays nothing. No method takes a handle of its own.
- Call the ordinary numbered dispatch method on the stored function. Pass the executor of the edge only to a method that needs it. A recursive registration makes a direct call, so no method address depends on its own instantiation. A consuming end takes the stored owner. Neither operation needs a slot on an executor.
- P33 measures the trait call against a direct call, and checks the import, the move-only type and the bound in the document of the native module.

## 7. Interface values

Choose one representation for each selected closed interface. Read Facts.index.delivery and ownsDelivery with Facts.dispatch and outside. A nonempty set of local read
deliveries with read receivers, no owner and no incoming native case
needs only a typed view. Resolve it once before output. Keep the
source owner live through every read. Never take the address of a copy
of an object or of a temporary slice descriptor.

    struct Reader[origin_r: ImmOrigin, origin_m: MutOrigin](Movable, TrivialRegisterPassable):
        var subject: Pointer[Source[Self.origin_m], Self.origin_r]

The origin parameters of a read-only interface wrapper come from the same layout as its uses. A read pointer to a receiver whose fields retain a mutable loan needs both the pointer origin and the mutable origin of the receiver.

    var index = SourceIndex[origin_of(lines)](lend(lines))

When the receiver holds loans, join its address and the read origin that
it carries. For a receiver called `checking` this is
`ImmOrigin(origin_of(checking, type_of(checking).origin_r))`.
Give the view, its optional field and the pointer in that field the same
read origin. Preserve the separate change positions of the receiver,
for example `type_of(checking).table_origin`. The caller can finish
using the view before the owners behind the receiver go out of scope.
A plain receiver supplies its address alone. An absent alternative
supplies no address.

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

- Use `InterfaceLayout.requirements` by position. Match native members by their supplied ids. Local cases use `Delivery.methods`. With `Outside.gives` include the incoming case of §6 with a typed entry per requirement, respecting receiver access, and an owned end. A binding with neither kind is unreachable.
- **A call that never returns** has the result `Never`, also through a function value or an interface value. Mojo then knows that nothing follows it.
- For an owned interface delivery move the object once under §6 and end it before reclaiming storage.
- A read of an owner refers to the live object. Preserve that reference, also when returned through a union arm.

      function either(a: Tile): borrow<Shape | Dot, a> { return a; }

- A Change loan of an existing interface variable points to that variable and can replace the owned descriptor. For an interface delivery use its actual access. Own transfers the object, Read preserves a read view, Change retains the original mutable backing for the granted projection. Never point into a temporary descriptor for a returned right. If a native provider cannot preserve a required replacement through its representation, report MOJO_LINK at that use.
- A slice delivery retains the typed span, length and origin. No pointer to a temporary span descriptor can leave the call.
- A branch gives the object the access of the receiver.
- An interface as a bound of a type parameter needs none of this: the instance is closed and calls the function directly.
- Traits of Mojo are not used, because a trait has no value that hides its type.

### An object for a view

The conversion of a class to an interface has two results. An owned result moves the class into an object of the heap. A read result is a view: it holds the address of the place that the caller keeps, and allocates nothing. The mode of the converted value decides, not the type of the target.

### Consumed function values

The call of a consumed function value ends its environment on every way out of the body, also if the body raises or if it only read its captures. A body that consumes takes its captures at the entry. Whatever is left when it raises is ended before the error goes on. An argument that fails before the call leaves the function value with the caller, who ends it.

## 8. Control flow

    var total: Int32 = 0
    total += amount * scale
    var answer = Response(Variant[Yes, No](choice^))

Read the old value of a simple scalar destination directly in a calculation made only of reads, literals and scalar arithmetic. Snapshot before a possible change, a suspension or an aliased write. A computed owner in a local temporary already has a home. Reuse it at an identical save without an independent lifetime. When its new home is a wider type, transfer the original to the payload constructor before borrowing the wider value.

For a formal already passed by read, a call may borrow a stable original, including an immutable module constant or a plain field, when shared gives `sourceUnchanged` and the argument needs no save or end of its own. Turning a value formal into a read would additionally require `readOnlyInput`. A copy made inside the callee to retain the input is independent of passing the argument.

Visit Branch.test once, with effects and any required boolean observation. Visit Choose.subject once. Use native match for compatible literal labels with no intervening effect or unrepresented fallthrough. Use sequential tests for effectful cases. A selected default keeps its actual position. Group labels without duplicating a shared arm. Use an arm index if control falls through to the next arm.

Loop supplies initial, test, testAfterBody, body, step, onContinue and onBreak. Write a native while for a pretest with an expression condition: `while i < n:`. That holds when the test writes no statement of its own and its exit does nothing but leave. Otherwise the test stands at the head of `while True:` as `if not test: break`.

A posttest executes after the body and on its selected continue path. Run step once at the designated point. Without a `continue` to this loop both simply stand at the end of the round:

```mojo
while i < n:
    use(i)
    i += 1
```

Mojo has no labelled loop syntax. Preserve the published source label immediately above the native loop. The jump still follows the selected loop identity through the intervening cleanup scopes. Auxiliary loops for handlers do not receive a source label.

```mojo
# outer:
for i in range(count):
    visit(i)
```

With such a `continue`, or when the body waits, a flag tells the first round, and step and posttest stand at the head of the round behind `if not first:`. `selection/flow/order` tells which loops have a `continue`. A jump over loops carries its selected destination through intervening scopes. Use a flag only for the intervening loops Mojo cannot label.

At a departure save the pending payload and follow the supplied arrival and continuation after cleanup. Keep close distinct from break and failure. At a finalizer resume the saved transfer unless an error in the finalizer replaces it. An await suspends there under CLOSE01. A yield in a finalizer is refused by FINALLY02 unless it belongs to another function. A yield in a protected body or handler remains supported. A return, break or continue cannot leave the finalizer.

## 9. Loops over values

Only Traversal introduces a traversal. Read its source, protocol, request, delivery, item, exhausted, wait and close points. Evaluate the source once. Retain a loan or a typed owner until the selected exit. Bind only the index named by Elements.index.

Use a native for when the selected delivery permits it, Mojo can represent the element access and every continue, break, failure and close reaches the required destination. Otherwise write explicit request and delivery. Preserve the successful request, exhausted and failed edges separately. A cursor advances by its selected call. A producer uses the selected suspension. A false request cannot install an item.

The native tree has a distinct iteration statement with binding, view and body. Its printer only spells the statement. The writer owns the decision and the binding of the selected projection. Tests exercise direct, nested, mutable-local, early-exit and optional reads.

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
| Destructure | observe once, then acquire the named fields, positions or rest in order. A hole creates no owner. Keep the exact untaken suffix for cleanup |
| PatternCheck | check the supplied zero-based index against the saved limit at this point between defaults |
| Split | check at the indicated point and retain the granted disjoint spans |
| Projection through SharedField | use the supplied member for the actual variant |
| TypeTest | test the selected closed alternatives |

For `const [x]=move(xs)` with two strings, `takeelement` gives the first. Destroy the second before freeing empty storage. An empty list gives absence. A tail beginning at width excludes all prior gaps. Use one pass over transferred and remaining elements. Keep a failed split or bound at its own site. No additional language failure arises from the native partition.
### Whole unpack

Mojo rejects field moves out of a local even when every field moves.
For a type with a checked complete unpack or a field split give the declaring struct one consuming
method if a field needs to move, also if the fields hold loans or have a
planned release. A type with a hook is never taken apart. The method takes `deinit self` and returns the field
or a tuple of the fields in layout order, with the exception below. Mojo permits only one
`out` parameter. Bind all tuple members in one declaration before
giving any one of them to the checked destinations. Reserve the method
name in the same scope as the user's methods and fields. Plain scalar
reads and the separate plan for explicit ends stay unchanged. Only a
complete unpack may call the consuming method.

Mojo 1.3.0 refuses a tuple of several fields with the same mutable origin and can abandon the temporary of a tuple with several planned ends. Recheck both cases with the next Mojo version.
Count each field that carries a mutable loan or needs a planned end once.
Only when there are at least two such fields, give each of those fields
its own empty `Optional` at the caller, named for the field. The method
takes these by `mut` in field order and fills each once, preserving
the field's declared origins. Return the remaining fields as above,
or return nothing if none remain. Take each filled variable once and
end it empty before the first checked destination, even when a later
assignment can fail. No operation that can fail intervenes in this transfer.

```mojo
var reader = Optional[Reader]()
var writer = Optional[Writer]()
pair^.unpack(reader, writer)
var input = reader.take()
reader^.deinit_assert_empty()
var output = writer.take()
writer^.deinit_assert_empty()
```

A destructuring of an owned record or object and the spread of an owned
value into a construction are complete unpacks: the shared compiler
names a binding for every field. Both use the same writer. Device code
has no consuming method. There move each field that is not plain out of its place,
read the plain ones, and forget the empty object after the last field.
A record with plain fields only is read, because nothing remains to end.

```typescript
const { handle, count } = move(row);
```

```mojo
var t_1, t_2 = row^.unpack()
var handle: Handle = t_1^
var count: Int32 = t_2
```

When preparation of a later argument unpacks an owner, an earlier pending field read still refers to that field. Name it through the new field binding on this path, including a split inside a nested argument. Follow only checked field steps from the original location. Do not repeat evaluation of an input or substitute a field for an existing save. Preserve the selected call convention and the whole owner on paths without a split.

A function that takes over its receiver and moves single fields out of it
becomes a method with `deinit self` on the struct. There Mojo permits
moves of fields on some paths, and it ends the rest by itself. A struct
with loans keeps the function, because the receiver of such a method
cannot name the wildcard.

```typescript
@finish close(this: owned<Group>): void { move(this.tx).commit(); }
```

```mojo
def close(deinit self):
    commit(self.tx^)
```

## 11. Errors

- Use Signature.fails for a synchronous routine and Invocation.fails and the event outcomes for the actual call. Locate a check at its own event. A handler reached solely through cleanup is still a real handler.
- At a failed language check select the exact string by check kind from the language faults. For example zero division uses `Division by zero`. Store immutable text and the operation origin in Failure. No provider prefix. Forward the same error across callback, await, cleanup and rethrow.
- ErrorAction constructs the typed Failure at the source site. Message reads it without consuming it or changing its offer state. Keep native conversion at the boundary. Preserve the original payload and identity with an optional uint32 kind and an int32, string or absent code. The package checks the kind range and rejects a code without a kind. Project only the active code arm into the two native optional fields. The failure owns its text code. Copy the selected bytes into a String when reading a span. Explicit host detail precedes native cause and errno. Keep zero, empty text and absence distinct. Use the selected host and claim ids where required. Transfer the complete error through each handler. A new failure supersedes and ends the displaced one. All copies share one atomic claim cell. Claim before the first offer, including a rejected one. Claim a listener’s replacement before propagation.
- [P10](../measurements.md) compares the cost of raising `Failure` with Mojo’s `Error`.
- For a provider error use part 6, Errors. Preserve the text even when a provider supplied no message.
- **What nobody caught** is in [part 5](05-tasks-and-threads.md#11-an-entry-that-waits).

**Written try.** Use the [closed rules for native exits](writer.md#choosing-the-native-exit). The handler covers only its selected region. Bind its error once. Save the pending transfer through the source finalizer unless it is expressed directly by native control. A local catch in the finalizer preserves the earlier result. On suspension retain the applicable context and resume at the given point. In `try { return open() } finally { fail() }` use the residual end for the displaced result before delivering failure. See [the native return example](body-readings.md#13-return-through-a-handler-and-finalizer).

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

    def total[r: ImmOrigin, //](rows: Span[Int32, r], limit: Int32) raises Failure -> Int32:
        var sum: Int32 = 0
        for row in rows:
            if row == limit:
                raise makefailure("limit", "main.ts:4:31")
            sum += quotient(row, 2)
        return sum

### Call selection

For §5 exercise a direct and an indirect call with identical rights and saved selectors. Neither may visit a second body or alter a third element.

### Traversal exits

An element traversal can leave its loop by a handler that consumes
the list, or keep borrowing it through another iteration. If the
source owns a list with manual cleanup, use the existing `Space`
for that source. Fill it at initialization, borrow from it for
iteration and take it only on the selected release path. A later
throw then leaves the empty storage. The checked release actions
still decide the order and which failure escapes. A borrowed list
or a list with automatic destruction needs no such storage.

For a traversal borrowing a list returned by a call, retain the named backing through its selected end. A loan itself never acquires the list obligation.

Mojo's `List` iterator requires a copyable element. Use the
native loop only when the program permits copying the element
and the existing exit and suspension conditions hold. Otherwise
use the checked index and the original element access, including
for an immutable loan. Never add a copy operation to a ticket.

**Two direct loans.** Follow the supplied simultaneous activation and supports in either an owned or borrowed collection. A saved loan gets no new permission.

## Results and names that nobody reads

- A variable that nobody reads is not declared. Write `_ = value` for a value with an effect, and nothing for a literal or an absent value. A block that becomes empty contains `pass`.
- A call without a result is a statement. A result of the type `NoneType` or `Never` gets no name.
- A handler that does not read its error is written `except:`.
- Mojo gives the error of a `try` whose body cannot raise the type `Error` and warns. When nothing in the body can raise, the body is written without the `try`, and the handler is left out. A `finally` around such a body becomes ordinary code behind it, if every way out of the body goes on there. An empty `finally` is left out.
- A call through a function value can raise in Mojo although this value cannot fail. It stands in a `try` whose handler is `unreached()` if the body itself cannot raise, or if the body holds an owner that Mojo asks to end: such an owner would be left on the way that Mojo sees.
- Behind a call that never returns, and at the end of a function or a frame step that no way reaches, write `unreached()` where Mojo asks for a result. The last arm of a chain that takes the rest is an `else`.
- An input with the name of an argument convention, such as `read`, is written in backticks and with its convention: ``imm `read`: T``.
- An exit out of a `try` with a handler runs the ends that stand outside of that `try` behind it, so that a failure of such an end does not come to this handler. The `try` then stands in a loop with one round, and a number tells which exit was taken. Only an exit with a failing end outside needs this.
- A handler that waits keeps its error in an optional: `except error:` stores it, and the handler runs behind the `try`.
- Write the opposite of a condition without a second `not`.
- A comparison of a loan that can be missing with a value is `x is not None and x.value()[] == key`.
- Mojo sees no difference between two elements of one array or list. When a call gets two of them and one is mutable, every one but the last is lent before the call under a name without a tracked origin: `var t: Pointer[Int32, MutUnsafeAnyOrigin] = lendmut(xs[0])`, then `swap(t[], xs[1])`. Shared has proved that they are different.
- Two values of an imported class are handles and are compared with `is` and `is not`.
- Two objects of a class are compared with `sameobject`. Native `==` is only for a type whose native struct has the trait `Equatable`.

### Interface methods

    def next(self, n: Int32) -> Int32:
        return self.subject[].next(n)

The requirement and the implementing method each keep their name in their own struct. A native callback field uses the selected requirement name. Keep a module function when the receiver has no native method form or the function itself is a value. Dispatch uses the same selected method as a direct call.

## Short conditions and local updates

    var start = find(line, "{")
    var end = find(line, "}")
    if start is not None and end is not None:
        size += width(start.value(), end.value())

Keep both declared calls in order. A short circuit with no suspension and no other statements on either edge uses the native lazy operator. Test each optional for presence explicitly. A conjunction of two optionals would require implicit copies of the operands in Mojo. A present zero must pass. Keep an explicit result and distinct branches for any extra work on either edge.

A private scalar local can supply its own old value for a compound update when its storage cannot be reached or changed during evaluation of the right operand. Preserve the old value in separate storage for mutable aliases, captures, packed places, suspension and externally visible storage. A potentially failing right operand still completes before the update takes effect.

## Reading an index inside a counted loop

    for i in range(count):
        ref line = lines[i & 3]
        visit(line)

A counter proved private by the shared counted-loop rule has a fixed value until the step. Within each iteration, a scalar read of that counter can supply a saved scalar just like a read of a constant local. Preserve the evaluation point of any failing operation, the bounds decision and the original home of every saved value with independent storage obligations. This does not authorize rewriting a loop whose counter can be changed by the body.

Shared proves the counted loop once, for every integer type: the counter, its first and last value, a step of one and a body that leaves both alone. The writer takes that proof and writes `range`. It does not recognize the loop again. The end is exclusive, so the last advance is representable even where the end is the largest value of the type. Start and end must be plain operands without statements of their own, and the counter a local, not a field of a frame. A start of zero is left out, except before a literal end, where nothing else gives the type.

## Naming a local and its suspended home

    var result = first()
    var result_2 = second()

Use the authored spelling whenever one exists. Its unsuffixed form counts as the first occurrence. A generated base with no authored name starts its numbering at one. The same rule applies to locals and fields in a suspended function. The shared API supplies the ordered names and their provenance. Mojo owns local collision numbering.

## Reading union elements in a traversal

    var item = items[index].lent()
    index += 1
    if item.tag == number:
        consume(item)

A collection stores the owning representation of a union. When a traversal binds a read loan, construct the selected read representation at the current element before advancing the index. The collection remains the owner. A cursor delivering a loan has already made this conversion. A move transfers the selected owner once.
