# 4. Functions

Use the managed representations from [part 2](02-values.md).

## 1. Files

Use the [common writer outline](../../../shared/design/hld/writers.md#common-writer-outline)
and [entry map](LLD.md#entry-points). The two dispatch files own the
complete mutually recursive sets for their respective families. Their
helpers take already selected rows or prepared C# children.
`emit/types` owns the closed interfaces and environments. `emit/values`
owns CLR representations of typed operations.

## 2. Statements and expressions

Each `writeX` in the [statement family](../lld/src/emit/statements/statement.ts)
and [expression family](../lld/src/emit/expressions/expression.ts) writes
exactly the kind `X`. Neither family examines verification instructions.
Use named children in order, including a discarded expression with
effects. Retain a `Prefix` inside its operand. A `Conditional`,
`ShortCircuit` or `Coalesce` evaluates its deciding child once. If a
later arm needs a prefix or cleanup, give that arm a native block and
bind the result there. Otherwise prefer `?:`, `&&`, `||` or `??` when
CLR conversion and presence tests agree. A `TypeTest` with a known
answer still evaluates its operand and follows the supplied exits.

`Construct` acquires its receiver once. Each `Initializer`, `FieldGroup`
and `AppendRange` is evaluated at its specified position. Publish the
acquired parts at their own events. Use a CLR initializer or collection
expression when its left-to-right evaluation, conversions and failure
paths match. Otherwise append in order, with the partial owner protected.
`Fill` preserves the selected initialization rule for all elements.
`Interpolate` respects each conversion before the next effect.
`FunctionValue` refers to a separately selected definition. A `Start`
uses the selected task operation, and a `Wait` takes its result under
[part 5](05-tasks-and-threads.md).

## 3. Instances

Follow [part 1](01-output.md#8-selection) for the home and origin of
each made instance, including a structural copy entered only by Resize.
The ordinary body makes its component calls and owns their departures.
Write one method per reached instance. Use the value member form of §5 or pass the explicit receiver first, then the ordered parameters. Use the
same signature for all call sites of this instance. Include the capture environment for an arrow. Map the checked receiver access and each binding
independently by [part 3](03-loans-and-releases.md). A by-value struct copy at machine level is a transfer when the source binding loses ownership. Vacate
the old obligation. Clear stale references where retention matters. Only a source copy creates an additional owner. A returned loan denotes the original location through every call.

Use distinct instance and closure keys. Place each closure with its owning instance, including nested closures. Use the indirect type's
access and result contract. A function value is a class, [section 6](#6-function-values). The closed dispatcher of an interface uses the complete supplier sets from shared dispatch, including constants, host adapters and converted values. A widened interface keeps its original delivery tag. Dispatch that tag by the requirement slot of the receiving view.
An impossible identity signals a compiler invariant failure. A known target still consumes the prepared inputs once.

Before building a call, use Callable.known or the closed alternatives of the selected program, including adapters, environments and deliveries.
Choose the target once. Keep the signature through loan and range selection so a retained receiver still reaches the original place. When
the row has just one supplier and Outside.gives is false, call that supplier at the use. Pass the saved environment only for a capture.
For a delivery, apply exactly the receiver projection of its selected arm to the prepared binding, including Consume on a taking call.
Never re-evaluate its producer. Keep an entry with the common signature only if a callback needs the method itself or a choice remains.
A callback registered for the same type does not make local calls indirect.

### Consuming calls and thread guarantees

Program.callableOnce identifies a consuming
destination. For `once<() => T>`, preserve the checked take into the
prepared owner before later arguments. Do not take it a second time
at dispatch. The caller ends an abandoned or unhanded environment,
including on argument failure. Once the call takes it, the receiving
implementation owns cleanup on success and failure. Follow the shared
transfers without an extra flag on each environment.
Mutate the actual captures of the object. A taken field loses its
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

For a confined synchronous capture use the exact selected environments,
supplier and storage facts. A mutable local can be shared by a C# local
function when CLR capture represents the same cell. For a captured
caller byref use a stack-only typed environment with a ref field and a
direct method call when the supplied lifetime permits it. Otherwise
pass an explicit stable location as described in part 3. A CLR delegate
never owns a stack ref. No target pass traces assignment chains.

For example, after binding `let f = () => { n += 1; }` in a public synchronous method with `n: mut<int32>`, a foreign call can replace
the caller's integer. Calling f in ordinary code or in a finally must then increment the replacement at the original location. Check this
with two local arrows of the same type and with a collection inside the foreign call. Apply [part 3](03-loans-and-releases.md) at joins, mutable environment storage, suspension and opaque calls.

| Case | Program | Required output and check |
|---|---|---|
| R1 | `new Ticket(i).read()` | A constructor and a method on Ticket. Use the real receiver. Never lose a write to a copy. Preserve prefix cleanup on failure. |
| R11 | `const f=()=>3;` | A callable without a visible end has no release step. A captured obligation still runs in checked order. |

## 4. Order of reading

Evaluate the callee before its receiver, then inputs from left to
right. Evaluate each `Use.expression` at its observation point. If
another child's prefix splits a native expression, materialize earlier
observations first. `Use.save` names the mandatory home. `Use.selectors`
names already evaluated selectors. A moved child remains in the indicated
scope until handoff. Apply `activation` and transfer at the supplied
events, including for simultaneous borrows.

For a read-only formal, `Use.sourceUnchanged` permits reading the
actual operand directly through handoff. This includes immutable module
constants and their plain fields. Preserve the original observation,
including an explicit copy or a saved operand before an overlapping
write. A different parameter providing a returned loan does not by
itself force a save. Use the shared answer for that distinction.

For `rows[index()] += amount()` select rows and the index, check the bound,
read the old value, evaluate amount, compute, replace and install. Where
amount can pause, save the original value and stable backing separately.
A failed amount never repeats the index or writes the new value.

For an eager operand list, collect each child's native statements in
its own temporary block at the current evaluation position. Before
appending a nonempty prefix, use `Frame.keep` for earlier pending
observations in order, unless already saved or just literal data.
Append the child's statements once to the active block and retain the
child expression. When no prefix intervenes the operands remain nested.
Never move statements out of a conditional arm or a loop phase. No
extra walk over selected expressions precedes this construction.
One `Call.handoff` can be named by several `Use.handoff` fields. Apply
the common event exactly once after all those uses have succeeded.

## 5. Calls and results

Read `Invocation.target`, `domain`, `signature`, `requiresExecutor`,
`acknowledged`, `fails`, `retainsTask` and `suppliers`. Use the selected
kernel answer only at its owning expression. Keep the call's failure
separate from operand evaluation, preparation and result cleanup.
[Part 5a](05a-executor-boundary.md) describes the hidden executor.
The form of the definition selects an ordinary method, task, sequence,
async sequence or constructor as in the [entry map](LLD.md#entry-points).

For an ordinary value receiver use a method on its CLR type. Bind
`this` directly. Apply the [owning struct rule](LLD.md#owning-structs-and-clr-receivers) to every read receiver. Do not take a struct
receiver through a property that would copy it before a write.
`ConstructorBody.receiver` identifies the place being initialized.
Bind it to `this` for a direct CLR constructor. Use a synchronous factory
when the receiver needs managed backing, partial ownership must be
transferred or the target ABI cannot express the constructor. A failed
field initialization runs only the supplied cleanup of the acquired
prefix. Retain the receiver through recovering catches and pending
returns. Ownership reaches the caller only at successful delivery.

**A computed value for an input that changes.** C# passes only a variable with `ref`. A literal, the result of an operator, a conversion, a default value and a text made by a call have no place, so they get a variable before the call. A value that has a place is passed directly:

    function twice<T>(value: mut<T>, run: (item: mut<T>) => void): void { … }
    twice<int32>(1, run);

    int value = 1;
    Twice<int>(ref value, run);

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
where given. For OriginExtent use Leaf for one location, Common for the common origin
and Subtree for the designated subtree. Keep the actual rights on every path.
Distinguish an invoked failure from a failure ending detached contents
of a completed change. Each has its own departure.

| `Invocation.target` | Binding |
| --- | --- |
| `BodyId` | Reserved method or closure in its selected domain. |
| `ExternalId` | Linked adapter with checked conversions and handoff. |
| `DispatchSlot` | Supplied interface requirement, receiver and implementation family. |
| `Callable` | Direct call for `known` or closed typed dispatch. Honor `exclusive`. |
| `MachineTarget` | [Part 11](11-machine.md) at the expression site. |

### Local checks and propagated failures

`Event.check` names the local fault or bound. `Event.outcomes` gives
the possible transfers even at calls that only propagate. Use each
check's own site and policy. Emit a required source bound before access
and before subsequent effects. A missing site is a publication error.
Never assign a caller's site to an error already carrying its origin.
Preserve the host conversion site of [part 6](06-libraries.md).

Choose the same read carrier at the declaration and the call using
the selected body's [union suppliers](03-loans-and-releases.md).
Keep the descriptor at open calls and across incompatible arm sets. An input that shared gives a home of
its own reads the union once into that home at entry. The discarded
fallback of a coalescing call without a result is a statement in the empty
arm. The header of a constructor declares its receiver, so no hoisted
declaration repeats it.

## 6. Function values

A function value is an object of a class that derives from the abstract class of its type. [Chapter 1d](01d-generic-answers.md#a-function-value) gives the name and the inputs of that class.

    const after = move((left: uint32) => left + start);

    private sealed class After(uint start) : Function<uint, uint>
    {
        internal override uint Invoke(in uint left) => left + start;
    }

**Captures.** They are the inputs of the constructor, with the names of the source. C# keeps each one as a field, and the body reads and changes it under this name. A captured loan is a `Loan<T>`. Evaluate the captures once, in capture order. Two calls see the same changeable captures. Two constructions have two objects, so `last = () => n` in a loop keeps the cell of its own iteration.

**No captures.** The class has one object in a static field, `internal static readonly After Shared = new();`. Nothing is allocated where the value is used.

**A named function or a function of another assembly.** The class calls it. It has no captures and one object as well. `CompilerServices` contains it, with the name of the function: `DoubleFunction`. The same function as a value of two types has two classes.

**An input that the body keeps or needs as an object.** `Invoke` has the form of the type, and the body makes the object at its start: `var itemLoan = Loan.Snapshot(item);`.

**A waiting or yielding body.** `Invoke` starts the activation as any other function does. The activation has the object as a field and reads the captures through it. The same holds for the local function of a simple wait, which reads them directly.

**The end.** `Callable` is the base of every function class:

    internal abstract class Callable : Frame
    {
        internal virtual bool Releases => false;
        public virtual void Step(ref Pending pending) => pending.Pop();
        internal static void End<F>(ref F value, object? caller = null) where F : Callable? { … }
        internal static void Push<F>(ref Pending pending, ref F value) where F : Callable? { … }
    }

A class whose captures have something to end overrides both members. It is its own entry of the work list of [part 3](03-loans-and-releases.md), so a deep chain of functions ends without recursion and without another object. `move(() => use(a, b))` ends b before a, also on failure. The owner takes the object out of its place first and then runs the end, so a second end finds nothing. A lent function is the same reference, and its holder has nothing to end.

**A call** is `f.Invoke(item)`. If shared knows the one function behind it, the static type of the local is its class and the call needs no table. A call that takes the captures, as for `once<() => T>`, first takes the object out of its place. The captures leave it through the events that shared supplies, and the remaining ones end in the body.

**A delegate of C#.** An incoming delegate is a class as well, `Imported3(Func<int, int> function, bool owns)`. `Invoke` converts the inputs, calls the delegate and turns an exception into a failure. The end of an owner disposes the target of the delegate. `Imported3.From` makes an owner and `Imported3.Lend` a function that is only used during a call. An outgoing value is a `FunctionOwner<F>` whose method is the delegate. If such a delegate comes back, `From` finds the function inside and returns it. `Callback`, `Entry` and `Job` call `target.Invoke`.

**An arrow that C# can write as a local function** stays one: it is only called in its own body, its captures are places of that body, and it has nothing to end.

## 7. Interface values

`Cast.delivery` records the selected delivery and a location holding an
owned value or its existing loan with the given access. Use a `Binding`
with the delivery index and the managed location of the receiver. Borrowed
descriptors travel by value in inputs, results, fields and captures. They
carry no release obligation. A read union made from an interface loan
saves the delivery in the loan itself so that a temporary binding can expire.
A union borrowed from an owner can still project its binding from the payload
field. A slice delivery carries the base and length and reconstitutes the
typed slice at dispatch. Owned payloads use the selected end for their concrete type.
A consuming call takes the descriptor, extracts the concrete owner
once and passes it as the receiver. Borrow `Facts.outside` from
the selection. Read `gives` for possible host suppliers and
`crosses` for either direction. No C# pass constructs this analysis.
Use reached deliveries, closed requirements and the public ABI.
For `x.read()` a unique closed supplier permits `read(ref payload)` only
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

`Sequence` creates a block and initializes its projected scope even
for no children. `Evaluate` preserves effects, `Declare` binds at the
specified acquisition and `Branch` places each child within its own
arm. `Choose` evaluates its subject once. Visit keys, optional guards
and bodies in supplied order. Use a C# switch for compatible keys and
guards. For effectful or nonconstant tests use ordered comparisons
against the saved subject, preserving first match and `miss`. Fallthrough
and an impossible edge differ. Never read an unchosen operand or discard
the effects of a constant subject. An arm with several keys whose checked
type answers all of them has no joint decision. Evaluate each key once and
go to the next arm.

`Loop` writes `initial` once, tests at the phase designated by
`testAfterBody`, visits the body, then the supplied step or repeat point.
Use `for`, `while` or `do` directly. When repeated tests or steps need a
block, place that block inside the repetition. Never hoist it to entry.
Use `BreakLoop.loop` and `ContinueLoop.loop` for the actual destination.
A switch inside a loop must not capture its break. Use a native break or
continue only when it reaches the same point. Otherwise use the needed
label at `onBreak` or `onContinue` after cleanup. An outer continue runs
only that loop's continuation, including its step.

`Protected` retains its body, handler, optional error binding, finalizer
and after point. Emit `catch (Fault)` when the native handler needs no
named error after direct rethrow selection. Preserve the authored name
when the emitted handler uses it. No artificial discard is needed. `ReturnValue`, `ThrowValue`, `CloseBody` and loop
transfers enter [part 3a](03a-departures.md) at their supplied events.
`Offer` preserves the transfer and suspension of part 5. Use CLR `throw;`
inside a handler for an unchanged rethrow. Preserve original sites across
a saved transfer. If C# needs a terminal statement on a proved impossible
edge, emit an invariant failure. Never return an invented value. Only
emitted jumps require labels. Keep a single parent for each native block.

## 9. Loops over values

Read `Traversal.source` once, then the specified protocol. Each visit
uses `request`, an optional `waiting`, `deliver.point` and `item`.
No item is acquired on exhaustion. End the current item before `close`
on an early transfer. A failed request follows its own consumption and
failure route. Resume a waiting request without repeating it.

| Protocol | Native iteration |
| --- | --- |
| `Elements` | Use `foreach` when `deliver.sourceUnchanged` and item storage, access and support need no reference. Bind an explicit source index only for `Elements.index`. With a needed address or changing source use a position and the actual backing, respecting the selected length at each request. A consuming visit transfers only its current element. |
| `Scalars` | Traverse Unicode scalars. Advance by the actual encoded width. Never expose a UTF-16 surrogate as an item. |
| `Cursor` | Invoke the supplied advance on the actual cursor. Distinguish an absent next item from a present nullable payload. |
| `Producer` | Request one item from the selected sequence and preserve its close route. Await only the supplied waiting request. |

A read-only scalar loan with no required address or escape can use the
`foreach` value directly. An item of a span that is read through a loan is
`foreach (ref readonly var x in span)`, so it is not copied and can be
returned by reference. A retained item uses the selected supporting
root and evaluated index. Do not use a CLR collection enumerator whose
version check introduces a failure on a permitted source write.

## 10. Taking values apart

`Destructure` evaluates the source once, then each `Part` in order.
Read its selector or fixed field, optional binding, rest flag and
acquisition. Place `PatternCheck` exactly at its own sequence position,
including after earlier effectful defaults. A hole does not bind a
variable. Preserve any supplied duty for what it skips. A rest taken
from an owned array or list creates a distinct owned list. Do not lend
a slice in its place. Construct it only after earlier actions succeed.
On failure preserve the exact acquired parts. `Split` yields the two
rights of [part 3](03-loans-and-releases.md#5-rules-for-loans).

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
