# Locations, calls and captures

[Writer entry points](../LLD.md#entry-points)

## Direct local functions and shared capture storage

`Storage.directCallOnly` identifies a callable binding used solely as a
callee. At its declaration reserve a C# local function if it initializes
an ordinary closure and every capture is a loan of a directly accessible
local with no saved coordinate, byref parameter, stack-only type or
transfer of ownership. The enclosing binding supplies the method name.
Reserve the actual capture names before naming other child locals. Do
not introduce a physical binding, end, dispatch table or environment
for that function. Keep capture observations, handoff, invocation,
failures, and the selected cleanup of all owners. A call through this
binding names the function directly. A known method alone cannot
establish this rule.

A different closure that borrows a shared mutable owner uses the
owner's one stable `Loan<T>`. Declare it at initialization, use its
`Value` for accesses and pass the same descriptor into the environment.
A lexical use can refer to the same home. Never make a second copy of
a shared mutable value. Direct lexical access to a native local needs
no explicit cell. A stored callable keeps its selected release duties.

`LocalFunction` carries the child routine number. Only the printer
indexes native routines. At the declaration it schedules the nested
block on the existing control stack. Each node carries its containing
method number so printing resumes in the right symbol scope. Generated
release routines own no lexical declarations.

## Receiver, visibility and the invoking expression

A constructor writes `ConstructorBody.receiver`. This binding denotes
`this` inside a CLR constructor. It is not a parameter to the constructor.
A static factory initializes the same binding according to its storage
and returns it after normal completion. A constructor invocation uses
the selected CLR signature in either case. Native adapter methods are
internal members of `CompilerServices`. Qualify those calls in a generated struct.
Apply this visibility to foreign, supplied, machine and runtime methods.

For a failed `Path` at `Call.invoke`, read `Entry.failure` from the
projected entry. Use the surrounding CLR handler for `Handler` and let
`PassOn` escape. For `EnterCleanup` emit the selected residual work
outside already-protected scopes in a catch of `Fault`. Omit that catch
when there is no residual work. Run the call once, after the handoff.
For a value result, declare a destination before the try, assign it
inside and return the destination as the expression. A void call already
performed here has no further evaluation. A bare rethrow preserves the
original fault unless an end failed. No surrounding argument or parent
call may be covered by a child's handler.

One short evaluation, assignment, return or throw can occupy the same
line as a protected clause. The same applies to a short action followed
by a bare rethrow. Preserve full statement text, braces and source sites.
The bound is 100 characters including the clause header and indentation.
Use the ordinary multiline printer for every other block.

An ordinary local surviving a pause is already a native continuation
field. The execution object needs its own address fields for incoming
byrefs with independent backing. A managed local cell does not need
a second holder. The native function captures its executor directly.

## Ownership of a closure environment

`environmentEnd` consumes the selected capture bindings and release
policies. When it emits an end implementation, index that method in
`Symbols.environmentEnds`. The binding uses the generated environment
as its release policy. Otherwise it uses plain capture storage. Testing
only whether a capture needs native backing misses user end hooks on
inline records. A borrowed capture does not acquire its owner's duty.

For `Storage.movesOutOfCapture`, the closure can move the entire
occupant out, then put a new value into the same field before return.
A CLR field can hold the vacated storage throughout this interval.
A physical transfer uses `Take()` where the representation requires
it. Only the selected ends consume a live occupant. A move alone
must never schedule a second end for the previous value. The field
persists in the environment across calls. A once closure that consumes
the environment has its own entry protocol.

## Passing a retained field loan

A direct call and its formal read the same input binding. Use
`Storage.escapes` for lifetime and `Storage.addressRequired` for
whole-slot replacement. They answer different questions. A retained
loan to an aggregate needs a location even if only a nested field
changes. A reference returned directly by the CLR can escape from an
`in` or `ref` parameter. A result carrying a loan inside a value needs
a stable address. `Storage.storedLoan` requires that address even for
a function with a value result unrelated to the input. Use `layout/loan.storedInput` for this decision in the declaration,
the call and the public wrapper. Selection and emission both depend
on layout.
A direct scalar call uses a value, `in` or `ref`. Neither
`addressRequired` nor mutability asks for an allocated getter.
Exclude the original inputs copied through `Signature.homes`.
For a loan which is neither a view nor a self-contained read descriptor,
the retaining facts are `storedLoan`, `interfaceLoan`, `captured` and
`suspended`. Sequence activations and a task
with `canSuspend` also keep their inputs across the call boundary.
`Storage.interfaceLoan` names a loan binding supplying the backing of a
borrowed interface delivery. A call scoped to this method can require
the address even when the result contains no loan. For example, in
`outer<S extends Source<string>>(source: S)` calling `first(source)`,
the CLR getter for the concrete receiver cannot capture an `in S`
parameter. Pass its location through the selected formal and forward
that location to the interface. Copying the record would change the
receiver. Do not inspect casts or call sites to select the signature.
An interface delivery asks `storedInput` for the receiver of each
supplier. It gives a retaining supplier the location in the binding,
`target.Place<T>()`, and any other supplier a reference to its data.

Use `layout/loan.retainedLoan` for the lifetime of an existing byref.
Apply it at a formal, a declaration, an operand save and an iteration
item. Keep the existing location through each use. A borrowed range
uses its descriptor and an indexed element uses the original buffer
and evaluated index. A `foreach` variable cannot stand for the element
when a retained byref is required. An owned item still owns its value.

A field retaining a loan captures the address in the containing value.
At any such site forward a descriptor, an existing whole cell or a
typed index directly when possible. Only a captured or suspended
projection with no such representation needs `Loan.Of(() => ref ...)`.
It costs a delegate and a capture object. Evaluate selectors once
before capture and refer to their stable values.
A wrapper converts a kept input into a cell and passes its location,
then writes a mutable cell back through the original CLR parameter.
A separate activation takes the prepared input by its actual name.
It cannot store a CLR by-reference parameter in a field. Use the
stable address for that boundary, including a receiver first used
before the wait. Dedicated sum, callable
and view descriptors keep their own passing rules.

Use `writeStoredLoan` at that input, at an initializer of a borrowed
field and on replacement of its descriptor. Forward an existing
`Loan<T>`. Otherwise use the checked whole backing or reborrow support
with already evaluated selectors. Retain a managed cell or typed
getter to the actual slot. Preserve observation, acquisition and the
single evaluation of the argument. Ordinary reads use `Value` on the
descriptor at a selected `Deref`. A field destination ending at the
field itself receives the descriptor. A destination through the loan
writes the referent. Do not copy an aggregate to retain a reference.

## Retained results of a call

For `new V(id(r.right).parsed)`, the lifetime of `r` alone cannot
distinguish `right` from `left`. A saved base has its own actual result.
`Use.support` with `reborrow = false` proves only lifetime. Selecting a
different projection, invoking `id` again in a getter, or snapshotting a
record would lose identity or repeat effects.

Use the selected result’s `storedLoan` and `interfaceLoan` answers for
the return convention. When either requires the location of a returned
byref, carry it in `Loan<T>`. For example, `at(Loan<F> receiver)` can
return `receiver` directly. A projection returns a descriptor over the
selected location with its already evaluated selectors. The decision
belongs to the entire signature, including each return and each call.
A normal borrowed result that needs only a CLR byref still returns
`ref readonly T` or `ref T`. Existing range, interface and union loan
representations carry their own location.

At a protected call, bind the descriptor by value before completing
the invocation. Pass it directly to a retained consumer or saved loan
binding. A plain read uses its `Value` once. A projected field reads
that same saved descriptor at the base. A permitted CLR export of the
value reads from the descriptor inside the wrapper.

## Nonreturning branches, interface loans and dispatch

In a declaration, conditional, short circuit or coalescing expression,
an operand typed `never` contributes its work and no
value. In that block evaluate the arm once and finish with the CLR
unreachable endpoint if its method has a void signature. Only the
other arm reaches the continuation. Do not use a void invocation as
a C# operand or initialize a local from it. The unreachable exception
is outside the language fault hierarchy.

For a borrowed interface delivery, give `View` the actual typed loan
as its source. A native range already has its own descriptor. Every
other borrow uses the existing stored-loan operation. For a reference
to an owned local, make that local's home a managed cell when an
escaping getter needs a CLR-stable place. Reuse its descriptor from
the declaration through field storage and capture. Plain captures by
value stay plain. A closure borrowing a local consumes this descriptor
directly. A projected borrow uses its selected path from the managed
home. Never synthesize a descriptor name from a slot number.

Emit callable and interface dispatch methods as internal members
of `CompilerServices` and qualify direct calls to them. A method on a generated
struct can therefore call the same dispatch as a module function.

The environment holds only the prepared slots in order. This
removes `CaptureValue` and `capturePlace`. A second operation in
the printer could take a captured owner twice or issue a getter
for a local that the CLR forbids returning by reference.
`stableHome` reserves a managed home only for an owned local
whose address must survive. `writeStoredLoan` is the single
producer for borrowed fields, inputs, deliveries and captures.

## Transient slice inputs

A slice binding without backing, suspension, escape or capture can
use a native `ReadOnlySpan<T>` or `Span<T>` according to the
selected access. The span keeps the fixed array in place. Use
`Slice<T>` at every boundary that needs a managed view. A fixed
array supplies `ReadPart()` for reading and `Part()` for changing
before a range operation. Act on this span, preserving its length
and the requested bounds. A list block and the managed view
already own their range operations. An ordinary array supplies a
view of the same elements. Do not copy an array to adapt a borrow.

## Reference storage at a delivery boundary

A capture's observation belongs to the enclosing routine. Its
representation belongs to the selected nested binding. Compute
that binding's native variable by `bindingSlot`, also used for
the nested declaration. The capture expression and its field
therefore agree for scalar reads, addresses, union loans and
owners. In particular a scalar read with no address requirement
stores the scalar even when the observation is a lend.
`environment` requests each capture in order after selecting
the body. No second collection of operands is required.

Determine eligibility for a stable home while allocating each
binding. Only a declared or synthesized local can receive a
cell at its declaration. Inputs, the receiver and captures
retain the caller's representation. Never turn a native slot
number into a binding reference. Use this same rule for
`UnionLoan` and for a loan of an ordinary value. A fresh
constructor or aggregate with no prior place is itself the
initial value of the loan cell. It is evaluated exactly once.
A getter can project an address within an existing stable home,
but cannot return a reference to `new T()` or to an ordinary
CLR local.

Projecting a member or an element uses the referent of a
`Loan<T>`. Read `Value` once at that boundary when the base
still represents the descriptor, including a selected base with
no separate location. Leave the descriptor itself intact when
replacing a loan field. The native interior carrier also names
its exposed field `Value`.

## Locations visible on cleanup and suspension

A saved invocation result can be ended at invocation completion. Declare
its selected home before executing that completion. A pending return
owned across a native finalizer can be ended by failure of that
finalizer. If the payload carries a duty, reserve its home outside the
protected region, install there before arming its guard and return the
same value. Leave pending control with the CLR. Reuse an existing
outer payload home for a nested native finalizer.

An owned input that must supply a stable address keeps its parameter
name. At body entry initialize a cell from it. Subsequent uses read
the cell, including the end of the input. A captured or suspended
loan stores the original descriptor or a getter over the stable root
and saved coordinates. A copied input uses the actual observation for
its snapshot. A selected independent input in `Signature.homes` travels
as a value before its home is initialized. A read-only iteration value
without an address requirement may likewise provide a snapshot.

## Environments and native callbacks

An ordinary closure reads its environment through the by-value
`Binding context` parameter. Its captured loan fields are stable
descriptors. A nested local function addresses the same field through
`context`. This avoids closing over a CLR reference local and keeps
mutations visible on successive calls. A lexical function has no
separately owned environment. Its selected storage end is empty.

A callback that the CLR invokes with a different signature needs an
adapter at the call site. For a list resize the ordinary readonly
seed goes straight to a matching method. A clone with a retained
receiver requires a stable cell for its readonly seed for the
duration of that invocation. An end hook taking a stable receiver
uses the existing cell or receives the value at its final handoff.
There is no later access to that transferred value in the caller.
For an explicit block end, request the selected element policy
whenever its end delegate is emitted. Atomic words have no CLR end.
