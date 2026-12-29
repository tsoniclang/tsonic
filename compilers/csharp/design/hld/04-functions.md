# 4. Functions

Use the managed representations from [part 2](02-values.md).

## 1. Files

Each file in an emitter folder has the ending `.ts`.

`emit/module` orders declarations. `emit/body` builds methods.
`emit/control` owns branches. `emit/operations` writes operations.
`selection` binds adapters. `emit/values` supplies expressions.

## 2. Operations

Parts 2 and 3 govern storage. Pin and Unpin hold the place without a physical CLR pin. [Part 2a](02a-numbers.md) owns numbers, part 10 bounds and [part 5](05-tasks-and-threads.md) task and cursor rows.
For `{b:f(),a:g()}` write `v.b=F(); v.a=G();` even if a has offset zero. Keep arrival rank on replacement. A constructor completes on return after finalizers. Use the [prefix rule](02-values.md#text-and-list-replacement) only with its checked permission.

The checked operation and its operands select each row. No backend search for new source proofs. Check failure sites even when the CLR exception type differs. A dash means the ordinary form suffices.

| in the checked program | you write | usual form | when | lower form | reason |
|---|---|---|---|---|---|
| Move | `move(x)` | `y=x` | sole transfer | clear live obligation on checked vacate | `move(ticket).close()` must not close twice |
| Copy | `let y=x` | `y=x` | independent bits or immutable sharing | copy typed components | preserve backing for a borrowed field |
| Borrow | `const q:mut<int32>=x` | `ref int q=ref x` | local | part 3 for a longer interval | `await f()` cannot keep a CLR ref |
| Write | `x=f()` | `x=f()` | no observable old end | evaluate RHS then follow replacement plan | a failing RHS must leave x alive |
| Pin | `f(a[i],g())` | evaluate first location | checked hold starts | save owner and evaluated index | g must not precede selection of i |
| Unpin | `f(a[i],g())` | no code | checked hold ends | — | the checker enforces stability |
| Arithmetic | `x+y` | `x+y` | equivalent width and rounding | narrow after promotion | reduce to the selected integer width |
| Unary | `-x` | `-x` | same domain | unchecked narrowing | the signed minimum remains itself without a failure edge |
| Compare | `a===b` | `a==b` | numbers, bool and equal ordinal strings | `ReferenceEquals(a,b)` for identity or compare two spans by content | overloaded equality can compare different identities as equal |
| Not | `!b` | `!b` | Boolean | — | same truth table |
| Convert | `int32(x)` | `(int)x` | conversion rule agrees | `CheckedInt(x,site)` for truncate-or-fault | unchecked NaN conversion cannot report the source fault |
| Bound | `a[i]` | `a[i]` | proved or CLR check translates exactly | `if(i>=n) throw Fault.At(site,…)` when required | through permits i==n. Apply Bound.check(test). No permission to skip CLR bounds. |
| Test | `x===null` | `x is null` | exact nullable | test closed tag set only for general sums | two arms may share a payload type |
| Begin | `new Ticket(n)` | `new Ticket(n)` | ordinary construction | allocate storage and start prefix | if field two fails, field one may need cleanup |
| Complete | `new Ticket(n)` | constructor return | object complete | mark complete only for visible end | an incomplete object cannot run whole-object finish |
| ArrayBuild | `[a(),b()]` | `[a(),b()]` | no observable partial cleanup | store ordered prefix | if B fails, an owned A may need finish |
| ArrayFill | `a:int32[3]` | `default(V3<int>)` | CLR default equals source zero | initialize typed zeros | zero text must read as empty |
| ClosureBuild | `()=>x` | `()=>x` | normal capture | managed environment of part 3 | source moves into a closure may transfer finish |
| InterfaceBuild | `const a:Shape=c` | `Shape a=c` | stable managed receiver | preserve typed receiver and witness | mutating c through a must reach the checked storage |
| Widen | `const v:int32 &#124; null=n` | `int? v=n` | same nullable | map source arm to target arm | a wider union can renumber the active arm |
| Join | `s+t` | `s+t` | two plain strings | `Text.Append(s,t)` for growing prefixes, typed formatting for numbers | locale-sensitive formatting changes a decimal point. Repeated append recopies the prefix. |
| Unpack | `const {x,y}=p` | `var x=p.x; var y=p.y;` | all fields are bare transfers | transfer each live obligation when parts have visible ends | whole-object finish after destructuring would consume moved fields twice |
| UnpackList | `const [x,y]=xs` | read by index | known length | checked count and nullable missing elements | [1] supplies an absent y |
| Split | `const [a,b]=s.split(i)` | `a=s[..i]; b=s[i..];` | spans and a proved bound | two checked projections of one owner | avoid a copied array or an extra pair |
| Call | `f(x,g())` | `f(x,g())` | checked target, same order | save evaluated inputs at checked transfer points | g can fail before f takes ownership |
| Instance target | `sum(rows,key)` | `sum(rows,key)` | concrete body | pass ref or place under part 3 | an aliased row cannot be copied |
| External target | `spawn("echo",args)` | managed binding | checked external signature | package adapter | encoding, ownership and errors must follow the binding. Apply the safety rules to any native part. |
| SlotTarget | `shape.area()` | `shape.area()` | interface slot | invoke typed witness | value receiver mutation must persist |
| ValueTarget | `credit(n)` | `credit(n)` | checked function value | pass capture context | a captured caller ref cannot escape |
| MachineTarget | `xs.add(n)` | `xs.Add(n)` | plain growable representation | [typed action](11-machine.md) | preserve a retained address |
| Scope | `{let t=f();}` | `{var t=f();}` | ordinary block | [part 3a](03a-departures.md) | t can require finish |
| Choose | `if(b) f(); else g();` | `if(b) f(); else g();` | checked choice | spill a common result | only the selected call may run |
| Loop | `for(const x of xs) f(x);` | `foreach(var x in xs) f(x);` | checked exit work | typed cursor or step | mutation may need an element ref |
| Protect | `try{f()}catch(e){g()}` | `try { f(); } catch(Fault e){ g(); }` | same handler coverage | follow checked destination | failure from finish alone can enter catch |
| Leave | `return x` | `return x;` | checked exit | checked exit work | pending finish may replace this exit |

OpenCompute, Quoted, RequirementTarget and EvaluationTarget have no executable representation. Reject any that reach output.

Transfer, Compute, Build, Parts, Call and Control group the operations above. A StaticConstant supplies a closed term, with no runtime object. SlotUse selects the indicated local, constant, temporary, loop or result binding. Treat any residual OpenNumber or OpenTarget as a compiler error.

## 3. Instances

Follow [part 1](01-output.md#8-selection) for the home and origin of
each made instance, including a structural copy entered only by Resize.
The ordinary body makes its component calls and owns their departures.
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
once. Use the published dispatch sets for these directed conversions.
A single source payload needs neither a union tag nor a new environment.

`Shape & Send` and `(() => void) & Send` use the underlying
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

| Case | Program | Required output and check |
|---|---|---|
| R1 | `new Ticket(i).read()` | A constructor and a method on Ticket. Use the real receiver. Never lose a write to a copy. Preserve prefix cleanup on failure. |
| R11 | `const f=()=>3;` | A callable without a visible end has no release step. A captured obligation still runs in checked order. |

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

For `read(xs[i].clone())` preserve the checked owner and its end. Knowing the implementation reads one field gives no permission to remove a
claim. For an authorized loan use `Read(in xs.At(i))` after the check.

## 5. Calls and results

Read `selection.index.target(body, operation, call)` before binding a
method or adapter. The supplied body position is from BodyList. Keep
the actual evaluation, entry failure and result transfer at the original
call. Use [part 5a](05a-executor-boundary.md) for the hidden executor.
Use Form from the declarations, values and entry points.
Ordinary emits a synchronous method. Task emits a job delivering the body result. Sequence and AsyncSequence return a cursor. Caller(Void)
means exhaustion for both. Part 5 defines request and disposal.

For an ordinary value receiver use a method on its CLR type. Bind
`this` directly. Mark a read receiver readonly. Do not take a struct
receiver through a property that would copy it before a write.
For a constructor of a plain value bind its result slot to `this`, initialize at Begin and return normally at delivery. Use the C# constructor
only when all inputs are representable, the receiver stays local and there is no separate handoff of a partially initialized owner. Use a synchronous
factory for separate ownership, a captured result or an incompatible CLR signature. Keep the explicit receiver entry for a retained location, a
release hook, a callback table or a separate wrapper needing that entry.

The writer interface gives a constructor its root owned resultSlot, never an argument. Begin initializes that slot. Keep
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
| `MachineTarget` | [Part 11](11-machine.md) selects one instruction from the closed action. Only ReplaceValue may supply a view of the old owner. |

### Local checks and propagated failures

Set two independent facts at the operation. `fails(id)` and its checked
starts determine which failure routes are possible. The selected CLR
operation says whether it performs a local check requiring a site.
A call may propagate a failure without performing any local check.
For example, a caller of `parse(s)` must keep its failed route, while
the bounds check inside parse reports the index operation's own origin.

Select local checks from Bound, binary arithmetic, conversion and the
machine action. Use the applicable failure fact. A propagated call
failure may arise solely from a selected clone or element release.
Do not give that failure a new site. A host conversion has the site
specified by part 6. Keep the check site on the typed operation even
when the result is nested. A leaf carries the site it needs or none.
Neither the helper spelling nor a count of printed arguments can decide
this. A missing required site is an internal error.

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
the selection. Read `gives` for possible host suppliers and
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

For successive equalities use only the writer interface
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

Prefer structured loops. The checked nesting, target and step determine whether a structured loop works. Use goto only for an outer loop exit or an exit without a structured C# form. A finalizer cannot transfer control out of a CLR finally. Carry its selected exit explicitly.

| in the checked program | you write | usual form | when | lower form | reason |
|---|---|---|---|---|---|
| Value loop | `for(const r of rows)` | `foreach(var r in rows)` | sequential, stable elements, copyable | `for(int i=0;i<count;i++)` with ref | updating a record needs the actual element |
| Conditional loop | `while(b()) f();` | `while(b()) f();` | single test | `while(true){var b=b(); if(!b) break; f();}` | test temporary can require release before f |
| Step loop | `for(let i=0;i<n;i++)` | `for(int i=0;i<n;i++)` | step fits header | explicit step at checked edge | `continue` must still execute a multi-statement step |

| Case | Program | Required output and check |
|---|---|---|
| R5 | `switch(n){case 1: f(); break; default: g();}` | A C# switch over a single evaluation. Preserve fallthrough, ordered effectful case tests and nested exits. Use tests where labels cannot express the comparison. |
| R6 | `if(ok) run(); if(false) stop();` | No empty else or constant branch. Keep all effects of a known test and every live cleanup. |

## 9. Loops over values

Use `guard(code, nesting, loop)` from the writer interface for an ordinary loop.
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
See [the traversal rules](../../../shared/design/HLD.md#5-core-program).
The fragments show the native loop for a plain body with no additional
round work. Each loop test implements one request. Initialize the round
before the test where flags are required. Emit its checked end block on
exhaustion. A failed request takes failed instead.

`for(const x of slice) use(x)` uses Element. Fix extent and view base once.

```csharp
uint n = slice.Count;
for (uint next = 0; next < n; ) {
    uint at = next++;
    Use(in slice.Element(at));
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

**Synchronous consumer.** Construct the writer interface Frames once per selection.
Use the writer interface traversal with running false at the outer making call.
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
when part 3 permits. Keep the item valid through that use. Finish each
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

A user cursor is an ordinary source loop. Preserve the source and cursor
scopes, one advance call per request, the absence test and the fresh
binding for each successful iteration. Preserve ResultOrigin backing
through the round cleanup.

## 10. Taking values apart

`Unpack` consumes a completed value into slots in layout order. No hook
runs for the container. Its empty managed storage needs no end.
A borrowing pattern uses the published projections.
For UnpackList use the storage facts. Evaluate each supplied symbolic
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

## 13. Library operations

Use the selected declaration and its ordinary call contract. A literal
expanded before publication gives constants and calls. No CLR name or
matching sequence of calls licenses replacing a library implementation.
A projected update first calls its read or change method, then uses the
returned place for the whole update.

## 14. Tests

Check both tree and execution for an empty edge with cleanup, a constant
test with a failing producer, a changed switch subject, a nested break,
continue through finally, a trailing test, a retained interface loan,
a callback sharing a sole target and a mixed call. Check failure sites
for a primitive check, a propagated failure and a callback failure.
An arm with work cannot disappear. Every branch child must have one
parent and every explicit label must have an incoming crossing.

Use [part 8](08-tests.md#2-groups) for evaluation order, calls, control flow, iteration and library calls.

Follow the [ordinary safety boundary](../HLD.md#8-managed-storage-and-safety) and the [specific proofs for explicit memory](10-target-access.md#approval-boundary).
