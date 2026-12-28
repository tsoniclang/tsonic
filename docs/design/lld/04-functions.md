# 4. Functions

[Forms in C#](../lowering.md) selects the representation. This part defines its obligations.

## 1. Files

Each file in an emitter folder has the ending `.ts`. The pattern service is needed only for a program that uses patterns.

`emit/module` orders declarations. `emit/body` builds methods.
`emit/control` owns branches. `emit/operations` writes operations.
`selection` binds adapters. `emit/values` supplies expressions.

| Folder | Units |
| --- | --- |
| src/runtime/patterns/ | Pattern.cs holds immutable data. PatternCreate.cs builds instructions. PatternMatches.cs splits and replaces, PatternRewrite.cs calls a borrowed function and PatternIterator.cs advances lazy searches. PatternSearch.cs chooses starts, PatternSteps.cs handles captures, execution and repetition, PatternSets.cs indexes PatternData.cs. |

## 2. Operations

| Operation | C# action |
| --- | --- |
| `Move`, `Copy`, `Borrow`, `Write` | Follow parts 2 and 3. Save a compound update's place. Pin and Unpin delimit a verified hold without physically pinning managed storage. |
| `Arithmetic`, `Unary`, `Compare`, `Not`, `Convert` | Use the exact domain, rule, policy and possible failure from the operation. Respect identity, text and position comparisons. |
| `Bound`, `Find`, `Split` | Use part 10 for Below or Through, one search with its checked absence mode, or two views with the given access. Allow a split at the end. Keep the resulting entry or offsets. |
| `Test`, `Widen` | Use the supplied test and conversion of part 2. Keep the evaluated subject. |
| `Begin`, `Complete` | Begin the named incomplete slot. Complete names that object directly. Keep the supplied first stores and changes. For `{b:f(),a:g()}` write `v.b=F(); v.a=G();` even if a has offset zero. Keep arrival rank on replacement. Complete makes the whole usable. A constructor instead has a result receiver and completes on return after finalizers. Follow part 3 for its hook. |
| `ArrayBuild`, `ArrayFill` | Place prepared elements in order, or construct the specified zero for each element. Raw zeroing needs a valid zero representation. |
| `Unpack`, `UnpackList` | Section 10. |
| `Join` | Take the prepared parts in order. Use the [text replacement rule](02-values.md#text-replacement-and-table-indexing) for a checked extension. Keep every source alive through its last use. |
| `ClosureBuild`, `InterfaceBuild`, `Call` | Sections 5–7. |
| `Start`, `Await`, `Yield`, `Advance`, `Background` | Use section 9 for Advance. Part 5 owns suspension, transfer and close when present. |
| `Scope`, `Protect` | Emit the verified regions of part 3, including the handler input and pending error. |
| `Choose` | Branch once on the saved operand. Run only the chosen block, including its writes to any common result. |
| `Loop`, `Leave` | Use LoopBody, LoopStep and AfterLoop exactly as supplied. Use a structured continue for the actual step. A branch to an outer step may require a label. Complete all intervening actions first. |

## 3. Instances

Write one method per reached instance. Use the value member form of §5 or pass the explicit receiver first, then the ordered parameters. Use the
same signature for all call sites of this instance. Include the capture environment for an arrow. Map the checked receiver access and each slot
independently by [part 3](03-loans-and-releases.md). A by-value struct copy at machine level is a transfer when the source slot loses ownership. Vacate
the old obligation. Clear stale references where retention matters. Only a source copy creates an additional owner. A returned loan denotes the original location through every call.

Use distinct instance and closure keys. Place each closure with its owning instance, including nested closures. Use the indirect type's
access and result contract. Use ordinary delegates for matching callables. A required closed dispatcher uses only selected suppliers, including constants and host adapters.
An impossible identity signals a compiler invariant failure. A known target still consumes the prepared inputs once.

Before building a call, use ValueTarget.known or the closed alternatives of the selected program, including adapters, environments and deliveries.
Choose the target once. Keep the signature through loan and range selection so a retained receiver still reaches the original place. When
the row has just one supplier and Outside.gives is false, call that supplier at the use. Pass the saved environment only for a capture.
For a delivery, apply exactly the receiver projection of its selected arm to the prepared binding, including Consume on a taking call.
Never re-evaluate its producer. Keep an entry with the common signature only if a callback needs the method itself or a choice remains.
A callback registered for the same type does not make local calls indirect.

### Consuming calls and thread guarantees

Use the closed type id, including invocation mode and qualifications,
for the dispatch table. Program.callableOnce identifies a consuming
destination. For `once<() => T>`, preserve the checked take into the
prepared owner before later arguments. Do not take it a second time
at dispatch. A preparation failure, an abandoned owner, a failed call
and a successful call all end the live environment on the checked route.
Mutate its actual fields through Binding.Data. A taken field loses its
contents there. End only remaining owners in reverse capture order.
An incoming repeatable implementation keeps its own body and capture
contract even when the caller has a single invocation right. Read the
implementation mode from Closure.type. On a reached Widen between two
callable types or two views of an interface, pass the same descriptor.
A loan still views the source. An owned conversion transfers the descriptor
once. Propagate the source's possible bodies, native suppliers or deliveries
along these directed conversions until the sets stop growing. A single
source payload here requires neither a union tag nor a new environment.

`Shape & Sendable` and `(() => void) & Sendable` use the underlying
interface and callable representation. Retain the selected suppliers,
origins and modes for the destination, including changes of qualification.
Program.threadQualified supplies the retained guarantee. Program.threadBound
excludes transfer and sharing at the source class. Neither requires a CLR
marker, a wrapper, a runtime test or a new inference from field layouts.
The checked foreign invocation contract still governs retained calls.
See [worker entry](05a-executor-boundary.md#consuming-worker-entry).

### A local capture of a caller's location

For a synchronous arrow with no owned cleanup, follow every whole-slot transfer from the checked local construction to its calls. Require a
single producer throughout, no storage outside the activation, no conversion to a delegate or other representation, and no retention by
the arrow body. For such a closed use pass the exact environment by value. Give each captured location a CLR ref field in a ref struct.
Bind it at construction and invoke the arrow directly with the saved environment. A later alias of the function carries the same locations.
Leave this local body out of type-wide binding choices. The caller and the arrow need no managed owner for these references.

For example, after binding `let f = () => { n += 1; }` in a public synchronous method with `n: mut<int32>`, a foreign call can replace
the caller's integer. Calling f in ordinary code or in a finally must then increment the replacement at the original location. Check this
with two local arrows of the same type and with a collection inside the foreign call. Apply [part 3](03-loans-and-releases.md) at joins, mutable environment storage, suspension and opaque calls.

## 4. Order of reading

Visit `reached` in checked order, first to select forms and then to construct each node once. Part 2 §2 selects homes and expression sites.
A producer assigned to a consumer supplies its expression exactly there.
Keep temporaries without proof. Preserve addresses, claims, fault sites and transfers at the indicated points. Never inspect a previous assignment to decide what a later operand means.
For `use(a+b,fail())` guard `var t=Join(a,b);` through handoff. If one operand needs a name, also name earlier effectful operands in order.
A pending return is different. `return f()` can emit `return F();` only if all intervening actions, loss and delivery are preserved. Leave itself keeps the prepared result until transfer or loss.
Preserve even an unused result's effects, including bounds, conversions, cleanup and throws. Keep independent storage for a result needed by a finalizer.

For example, in `rows[index()] += amount()`, save the receiver and index, check bounds at the operation, read the original value, evaluate `amount()`,
perform the selected addition and only then write back. No second index call on success or failure. The allowed reads of a waiting loan still see
the original value. Short circuiting, optional operations, default arguments and spread follow their lowered calls and constructions.
For `switch(next()){case 1:return x;default:return y;}` use
`switch (Next()) { case 1: return x; default: return y; }` when the
checked choice supplies a legal constant case. A native switch must preserve all comparisons, effects, order and exits. There is no shared
case threshold. Do not reschedule expressions to put declarations first.

For `read(copy(xs[i]))` preserve the checked owner and its end. Knowing the implementation reads one field gives no permission to remove a
claim. For an authorized loan use `Read(in xs.At(i))` after the check.

## 5. Calls and results

Use Form from part 0, Declarations, values and entry points.
Ordinary emits a synchronous method. Task emits a job delivering the body result. Sequence and AsyncSequence return a cursor. Caller(Void)
means exhaustion for both. Part 5 defines request and disposal.

For an ordinary value receiver use a method on its CLR type. Bind
`this` directly. Mark a read receiver readonly. Do not take a struct
receiver through a property that would copy it before a write.
For a constructor of a plain value bind its result slot to `this`, initialize at Begin and return normally at delivery. Use the C# constructor
only when all inputs are representable, the receiver stays local and there is no separate handoff of a partially initialized owner. Use a synchronous
factory for separate ownership, a captured result or an incompatible CLR signature. Keep the explicit receiver entry for a retained location, a
release hook, a callback table or a separate wrapper needing that entry.

Part 24 gives a constructor its root owned resultSlot, never an argument. Begin initializes that slot. Keep
it through recovering catches and waiting returns. Complete only on
successful delivery after finalizers. No extra Complete operation.
For `constructor(){this.a=f();this.b=g();this.c=h()}` use
`var r=Begin(); r.a=f(); r.b=g(); r.c=h(); return Deliver(ref r);`
with the checked exit paths. If h throws out, end b then a. After c an
escaping loss owes the whole end including the hook. A closure cannot
have Constructor form. An external constructor uses `constructs()` and
its declared result.

`void` needs no result. A function with no ordinary exit has no continuation
at the call. Where C# requires a trailing statement even after an exhaustive
switch or a call that never returns, put a compiler invariant failure there.
Do not construct a default result. A throwing method uses [the same failure
path](03-loans-and-releases.md#8-releases-that-fail) even when reached
through a value, foreign adapter or operator. Async and iterator methods
use [part 5](05-tasks-and-threads.md).
Use selected instances and published application and argument bits.
Emit one layout and call set per instance. No target evaluator, dynamic
binder or source specialization.

Use the prepared callee. A write in an argument cannot change it.
Stage each supplied input once in input order,
starting with the receiver when present. Each actual take consumes its
temporary once. Read the prepared callable at invocation. A repeated observation cannot repeat a take. Preserve
the ordered uses even in an inlined native operation. If an argument
fails before entry, end earlier live temporaries on the caller's route.
The callee owns transferred inputs on entry, including a constructor or a
method that fails immediately. Native adapters own any values that need
conversion until the exact foreign handoff of [part 6](06-libraries.md).
End unused owned inputs and temporary rights on both exits, except
for rights carried forward by a successful result. Preserve its backing.
Keep a result private until the successful edge installs it.
For `c.m(x)` pass the receiver first. When reading the result origins
distinguish the receiver from ordinary input zero, which here is x.
Bind ResultOrigin to the actual or its carried path. Respect inputDepth
where given. For OriginExtent use Leaf for one location, Common for the common origin,
Subtree for the designated subtree. Keep access and backing on each path.
A direct error belongs to failed. A failure ending the detached parts of
a completed change follows FailedEnd. A later result end is separate.

| Target | Binding |
| --- | --- |
| `Id<Instance>` | Use the named Instance. Direct static method. |
| `Id<External>` | One validated link, static type arguments, receiver and exact conversions. Never retry another overload after failure. |
| `SlotTarget` | Use the slot index of the first input's delivery. Pass the concrete receiver or the explicit first argument according to that method. |
| `ValueTarget` | Hold the saved function with the supplied access through invocation. For consuming calls take the owner at preparation and end it on the checked route. For repeatable calls retain the owner. KnownCallable selects the instance, closure with its environment or external adapter directly. Otherwise use the closed callable alternatives. |
| `BuiltInTarget` | Dispatch by operation and closed type. For replace value use the declared type of the place. Parts 2 and 3 own collection, numeric, position, text, replacement, error and storage behavior. Section 13 owns patterns, part 5 shared primitives and part 6 the nonthrowing `unknown` operations. |

### Local checks and propagated failures

Set two independent facts at the operation. `fails(id)` and its checked
starts determine which failure routes are possible. The selected CLR
operation says whether it performs a local check requiring a site.
A call may propagate a failure without performing any local check.
For example, a caller of `parse(s)` must keep its failed route, while
the bounds check inside parse reports the index operation's own origin.

Select the check from the operation kind, policy, subject, input count
and checked mode before constructing the expression. Use Bound.check,
the specified arithmetic and conversion rules, position comparison,
Find's absence mode and the built-in identity with its input contract.
A fallible built-in can fail through a callback or release alone.
Do not give that failure a new site. A host conversion has the site
specified by part 6. Keep the check site on the typed operation even
when the result is nested. A leaf carries the site it needs or none.
Neither the helper spelling nor a count of printed arguments can decide
this. A missing required site is an internal error.

### Native dispatch for built-ins

Use part 0, Steps of built-in calls and Results for order, ownership,
failure and result. Generate one case per constant. No fallback.

| Constant | Native implementation |
| --- | --- |
| `builtShared`, `builtAtomic`, `builtMutex` | Strong, atomic and lock cells in part 5. |
| `builtError`, `builtErrorText` | Error storage in part 3. |
| `builtWeaken`, `builtUpgrade`, `builtLoad`, `builtStore`, `builtCompareExchange`, `builtLock` | Counts, access and guard in part 5. |
| `builtCount`, `builtAdd`, `builtInsert`, `builtAppend`, `builtAppendOwned`, `builtPop`, `builtRemove` | List access and growth in part 2. |
| `builtExchange`, `builtClear`, `builtReserve`, `builtResize`, `builtPart`, `builtPartToChange` | List and range helpers in part 2. Part 3 handles shortening. |
| `builtMap`, `builtSet`, `builtGet`, `builtPut`, `builtReplace`, `builtTake`, `builtInclude`, `builtExclude`, `builtFound` | Ordered tables and presence in part 2. |
| `builtJoin`, `builtIsEmpty`, `builtByteCount`, `builtCharacterCount`, `builtCompare`, `builtContains`, `builtStartsWith`, `builtEndsWith` | Span and scalar helpers in part 2. |
| `builtSplit`, `builtReplaceAll`, `builtTrim`, `builtUpper`, `builtLower`, `builtToBytes` | Text construction, tables and encoding in part 2. |
| `builtStart`, `builtEnd`, `builtFind`, `builtFindLast`, `builtSlice`, `builtOffset16`, `builtAt16` | Position checks and search in part 2. |
| `builtAfter`, `builtNext`, `builtPrevious`, `builtCode`, `builtParse`, `builtFromCode`, `builtFromBytes` | Scalar steps, conversion and decoding in part 2. |
| `builtRegExp`, `builtTest`, `builtMatch`, `builtMatches` | Reader, matcher and cursor in section 13. |
| `builtSwap`, `builtSwapAll`, `builtRewrite`, `builtRewriteAll`, `builtDivide` | Replacement and division in section 13. |
| `builtMatchText`, `builtMatchStart`, `builtMatchEnd`, `builtGroup`, `builtGroupStart`, `builtGroupEnd`, `builtNamed`, `builtNamedStart`, `builtNamedEnd` | Ranges and captures in section 13. |
| `builtUnknown`, `builtAsText`, `builtAsTruth`, `builtAsNumber`, `builtIsAbsent` | Tagged payload and projection in parts 2 and 6. |
| `builtReplaceValue` | Exchange returning the old owner in part 2. |

## 6. Function values

A function value carries an instance, closure or external key. Keep the
domain tag separate from its row position. Native constants have no environment. Known calls go directly
to the selected adapter. A mixed call dispatches by the full key among
reached bodies and adapters of the closed function type.

Use an ordinary delegate if its signature, capture lifetime and release
obligations agree. A captureless function needs no allocated
environment. `ClosureBuild` takes the prepared slots once in capture order.
The source paths identify origin. Never read them again. For `move(()=>use(a,b))`
with these two captures end b before a even on failure. Store a borrowed location
as a loan. A moved value belongs to the environment. Keep partial and
whole ownership distinct during assembly. Repeated calls see the same
mutable captures. A call requiring exclusion borrows the actual environment
for change. Never copy it to a delegate target to obtain mutability.

A callable needing distinct dispatch, ownership or close semantics
carries the selected key and managed environment. A lent environment
has no release duty. For `()=>{n+=1}` one typed field is shared by the
caller and all captures. For a caller's actual CLR ref see part 3 §3.
Use separate environments for separate live constructions. In a loop
`last=()=>n` must preserve the chosen iteration's cell. Only reuse a
cell when the supplied inside proof and all ends permit it.

When a capture has an observable end, dispatch to its concrete release
operation. Deep releases use the same managed work list as part 3 §9.
An external delegate remains a managed reference. Preserve any required
lease or single-consumer obligation through the last use.

## 7. Interface values

`InterfaceBuild` records the selected delivery and a location holding an
owned value or its existing loan with the given access. Use a `Binding`
with the delivery index and the managed location of the receiver. Borrowed
descriptors travel by value in inputs, results, fields and captures. They
carry no release obligation. A read union made from an interface loan
saves the delivery in the loan itself so that a temporary binding can expire.
A union borrowed from an owner can still project its binding from the payload
field. A slice delivery carries the base and length and reconstitutes the
typed slice at dispatch. Owned payloads use the step operation for their concrete type.
A consuming call takes the descriptor, extracts the concrete owner
once and passes it as the receiver. Borrow `Selection.outside` from
part 24, Selection. Read `gives` for possible host suppliers and
`crosses` for either direction. No C# pass constructs this analysis.
Use reached deliveries, closed requirements and the public ABI.
For `x.read()` a unique closed supplier permits `Read(ref payload)` only
if no other supplier, including a host, can arrive. Otherwise dispatch
by actual identity with one typed call per implementation. Use a rooted
handle and receiver conversion for a host delivery. With no possible
receiver, preserve all preceding argument effects. Never invent a body.
End only an owned payload. A loan never releases its supplier.
Only a native boundary that needs a CLR delegate or interface builds an
adapter. Every emitted alternative follows from closed reach and outside
suppliers. An impossible tag is a compiler or memory invariant failure.

Use `interfaceLayout(type).requirements` and the closed signature of the requirement
for each interface slot. The signature includes the declared receiver mode
and result origins, even if no concrete class is reached. Only deliveries
supply target bodies. Consult each concrete signature for the receiver
adaptation at its call. Do not infer a slot contract from delivery order.
Use the same requirement for a single-method delegate conversion.

## 8. Control flow

For Leave, ReturnExit retains the prepared slot or Void. ThrowExit
takes the Error once. BreakExit and ContinueExit retain the exact loop
id. Branch on the destination of the left route, never on the nearest
syntactic loop. For `try{return make()}finally{work()}` apply part 3 once. Do not
generate `return Make();` before resolving a possible lost result.
A CLR finally cannot contain a jump to the caller's continuation.

### Structure from checked regions

The routine owns a root block and typed statements. A block holds
ordered statement identities. An If owns its test and true and optional
false blocks. A Switch owns one subject, ordered constant arms and
a default block. While, Do and For own their test, body and step as
applicable. Protected nodes own their body, handlers, finalizer and
the checked continuation when it needs explicit state. The same holds
for release guards, waits and traversals with more than one outcome.
Each child has one parent. Leaf storage may be indexed for access by
identity. No second list encodes nesting with delimiters, placeholders,
relative offsets or a later search for pairs of braces.

Start from Body blocks and the Outline of the selected Verified body.
For each reached operation, select its form from the operation, its
ordered uses, starts, answers, projection and enclosing context before
constructing that statement. Visit child blocks in execution order.
Attach every edge's work to its own child, including empty source
blocks with actions. Construct Protect and scope handlers directly
from their regions. Bind a finalizer's pending reason and resume the
supplied route after the finalizer. Never jump out of a CLR finally.
Use statement identities for paired waits and traversal sites.

Carry enclosing loop and switch identities and the current loop phase.
After the edge work, fall through only to the actual next destination.
Use break for the nearest breakable construct and continue for the
innermost loop when it reaches exactly the chosen test or step.
An inner switch can hide a loop's break. A statement step may need
its own entry. Allocate a label only when an actual crossing needs it,
including outer transfers and a protected result handoff. For example,
`while (p) { if (q) break; work(); }` has no labels. An exit from
a nested loop to the outer step runs each intervening release once.

### Final scalar choice

Before building a synchronous scalar Choose check both arm ends
for Completed of that choice and its exclusive Next chain to Leave
and Caller. Allow a single intervening first Write of the whole
prepared temporary to a plain result. Require the same owned scalar
on both routes, no other use, binding, capture, cleanup, suspension,
installation or address result. Keep protected returns at the join.
Emit the arm's prepared value and the return there, preserving both
source positions and order. Omit the bypassed result copy and slot.
For `return p ? f() : g()` only the selected call executes. Leave all
other continuations shared. Decide from the checked body, before printing.

Automatic inline hints belong to printer/attribute. Leave annotated
methods alone. Keep a one-choice plain union constructor visible to
the caller's tag test when it contains only assignments without calls,
a single choice, source lines, returns and unreachable sentinels.
For a final scalar choice with scalar value inputs request inlining
when the method calls itself directly, calls nothing else and has
at most sixteen assignments before distributing the continuation.
Count copies, literals, scalar arithmetic, tests, conversions and
those calls. Exclude other operations and indirect dispatch.
A caller can then use the cheap terminating arm without another frame.
In the [size trial](../measurements.md#inline-hints-on-a-final-scalar-choice)
sixteen was the largest tested body saving over 10% of the time.
Larger ones tripled the code size for a smaller gain. Leave small
nonrecursive scalar methods to the CLR, which already inlines them.

Check two distinct returns on a terminal choice, a recursive hint,
a choice without recursion, an explicit hint and a protected return.
Compare recursive calls against hand C# with the ordinary calls limit.

### Completion of a CLR block

On leaving a child block save whether its last statement transfers on
every path. Ignore source lines. A label reopens fallthrough. Return,
raise, passage to a finalizer, goto, break, continue and unreachable
transfer unconditionally. If needs both arms. Switch needs every case
and a terminating default. An empty last miss emits no default and
can fall through. A break inserted by the printer ends only that arm.
Storage and a try with cleanup inherit the body. Try with a handler
needs both body and handler. Guard catches a failure or a passage
before the finalizer, so only a terminating finalizer suffices. The
pending rethrow is conditional. Do not emit it after such a finalizer.
Assume fallthrough for loops and other statements without this proof.

At a checked noncompleting operation other than Leave, and immediately
before protected result labels, requireExit checks the current block
by the same rule. Add an unreachable throw only if fallthrough remains
possible in C#. Leave already routes its own transfer. The checked
edges alone decide which source operations are reachable.

### Generated control flow diagnostics

The printer visits children in order. Emit the labels requested by
crossing transfers. Preserve interruption save and restore even without
a jump. Use the selected block's completion to avoid adding an unreachable
sentinel after a terminal statement. C# can still prove an arm unreachable by constant
folding or find an unused temporary after simplification. Limit CS0162
and CS0219 suppression to the generated method file. Do not modify the
application project or suppress diagnostics in a provider.

A generated layout includes all declared fields even when this program
only reads their zero values. Scope CS0649 suppression to generated type
files. Keep diagnostics for user and supplier fields enabled.

### Choosing CLR branches

Use Choose and the checked destinations, never the shape of emitted
code. Select the sole possible edge when proved. Keep the evaluation
and failure of its test and all actions on that edge. Empty means no
reachable operations or edge work. Omit an empty alternative, negate
once for a sole false block and retain any effectful test if both
blocks are empty.

Build Placement with the slot plan, before constructing any expression. Expression emission consumes those decisions without participating in plan construction.

When composing placements, check the actual deferred reads in the CLR
expression. A copy folded into a comparison can still name the storage
of the original producer. Before nesting that comparison into Choose,
require each such root to remain in scope at the choice. Otherwise
compute the Boolean at its original operation and branch on the saved
result. For example, in `if (numbers()[1] !== 8)` the read of element 1
must precede cleanup of the temporary fixed array even when its language
release has no user hook. The C# storage cleanup can clear that array.

For successive equalities use only part 24 §5
`chain(program, code, nesting, choice)`. A null answer keeps ordinary
control. On success read the first Branch.value once and use each
Branch.key only if CLR case equality agrees. Use integral and Boolean
constants or the selected union tag. Tsonic Text is not a C# case
constant. Preserve Branch.choice, its true-edge work, Branch.body and
its exits. Keep Chain.otherwise starting at the original last miss.
Do not repeat the shared search or infer stability from the C# tree.
Use break at a common join only where the arm can fall through. Never replace
an outer break by a switch break. A changed subject, an ordered case
expression or different edge work requires ordered tests. For example,
`if (n==1) a(); else if (n==3) b(); else c();` admits a switch.
`if (n==1) a(); else if (n==next()) b();` keeps the second test.

## 9. Loops over values

Use `guard(code, nesting, loop)` from part 24 §5 for an ordinary loop.
Only its scope, choice, exit and phase can supply a while or do guard.
Consume the expression at the original leading or trailing test. Retain
the step on continue and the checked exit on break. Keep an explicit
test and transfer when the CLR needs statements to preserve evaluation,
cleanup or fault mapping. Select a structured loop with an explicit
test and break in its body if the test needs statements. A continue
that requires a separate statement step enters that step exactly once.

`emit/control/iteration.ts` writes the loop from the checked operation.
`request(loop)` selects the traversal. Null uses the ordinary
Loop body and step. Otherwise use the indicated Advance and its Item.
There is no search for counter, comparison, projection or cursor calls.
See [part 0, Traversal](../../../../tsonic/spec/current/lld/program/checked-program.md#traversal).
The fragments show the native loop for a plain body with no additional
round work. Each loop test implements one request. Initialize the round
before the test where flags are required. Emit its checked end block on
exhaustion. A failed request takes failed instead.

`for(const x of slice) use(x)` uses Element. Fix extent and view base once.
`for(const [k,v] of m) use(k,v)` uses Entry with a private scan across
holes and a separate current entry. A set omits the value projection.

```csharp
uint n = slice.Count;
for (uint next = 0; next < n; ) {
    uint at = next++;
    Use(in slice.Element(at));
}
uint scan = 0;
while (m.TryNextLive(ref scan, out var entry)) {
    ref readonly var k = ref m.Key(entry);
    ref readonly var v = ref m.Value(entry);
    Use(in k, in v);
}
```

`for(const c of "😀") use(c)` uses Scalar. The decoder advances by one
scalar across UTF-16 storage windows. The example delivers 0x1F600 once.
`for(const x of seq) use(x)` and `for await(const y of stream) use(y)`
use Produce with waits false and true respectively.

```csharp
uint offset = 0;
while (text.ReadScalar(ref offset, out uint c)) { Use(c); }
while (seq.Request(out var x)) { Use(x); }
while (true) {
    var request = Take(ref stream);
    var reply = await request.NextAsync();
    if (!reply.HasItem) break;
    stream = reply.TakeProducer();
    var y = reply.TakeItem();
    Use(y);
}
```

**Synchronous consumer.** Construct part 24 Frames once per selection.
Use part 24 traversal with running false at the outer making call.
This includes walk for the selected Loop. Only
if it names this Loop and the maker emits a native iterator with
a relay, give it the consuming delegate. For a parameter, a field,
a maker without a relay or any other unknown placement use ordinary
requests. A dynamic choice captures the caller's locals on both paths
even when the producer never takes the delegate.

For the delegate require a scalar round with local bindings, no calls,
no failing operations and an empty step. An error in the consumer
must never enter the producer’s iterator. For `for(const n of xs)
sum += n;` write `bool Take(int n) { sum += n; return true; }` and
`xs.Walk(Take);`. Preserve the Advance protection and end block.
Deliver into the original slot. A normal round or continue completes
its actions before returning true. A forwarded child need not have
a known maker because it reuses the same delegate, even in recursion.

A break for this loop can return false after its round cleanup. The
cursor remains parked for the consumer's checked RunEnd. Keep the
selector writes, close failure and remaining transfer in that order.
Use ordinary requests if a callback would capture a byref, cross a
protected jump or move a return, error, wait or cleanup over the
producer end. In particular keep the caller's handler for a failing
consumer.

Use relay only for its named Yield and only with the same running
consumer. Pass that consumer unchanged into the child. Preserve the
closed and failed edges at every level as in [part 5](05-tasks-and-threads.md#7-sequences).
A transformed item or work between delivery and Yield cannot use relay.

For the synchronous Request use the cursor's actual representation
at this Advance as in [part 5](05-tasks-and-threads.md#7-sequences).
The request takes the producer in place. It restores it
before filling x on success. Both forms consume it on exhaustion or
failure. Test presence separately from a nullable item. Use part 5 for
the outstanding request on actual suspension. Keep all pattern Borrows
and Writes at their own sites. Never substitute a copied element or pair.

For `try{continue}finally{use(v)}` emit `try { continue; } finally { Use(in v); }`
when part 3 permits. Keep the entry valid through that use. Finish each
round's actions before its empty step and next test. On outward exits
finish the round before the source. Only a still-owned producer needs
close. Preserve each failure suffix. Persist progress separately from
current positions across waits. Give nested loops separate locals.

Keep ordinary calls to user Indexed code separate. Emit `var n=Count(x);`
once and `At(x,i)` at each requested index even for a discarded binding.
Keep effects, failure edges and ends. An implementation in a hidden
language module uses `#line hidden` as in part 1. Emit the selected end
even for a list or array without a struct declaration. A slice delivery
takes its loan first even without an explicit receiver. It carries
backing, start and count. Ending it cannot release the backing.

For `m.has(k)` read Find with `(fails,misses)=(false,false)` then
builtFound on its owned entry. `m[k]` uses `(true,false)` and fails at
Find on absence. Optional lend uses `(false,true)`. Follow the absence
branch on a miss. For a presence test followed by projection, consume
the prepared copy for the test and keep the original entry for the
projection. Never search twice. An entry needed only for presence can
use a boolean. A missing entry cannot license a borrow.

## 10. Taking values apart

`Unpack` consumes a completed value into slots in layout order. No hook
runs for the container. Its empty managed storage needs no end.
A borrowing pattern uses the published projections.
For UnpackList use part 24, State. Evaluate each supplied symbolic
interval against the saved count once. Use its destination, including
empty gaps and present empty tails. Use absence for missing named items.
For `const [x]=move(xs)` of length two, `TakeAt(ref xs,0)` precedes
`EndRange(ref xs,1,2)` on a residual suffix. A skipped destination owns
its own end. Part 3 disposes of residual storage even on failure.

## 11. Errors

Keep the message and fault origin together across closures and catches.
[Part 3](03-loans-and-releases.md) owns error transfers.

## 12. Numbers

The [numeric forms and conversions](02-values.md#numbers-and-conversions) govern arithmetic and the number calls in section 5.

## 13. Regular expressions

Use the shared reader in part 0, Language faults. Compile
its runtime subset into the target runtime, with no dependency on a running
compiler. Compile that subset once while preparing the backend's runtime
sources. It must have no dependency on the matcher it helps construct.
For a Pattern constant compile the supplied expression and flags as
already valid. For builtRegExp deliver the reader’s first failure verbatim.
Keep the grammar, flag checks, exact repetition limits and name rules at
that one reader. Emit only data and instructions needed by the reached
operations. Part 2 supplies `unicode()` data from part 24.

The packaging script builds a private library from the transitive dependencies
of the two shared reader entries and the same platform catalog as the command.
Its generated module, exports and data live under
`Tsonic.Generated.PatternReader`. The script checks the generated headers
before isolating the names. The library shares the application's runtime and
fault constants. Reject a dependency on the matcher or another package.
The command supplies the installed file inventory to the emitter. Only
`Pattern.Create` includes it. An unprepared bootstrap refuses dynamic
construction with `CSHARP_PROJECT` and the runtime preparation step.

Follow part 0, Language faults and Results for pattern semantics.
Keep the CLR regular expression API separate. Instructions use scalar
steps in UTF-16, explicit alternatives, direction, cursor, repeat state and capture
restore points. Follow leftmost choice, greediness, assertion isolation,
reverse matching in lookbehind, capture reset per repeat, backreferences
and zero-progress termination. Compare large repeat bounds exactly. Keep
backtracking storage separate from the CLR call stack and return it even
on a failed callback. There is no implicit change in result after a timeout.

A compiled pattern is immutable. Each search has its own cursor. Keep
the whole text and optional ranges for a match. Extract captures on demand.
Use separate search and output indices for empty matches. For
`"a".replaceAll(/a/,"$&")` keep the literal replacement as one piece.
For a callback, discard unfinished output on failure. Use part 0, Divide
for split. Take only the whole match range as the separator. Check that
`"a,b".split(/(,)/)` gives just `["a","b"]`, with no captured comma.

## 14. Tests

Check both tree and execution for an empty edge with cleanup, a constant
test with a failing producer, a changed switch subject, a nested break,
continue through finally, a trailing test, a retained interface loan,
a callback sharing a sole target and a mixed call. Check failure sites
for a primitive check, a propagated failure and a callback failure.
An arm with work cannot disappear. Every branch child must have one
parent and every explicit label must have an incoming crossing.

Use [part 8](08-tests.md#2-groups) for evaluation order, calls, control flow, iteration and pattern results.

## Generated code, runtime and providers

Ordinary output requires only safe C#. No generated unsafe context,
function pointer, unchecked retype or hidden pin is permitted. A
provider owns its exceptional raw operations under part 10. Each such
operation documents its precondition, evidence and lifetime.
