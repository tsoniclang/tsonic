# Operands, construction and delivery

[Writer entry points](../LLD.md#entry-points)

## Entry values, patterns and observations

`Signature.homes` supplies the copies made before the first statement.
Read each input once in list order into its distinct owned home. Apply
the native copy operation for managed owners. Resume with the home.
Only a shared mutable cell or an actual suspended address requiring
backing contributes a field to the execution object. An implicit
executor travels with the invocation and can be captured by the local
async function.

For each pattern part initialize `Part.binding` at `Part.acquire`.
On a successful `PatternCheck` with a delivery, transfer the selected
staged value to the authored binding and apply `delivery.acquire` once.
An omitted delivery binds nothing. A failed bound leaves the staged
owner under its current cleanup.

A read of a tag uses the union expression directly, including when its
place has been lent for this observation. Construct a union view only
at a destination requiring the descriptor from part 3. A tag read never
creates a cell, copies a payload or takes a snapshot.

## Constants and bounds

`Layout.cells` records constant ids at registration. A loan can add a
cell after module demands without rebuilding the set from native data.
A dynamic index uses the saved selector for both check and access. For
an explicit length check, observe `MeasuredLength.base` once through the
evaluated receiver. Store its extent at `MeasuredLength.at` in
`MeasuredLength.binding`. Subsequent range cleanup reads this same
binding. A proved access has no additional length operation.

## Native storage at construction and delivery

`Construct.receiver` supplies the storage type. In an aggregate with no
prefix work, fixed arrays carry the closed extent and lists the installed
count. A product carries field positions and no extent. For an incremental
construction, allocate the closed fixed extent before the first install,
assign by ordinal, and start a growable receiver empty. A spread preserves
its own acquisition point. Zero fill uses the same recursive `zeroArray`
as a constant so each nested row receives independent storage. If the
completed receiver is itself `Use.save`, reuse its declaration. A saved
temporary read of an rvalue owns its native value. Bind a byref only
to an address. A saved local has its own representation on later reads.

When `Use.save` is null, leave a single observation at its point of
use. Thus `total = total + x`, `this.n = n` and `half() + half()`
need no separate save for their operands. The published events still
run at their points. A C# location required for an address, an operand
kept across emitted statements or a result protected by an exception
handler can still require a native local. The writer does not count
uses or look for an intervening effect.

A plain read of a module constant names the constant **value** cell of
the declaration. Its closed layout determines the projection. Use native
list syntax only where the destination can retain that representation.
A slice is a view of live backing. A list with an address, protected
prefix or retained elements keeps that backing for its lifetime.

`writeInto` receives the already selected destination type from the
binding, place, result or enclosing expression. At this boundary
`deliverValue` writes the active arm for a tagged destination. Identity
requires no operation. An absent value has tag zero. A conversion of
an existing union transports only the permitted alternatives. Do not
read a tag on a single concrete type. Evaluate a type-test subject once,
including when the only possible answer is a constant. For `Coalesce`
the absent path evaluates the fallback and its prefixes. The present
path runs `Coalesce.acquire` when supplied, then extracts the payload of
the checked type. A concrete present left
keeps its value and an absent left keeps any effects before the fallback.
`??` is available only on a native nullable representation.

A statement that discards a value must still be legal C#. Print a
discard assignment when the expression cannot be a statement. An
expression returning void in a return position runs before a bare
return and its cleanup. Continue to handle a protected call only once.
A call with read-only arguments can omit the optional `in` modifier.
An actual `ref` remains explicit. A struct method returning an address
in its receiver is a static method with an explicit `ref` or `in`
receiver. The normal CLR escape rules apply at definition and call.
Keep a read receiver's `in` on an address whose lifetime matters.

`Interpolate` is a single `TextCall` with method `Concat`. Each child
supplies an ordered typed part via `Of`, `Character` or `Brain`.
The request for the text formatter belongs to construction of the
call. The test executor used by a public export must itself be public.

On a reachable sequence exit use the projected entry once. Where
`Event.resumesWaiting` holds, execute the completed entry, including
residual ends after resumption. Leave the pending transfer to the CLR.
Other completions retain their selected paths.
For local work on a multi-row event ask `Cleanup.nativeGroups`. Only
one group permits using its representative without a selector. For
different work use the innermost `Waiting.entry` of each original
row at this event. While constructing a finalizer, push its identity
on the active finalizer stack.
The selector applies equally to a nested block, a failed call,
a replacement, a bounds check, a loop exit and the final fallthrough.
A completed departure can enter a second finalizer even if its
own cleanup is empty. Carry its selector before skipping empty work.
The original pending transfer retains its own wait and close chains.
A representative never selects a different waiting context.

At a return, save its evaluated payload before executing the selected
`Install` and `Leave` events in order. The former can arm the guard
that releases this payload if an error in a finalizer replaces the
pending return.
On `resumesWaiting`, emit only local work from the completed entry.
For distinct native groups keep the checked indices in each group.
Match each member by its own `Waiting.entry` at this finalizer.
Construct the finalizer block first, so a selector is declared only if
a group has residual statements after CLR scope protection. At each
actual departure record the corresponding `FinalizeAt.context`
(including later destinations in the supplied continuation). Leave the
reason, payload and native finally execution with the CLR. Select at
the event and run the matching group’s work once. Never choose by
ordinal of a jump, payload type or inferred reason.

`installField` and `installGroup` take `Construct.receiver` itself.
Its binding distinguishes a fixed array backed by a block from a
list backed by the same CLR type. The former writes its initialized
slot. Only the latter appends. `widenValue` forwards the selected
target id into `deliverValue` so explicit and contextual deliveries
share the same arm handling. `Invocation.signature` supplies direct
argument destinations after the receiver. A concrete collection read
provides the requesting slice with live backing.

`Routine.returnsReceiver` records a receiver origin while reading
the signature. A byref result from this origin requires the explicit
receiver convention during member reservation. `Declare.materialized` marks a saved read with no place
so the local owns its storage. The incoming mode remains intact.

The selected Pop returns an optional. `OptionalElement` carries
the actual result type and the element tag or its permitted tags.
Only the present case removes an element. A synchronous explicit
producer request uses `MoveNext(out var item)` and its one delivered
item. Its finally calls `End` even on early departure. A named
cursor retains the independent `advance` and `close` calls.

## Machine and release expressions

`MachineTarget.type` is the selected collection type for Pop. Read
argument zero there for the element. Its call signature can describe
a machine operation without a callable type. Use `OptionalElement`.
There is no separate Pop conversion in the indexed method printer.

A synthetic release policy is keyed by type. Its arm tests have no
potential trap, source site or method index. Retain their hidden
statement lines. Only source expressions register method check sites.
Use the selected whole-type policy for a compound end so the hook
and the owned parts execute once in their selected order, including
when the hook fails. Register that demand while constructing the
body. A solitary hook remains a direct call. Physical-only storage
uses its selected release operation. A managed block and its element
policy share this same rule.

## Selected native operands and destinations

Read `Statement.reachable` before opening a statement and
`Expression.reachable` before selecting a reference or issuing a call.
Omit an unentered handler. Keep a reachable empty handler because
it consumes a failure. If neither catch nor finally can run, write
the body directly. When one arm is unreachable, evaluate the condition
once, retain its effects and write only the remaining arm. Retain
short-circuit and conditional evaluation for two live arms. Use
`ref` on both arms of a conditional returning a place. An activation
with an unentered continuation never requests a missing callee.

`Start.background` transfers the job into the background root with
the selected admission operation. An ordinary start keeps the job
under its current owner. A direct-call-only local function has no
delegate object to save. Its callee read consumes its projected entry but
needs no local declaration. A temporary read of a constructed
value is a value even when shared supplies its future location in
`Use.place`. The deciding location precedes the save. Use
`Expression.place`, `Use.access` and the eventual type of the home.
Materialize a read of a value, bind a ref to a location. A loan in
the source can arrive as a native value. In particular a call returning
a nullable scalar or string by value supplies no CLR address. Apply
the result layout at the call, including saved operands and arms of
a choice. A conditional expression can supply a ref only if its
emitted arms actually form a ref conditional. For a
`SelectOnly` use do not observe the occupant. Print `in` only where
a direct receiver is an address, an explicit parameter needs it
and the result aliases the receiver. Suppress `in` for a Binding
dispatch. Mutable views carry their address in the view itself.

A proof can select a narrower generic instance than the expression
that receives its result. For a single live arm project that arm at the
argument. For a live subset accepted as a lent sum keep its descriptor.
Invoke and protect the selected result in its own representation. Widen
an owned result once on success before assigning the wider destination.

Use the closed signature to choose a destination before writing
arguments. Read-only sum inputs take `UnionLoan`. A typed place
supplies the actual arm, an existing descriptor passes unchanged,
an absent arm gives the empty descriptor. For a transient sum use
the active payload snapshot of [part 3](../03-loans-and-releases.md#4-loans-that-can-be-missing). `CopyValue` materializes a descriptor by
the selected product's `Read`. For a read of an arm use `Read<T>`
on scalar bits and `As<T>` on live backing. An indirect class
uses its typed `Owner.Data<T>()` before a field selection. Both
the saved path and a fresh expression use the same field and arm
operations. Follow a stored loan through `Value` at dereference.

An ordinary function returns into its result type. A task returns
into the closed job payload. Both the ready helper and an async
method return `default` for `Unit`. An offer delivers into the
cursor's element type. Shared expresses `yield*` as a traversal
with an ordinary offer.
The expected destination controls tagging at every delivery.
Identity at the language type level still allows a required
descriptor-to-value materialization.

A stored view is `Slice<T>`. A closed array backing uses its
element and length, a list block supplies `Part()` and an existing
slice passes directly. A collection literal first constructs its
array before conversion to the view. Project from an evaluated
receiver only once. `Split` checks its original bound, keeps one
view and uses `Window(0, at)` and `Window(at)` on that view.
For an array operation supply the element name from the selected
receiver when constructing `CollectionCall`. Apply span operations
only to a native span. A read collection parameter's backing
choice comes from the selected callee's binding.

Verify pending delivery in the native asynchronous reader with a
ready first item, a pending second item and a subsequent exhausted
request. Check the value after resume, the cleared gate and exactly
one source end. Keep the cancellation and failing-end cases.

## Writable selections

`writeUse` passes the access of this operand into `writeExpression`
and `writeProjection`. When selecting an element of an inline array
for mutation, pass the containing place through every enclosing
projection and use the writable span. A read of that same element
uses the readonly span. A copy or computed argument still has its
own mode. A list action receives the selected `Call` so it can read
input zero's mode. For a changing receiver such as `grid[0]` or
`this.items`, bind one `ref` if the receiver needs a name. Do this
at the receiver observation before evaluating subsequent operands.
A named receiver needs no new local. A stored view carries its own
backing. When a getter returns a value, reserve a value home under
the normal save rule.

The `??` with two mutable alternatives selects a place. Keep a
reference to the left operand before testing its tag. Keep the
right operand conditional. A right operand without prefix work
allows the native conditional ref. When it needs a prefix, begin
with a reference to the actual payload and retarget that reference
on the absent path only when that payload address is valid for
both alternatives. For separate payload storage, save the decision,
run the absent prefix under that decision, and bind the selected
place without dereferencing absent storage. Never form a reference
through a missing payload. For ordinary value alternatives, retain
the existing value delivery.

A stored field follows its selected native representation. Use
`fieldStorage` in both the declaration and its client. An aggregate
initializer addresses its receiver in the receiver's native type and
assigns each field in its declared storage, including a cloned loan.
A managed
`Loan<T>` field carries its original location. At initialization
capture the actual backing, at a `ThroughLoan` follow `Value`,
and when forwarding preserve the descriptor. A scalar copy and
a stored view have no separate managed field to follow.

A cast completes its operand handoff once, after forming the converted
value and before the next use. This includes a type refinement that
keeps the native representation and a conversion to an interface.
Preserve the value across any work at that point. A numeric conversion
that can fail takes its failure edge at the same point.

## Numeric delivery and the bounds of an integer

`runtime/numbers/Number.cs` replaces `Read<T>(T)` with
`T Truncate<T>(double value, string? site = null) where T : struct, IBinaryInteger<T>, IMinMaxValue<T>`.
The printer passes the operand once, before the site, converting
a smaller floating value exactly to double. This is solely the
`convertTruncateOrFault` rule in shared `types/domains/domains`.
For integer inputs the shared rule selects integer modulo. Continue
to emit the unchecked target cast for that case.

Compute `n = Math.Truncate(value)`, `lo = double.CreateChecked(T.MinValue)`
and `hi = lo < 0 ? -lo : double.CreateChecked(T.MaxValue) + 1.0`.
Accept exactly `lo <= n && n < hi`. The floating comparison rejects NaN
and either infinity. The lower limit is exact. For unsigned 64 and
128 the conversion of the all-ones maximum rounds to the exclusive
power of two, and adding one leaves that endpoint unchanged.
A signed 64-bit destination therefore excludes 2^63, even when
the source cannot represent the preceding integer. Use
`T.CreateTruncating(n)` only after these comparisons. Otherwise
throw `Fault.At(site, Messages.ConversionRange)`. Keep the normal
path free of a handler. A caller's cleanup entry remains in force.

The runtime probe covers signed and unsigned 8, 16, 32, 64 and
128 bits. Check inclusive lower and exclusive upper limits, the
adjacent representable in-range and out-of-range values after
truncation, negative fractions truncating to zero, NaN and infinities,
and the failure site.

## Split, staged parts and expression prefixes

`Split.begin` with a possible failure tests the saved unsigned cut
against the saved source extent, including the end. Use the checked
fault site and projected failed path before installing either output.
An explicit bounds policy still decides whether a check is needed.
The two windows use the same operands after success. A destructure
with a saved count may stage absent parts. Do not read outside the
source. Use default storage on the absent arm. The named pattern check
or default still executes at its original sequence position.

Emit the completion's prefix in its own block. Only nonempty work
requires an extra hold. A later interpolation prefix cannot precede
an earlier effectful operand. Save earlier values before appending
a competing prefix, keeping a single native expression otherwise.

At a fallible direct call, use `CallSignature.content` and the native
result convention to keep a location when a nonempty catch is needed.
Initialize a local ref to storage in the consuming scope and rebind
it by `ref` to the one successful invocation. The handler rethrows.
No failing path observes the temporary and no copy replaces a returned
mutable location. A call without residual work stays a direct expression.

## Staged elements and replacement inputs

For a checked part of an element pattern the staging slot can
have an absence arm even if the destination cannot. Select the
source element type from the collection. Deliver that type into
the actual `Part.binding` representation only in the in-bounds
arm, leaving the other arm default. Preserve the acquisition and
the order of checks. After the selected bounds check succeeds,
deliver `PatternDelivery.staged` into `PatternDelivery.binding`
using the same type conversion as any other assignment.
For `ReplaceValue` the second input goes into `MachineTarget.type`
before the exchange. A narrowed view of the old value changes
neither the target slot nor the type of its replacement.

## Value representation at an edge

A temporary preserves the representation its consumer requires.
A saved `Slice<T>` that supplies a field keeps its backing even if a
local span would suffice for the immediate read. A read of a narrowed
`UnionLoan` selects the typed payload. A choice between two whole
loans preserves the descriptor until an owning read. A captured loan
of a field already represented by `Loan<T>` forwards that descriptor.
Only an unmodified variable reference can supply a capture by slot
number. A tag, loan or field projection belongs to the captured value.

The checked identity layout uses `Owner.Create<T>()` for construction
and `Data<T>()` for field installation, even when there are no
initializers. A closure environment belongs to `CompilerServices`. A receiver
method can construct it with its internal qualified name.

If an operand never reaches its observation, propagate that operation
through prefixes, spreads and delivery. Do not construct a value at
an unreachable edge. At a store this stops before evaluating any
replacement or installation work. A conditional store still skips
that entire arm on the other branch.
