# C# writer

Use the [common outline and direction of calls](../../../shared/design/hld/writers.md#common-writer-outline).
[Forty shared answers](answers.md) map the published fields to C# choices.
[File inventory and size](inventory.md) covers `src`. The [declarations](../lld/src/emit/body.ts)
give the signatures, with a separate function per [statement](../lld/src/emit/statements/statement.ts)
and [expression](../lld/src/emit/expressions/expression.ts). Use the same names in all four writers.
The numbered chapters own the C# choices. [Fourteen readings](readings.md)
show complete source spans, C# and length charges. Generated output is subject to a
limit of four times each source function, including attributed helpers.

## C# 14 and 15 on .NET 11

Use the SDK default language version. Decisions apply after CLR mapping.

| Feature | Rule and owner |
| --- | --- |
| Union patterns | `emit/types/variant` and `printer/struct` use [§4](02-values.md#4-absence-and-unions). On SDK 11.0.100 the coordinator measured 24 B per numeric short-union payload versus 0 B with typed fields over 20 million iterations. Keep the typed representation for all value arms. |
| Collection expressions and argument lists | `writeConstruct` uses `[.. xs, last]` for reading 8. Supply `with(capacity: n)` only on a growable CLR collection with the matching constructor and a selected fixed count. Arrays and inline arrays have no capacity argument. |
| Labeled break and continue | `writeBreakLoop` and `writeContinueLoop` use the target loop body label when an intervening loop or switch would intercept the exit. Reserve labels after authored names. Emit only referenced labels. |
| Inline arrays, spans, ref fields | `printTypes` retains inline storage for compatible fixed extents. Use first-class span conversions at calls and ref fields in stack-only carriers. Permit a ref struct generic argument only at a matching `allows ref struct` constraint with no escape or suspension. |
| Extensions, `field`, conditional assignment, compound operators | Prefer direct members, auto-properties and an ordinary assignment. Use an extension for a foreign receiver only if it removes a helper, `field` for a custom accessor without a byref home, `?.` only with exactly the same skipped operands, and `op=` only for the selected in-place operation with identical checks. Reading 4 keeps the exchange because both outgoing values have ends. |
| Closed classes | No generated inheritance family needs closing. Source classes supply no such hierarchy. |
| Runtime async | Use the SDK async lowering for native waits with the selected scheduling and cancellation obligations. No compiler-generated frame just to duplicate the CLR continuation. |
| Preview memory safety | Excluded from the SDK default. Reassess when stable. |

## Entry points

The library function `emitCSharp` and the command `CSharp.emit` each
enter `selectProgram` once with the owning assembly. Its `selectExports`
call is the only use of shared `select`. The command imports
`selectName` from `selection/public/exports`. `command/native.local` uses
`selection.selected.facts.demand` for the selected provider identities.
End the module lookup loan before selection. After selection borrow
`assembly.program` and lend it together with
the same selection to `emitProject`. Never call `emitCSharp` to select
again from the command.
Resolve unsupported demands before Supply, link the native ABI and reserve
names by selected identity. A missing required answer withholds the selection.
No target file opens verifier instructions, including for layout, public
signatures, diagnostics, native callback selection or printing.

| Selected definition or request | Owner in `src` | Action |
| --- | --- | --- |
| Synchronous function, static member, driver or entry | `emit/module.emitModule → emit/body.writeBody` | Write `Ordinary` with its exact result and failure contract. The entry wrapper in `project/start` calls the chosen member. |
| Instance method, operator, accessor, implementation of an interface requirement | `writeBody` | Read `signature.receiver`, owner and closed actuals. Use the member or a static helper with an explicit receiver where CLR access requires it. `emit/types/dispatch.dispatch` emits only the selected dispatch. |
| Constructor | `writeBody` for `ConstructorBody` | Bind the supplied receiver and completion. Fields, partial construction and their failure exits follow their own points. |
| Authored end hook or structural copy with a selected definition | `writeBody` | Use its own identity, even for a generated copy. `cleanup/ends.writeEnd` invokes the selected hook or applies structural cleanup. |
| Local function or closure | `writeBody` for the closure number | `writeFunctionValue → emit/types/environment.environment` acquires captures at the expression. The closure definition is written separately from its selected signature. |
| Task, including async closure | `writeBody` for `Task` | `writeWait → suspension/resume.suspend`. Use the selected executor and task convention. |
| Generator or async generator | `writeBody` for `SequenceBody` or `AsyncSequence` | Start lazily. Use `closeUnopened`, `writeOffer`, `resume` and `closePaused` for the matching state. |
| Specialized host forward | `writeCall → expressions/calls.invoke` | Call the reservation for `Forward.number`. `emitModule` schedules that variant independently, even when another body has identical code. |
| Device code, placement or launch | `selection/modules.selectProgram` | [Part 9](09-kernels.md) refuses the reached demand. No substitute host method. |
| External, machine, constant, generated boundary bridge without a selected definition | `selection/links`, `expressions/machine.emitMachine`, `emit/values/constant.constants`, `printer/projection.projections` | Use the linked target, closed instruction, constant record or selected public signature respectively. None supplies a second source of executable bodies. |

## Body and native tree

1. Enumerate reached host instances and closures using `facts.bodies` and
   the selected host numbers in `facts.kernels`. Key the reservation by
   domain and number. `frame/source.selectedBody` calls `selection.body`.
   `reserveModule` writes the native routines while the layout is mutable,
   so every selected binding type is registered before printing CLR types.
   `emitModule` then closes dispatch, environment and end policies.
   Carry the returned owner stamp on all shared references. A private
   C# name or local index cannot stand in for a shared reference.
2. Choose homes in `bindings` order through `body.binding`. Name authored
   parameters, variables, fields and members at declaration with exact
   spelling, including case. Escape keywords with `@`. Allocate helper
   names after reserving user names. Record required physical releases and
   call `body.cleanup(retained)` once. Managed storage alone contributes
   nothing. Keep all semantic ends. Use the same choices for signatures,
   call sites, captures and return paths.
3. `writeStatement` starts at `root` and reads `body.statement`.
   `writeUse` visits each operand at its observation, delegates once to
   `writeExpression` using `body.expression`, then applies the supplied
   save and activation. The parent applies a shared handoff once at
   the named point after its children have succeeded. No child applies
   that handoff independently. Emit a native collection expression for
   a sequence of values or ranges unless an intervening check, transfer
   or fallible end requires incremental installation. Use capacity only
   for a growable list of known extent. Keep a generated traversal index
   in the `for` header. A suspended local needs a separate home only for
   a shared cell or a byref that must be reconstituted after suspension. Nested forms stay in the two dispatch
   files. Events are fields on those rows. `eventAt` addresses the named
   point and `outcomesAt` selects its waiting and closing context. These
   are the five reads. Never use a verifier position as a key.
4. The compile-time `Frame` holds one building `Routine`, its native homes
   and current context. After `Homes` chooses the representations,
   `Source` owns the immutable cleanup projection and lends the closed
   inputs. This lets the writer mutate the routine while reading an
   ordered suffix or residual departure without aliasing its own state.
   The writer chooses the native block before visiting a conditional
   child. `Frame.value` appends an expression and site. A `Child` refers to
   an earlier expression in this routine. `Frame.keep` emits a typed
   declaration at the observation point when separate native statements
   would otherwise move a read or call. Keep a location as a location.
   An expression with observable evaluation has one consumer unless saved.
   A native block owns the ordered indices of its declarations, statements
   and compound children. A `LocalFunction` names an already reserved
   routine placed in that block. A single placement excludes that routine
   from module-level printing. No second body traversal for pretty printing.
5. Record every CLR field needed as a location when constructing native
   references, including nested writes, byrefs and ends. Resolve CLR
   property attributes after the requirements of every routine are known.
   Render native blocks with `printer/control.control` and expressions with
   `printer/code.expression`. Lend the current native routine for child
   indices. No reference to a routine survives a printing call. Use parentheses for the exact precedence and
   association, preserve sites and print authored spelling on every use.
   A printer receives no selected body. A source map never participates
   in choosing control flow.

## Owning structs and CLR receivers

An owning struct has one live occupant until a selected move or an
explicit selected copy. A defensive C# copy is never a legal way to
satisfy a loan. Resolve the receiver when reserving the member from
`Signature.receiver` and its binding mode. Record that choice in the
native routine and use it at each `invoke`, including dispatch and
provider adaptation.

* A generated instance member reached through `in` or `ref readonly`
  must be `readonly` on a struct, including a property getter. Its
  nested reads obey the same rule. Pass an addressable expression with
  explicit `in` and the exact formal type. An implicit conversion or a
  value-returning property can introduce a temporary.
* If direct readonly member syntax cannot represent a read, use a static
  helper with an explicit `in` receiver. Read the actual field, or bind
  `ref readonly var part = ref file.part` and pass `in part`. Calling
  a non-readonly instance member through that alias would still copy it.
  Keep each projected field addressable via `NativeFields.requireField`.
  A provider must support the selected access without changing the
  source rights. Report an incompatible external contract at linkage.
* Use `ref` or the actual writable variable for mutation and disposal.
  For an owning struct requiring a mutable end, use `try/finally` on
  that variable. Never pass a boxed struct, pass a borrowed owner by
  value, copy it into a delegate or mutate a defensive copy. A selected
  move vacates the original duty before reentry. Only a selected copy
  invokes a copy policy and creates another owner.

In [reading 3](readings.md#3-one-file-and-three-calls) both `read` and
`check` consume a readonly loan. `write` receives `ref file` and
`file.close()` acts on that same variable in the finalizer. Only one
occupant acquires an end.

## Shared storage decisions

* Shared answer 10 belongs to `facts.contents`. `hasRestrictedField(type)`
  and `hasExplicitHook(type)` each include owned contents. Use the former
  for inaccessible state and both in `selection/public/ownership.needsHandle`
  alongside native identity and class eligibility. A hidden field is not
  evidence of a hook. No target propagation tables.
* Shared answer 11 belongs to `binding.storage`. `list` is nullable.
  `lengthChange`, `capacity`, `removal`, `readProjection`, `changeProjection`
  and `readInput` belong to the entire selected use. `requiresBacking`
  preserves backing even when the current use is a scalar observation.
  `frame/bindings.listHome` chooses only compatible private forms.
  No traversal of loan groups, reconstructed inputs or target storage analysis.

Each folder has at most 20 immediate children including subfolders. Each
source file has at most 1,050 lines, each function 120 lines and five
inputs. The declaration skeleton describes the destination. The current
implementation changes only after design acceptance.

## C# package boundary

The package declaration in `build/target.d.ts` shares the host's Assembly.
Checking owns the program and its stamp supply together. Selection consumes
that supply through the mutable assembly. Enumeration and provider binding
only inspect its program. An embedding passes the assembly itself to
`emitCSharp` and receives either the project or a located refusal.
The fixture builder includes the shared ownership fixtures' proof authoring
helper in the same test source set. The writer never imports that helper.

## Choices, patterns and whole ranges

* Use C# labels only for a switch whose non-default arms all supply
  `constants` with integral, Boolean or string equality and no separate
  guard. Consume the subject once. Otherwise keep the ordered predicates,
  enter a guard only on a hit and share its body between keys. A miss
  has its own body when provided. Test expressions and guards can themselves
  emit declarations, so each has a conditional evaluation point.
* Save a pattern input once, reuse any selected save and bind `count`
  before taking an element. Field positions on block and view storage
  are element indices. A skipped element joins the supplied `skipped`
  home when present. The tail starts at the rest position. Transfer its
  elements into the selected list representation with independent storage.
* `AppendRange.whole` identifies the whole collection. Pass it directly
  for a native enumerable and expose its read span for a runtime block.
  A supplied range keeps its bounds. Direct collection expressions require
  independent plain items, no install check, no flag changes and no
  partial construction duty. Otherwise use the selected collection's
  incremental acquisition operations.
* Element loops use the selected storage's enumeration view. A borrowed
  slice exposes its read span, a runtime list its live part, and inline
  arrays their occupied span. Indexing and counting follow the same choice.

## Requirements collected during construction

The module owns a single set of requests in `layout/requirements`.
While writing one body, `Frame` owns that set and gives it back on
completion. `Frame.value` records the selected support, lent constant,
owned view or indirect call before consuming the expression. A dispatch
request carries the selected source site and exact type and slot.
`Frame.emit` records handler and fault support. Slot allocation,
constant storage, policy creation and type publication each contribute
their own types. The adapter boundary records conversions when it accepts
suppliers. The runtime file list consumes those answers directly. Only
the printer reads the completed statement and expression arenas.

## Lexical exits and labels

The direct switch reads the subject in its header. With constant labels
there are no key expressions needing an extra observation slot. An empty
key list names the default arm, and `miss` can point to that same body.
Write that body once. A sequence with no native cleanup uses the enclosing
lexical block. Routine-wide distinct names already separate nested bindings.
A transfer reads only the event whose phase is `Leave`. Native `Fault`
crosses a CLR throw boundary, and a catch binds the source `ErrorValue`
using its exception representation. An installation whose supplied plan
is exactly one terminal Install needs only an assignment to the prepared
location, with the published changes at their original points.

`tree/catalog` owns the native feature set produced during construction.
Only `runtime/files` maps that set to support files. This keeps emission
and layout independent of runtime packaging. A projection used as a
writable or returned loan keeps the declaring home's address. The
formal passing mode and physical representation determine the argument
prefix. A read of an interior-mutable record takes `ref` even if the
owner needs no persistent address. The public ownership decision reads
`TypeContents` directly, including transitive hidden fields and hooks.
An invocation carries only its selected method, slot, arguments and
native calling convention. It has no verifier operation number.
A returned or thrown expression is evaluated before its explicit cleanup.
When the CLR itself owns the surrounding finalizer the normal return
expression already has this property. No value copy is needed to compare
borrowed text. Capture an update target only when its selection would
otherwise evaluate a call or another observable operation more than once.

## Acquisitions, transfers and native prefixes

For one unconditional ordered end enter CLR protection at the beginning
of the scope on `OrderedEnd.activeFrom = Enter`, or after the statement
named by the supplied `Point` in this scope. The latter is the
completion of the acquisition. No site or name identifies it.
A failing initializer has acquired nothing. For any scope without
this certified interval, including a conditional move before a jump,
keep the declaration in place. Use each exit's `Entry.start` and
execute exactly its suffix with its snapshot. A null `activeFrom`
does not certify that the entire scope needs a finally. Protect a
fallible explicit suffix with the residual `Entry.onFailure` when
it has work. Propagate the last fault and run only `Entry.success`
on the normal edge.
An explicit departure uses its own native prefix block. If nonempty,
evaluate the result first into a value or ref local, append that prefix
and return or throw the held result. If empty, use the expression directly.
A general plan starting with consecutive Actions emits those Actions in
order until the first branch. Only the remaining branching graph needs
labels. A residual failure with no native work needs no rethrow wrapper.

Use the old observation of an Update at the left operand of the native
operation. A right operand with a statement prefix requires the earlier
observation before that prefix. Use the published saved home whenever
present. The same left-to-right evaluation rule applies to a place whose
selectors have already been saved. An int or uint binary result whose
native type already matches uses `unchecked(a + b)` without another cast.

## CLR suspension storage

When AsyncTask has no required fields, no by-reference input or receiver
and no capture environment, put its native body in a local async function.
The surrounding function creates the runtime Execution and attaches the
returned CLR task. The local function shares that Execution as caller.
An explicit activation instead passes itself. A Job hands the child to
Wait exactly once. The CLR awaiter consumes a ready child immediately
and installs the owner gate only when the child is pending. A native producer request already has its awaitable. No CLR task
scheduler owns language cancellation. A span enumerator cannot survive
a yield or wait. For such a traversal use the supplied stable collection
with a native index and form the short-lived element access per iteration.
Keep foreach on an ordinary stable value traversal.

## Source failures at entry

Raise.located selects the constant site of the exception projection
created at the throw statement. Fault.AtThrow(site) supplies this origin
once on the same language fault. A residual CLR rethrow leaves it intact.
The entry catch writes the message and optional site from the escaping
fault. See [entry and executor](05-tasks-and-threads.md#11-entry).

## Control destinations in the printer

A lexical loop owns two possible target names. A break crossing a switch
or a nested loop uses C# 15 labelled break. A continue crossing a loop
uses labelled continue. Only a transfer to a step or condition prefix
inside a lowered body uses goto, including a local continue that would
otherwise skip the prefix. Use native break and continue in
all other cases. Record the boundary when building the body. An ordinary
block never needs these destinations.

Each outer action of runtime Pending.Step has its own integer case,
including a conditional release with its entire nested arm. The runtime
advances before this action can push more work. Terminate each case and
pop only on the default case. Policy.End uses the same statement printer
without an advance switch. The printer consumes native blocks directly.

## Native signatures and support at construction

Before writing methods, reserve the selected main, library entries,
callable suppliers and interface implementations with explicit receivers
where dispatch requires them. During signature construction choose the
receiver convention from that reservation, native type, executor and
erased signature. The first nonconflicting native instance member keeps
its source name. Another method with the same CLR signature gets an
explicit receiver. Retaining fields or a hook does not force a separate
static method. Native calls and release policies share this decision.
Select each symbol and method attribute against its own header. Validate
unclaimed C names before packaging. A closure's environment and any
consuming flag use the selected capture signature and supplier at creation.

Requirements owns addressable fields across the module. The attribute
selector consults those facts directly. Each accepted adapter registers
its transport features and callback needs at its own link site. Select
executor inputs from the closed callable or requirement and provider
rules there. Build each requested dispatch once, reporting a refusal at
the actual invocation before any provider-only request for the same key.
Preparation of an ordinary root, release policy or environment also
selects its own executor. Only printing traverses finished routines.

The binding writer owns the erased signature key and receiver decision
alongside the slot modifiers. This avoids a dependency back from the body
writer to the module writer. Construct environment release routines with
the corresponding signature, before the first statement. Transfer their
list into the module once. Adapter registration also records the element
types needed for raw layout and the exact load and store directions.
The plain layout builder consumes these requirements even if a type
is needed only by a provider.

### Entry values, patterns and observations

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

### Direct local functions and shared capture storage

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

### Cursor traversal

`Traversal.source.save` is the owned cursor, distinct from the collection.
The selected `Cursor.advance` uses it as the receiver on every request.
Read the optional result once. On absence emit `exhausted` then leave
the loop. Otherwise bind the selected arm with `deliver.access`, apply
`deliver.point` and enter the body. A continue starts at the next
request. Enclose the loop in a finalizer only for an explicit closing
use. A producer's `MoveNext` and `Current` belong to the producer protocol.

### Receiver, visibility and the invoking expression

A constructor writes `ConstructorBody.receiver`. This binding denotes
`this` inside a CLR constructor. It is not a parameter to the constructor.
A static factory initializes the same binding according to its storage
and returns it after normal completion. A constructor invocation uses
the selected CLR signature in either case. Native adapter methods are
internal members of `M0`. Qualify those calls in a generated struct.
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

### Constants and bounds

`Layout.cells` records constant ids at registration. A loan can add a
cell after module demands without rebuilding the set from native data.
A dynamic index uses the saved selector for both check and access. For
an explicit length check, observe `MeasuredLength.base` once through the
evaluated receiver. Store its extent at `MeasuredLength.at` in
`MeasuredLength.binding`. Subsequent range cleanup reads this same
binding. A proved access has no additional length operation.

### Native storage at construction and delivery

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
residual ends after resumption. Leave the pending transfer to the CLR
or its explicit join. Other completions retain their selected paths.
For local work on a multi-row event ask `Cleanup.nativeGroups`. Only
one group permits using its representative without a selector. For
different work use the innermost `Waiting.entry` of each original
row at this event. While constructing a finalizer, keep its identity
on a stack distinct from the stack of joins awaiting control.
The selector applies equally to a nested block, a failed call,
a replacement, a bounds check, a loop exit and the final fallthrough.
A completed departure can enter a second finalizer even if its
own cleanup is empty. Carry its selector before skipping empty work. In either form
the original pending transfer retains its own wait and close chains.
A representative never selects the continuation of an explicit join.

At a return, save its evaluated payload before executing the selected
`Install` and `Leave` events in order. The former can arm the guard
that releases this payload if a finalizer overrides the return.
On `resumesWaiting`, emit only local work from the completed entry.
For distinct native groups keep the checked indices in each group.
Match each member by its own `Waiting.entry` at this finalizer. The
explicit form already has that selector. For the native form construct
the finalizer block first, so a selector is declared only if a group
has residual statements after CLR scope protection. At each actual
departure record the corresponding `FinalizeAt.context` (including
later destinations in the supplied continuation). Leave the reason,
payload and native finally execution with the CLR. Select at the
event and run the matching group’s work once. Never choose by ordinal
of a jump, payload type or inferred reason.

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

### Requests on a selected producer

`Store.previous` is the one saved read of a compound store before
the right operand. Declare its `saved` binding from the selected
place at `old`, enter its projected completion and let the operator call
read that binding. The conditional old-value test is independent.

A synchronous producer eligible for `foreach` supplies the pattern
`Cursor<T>.GetEnumerator() -> Enumerator`. The struct takes the cursor,
`MoveNext() -> bool` calls `MoveNext(out T)`, `Current -> T` delivers
the element, and `Dispose()` ends the registration. Use direct out
delivery for explicit loops. The imported reader and published
enumerator keep their own boundaries.

`AsyncReader` prints the evaluated source's `ReadAsync(flow)`. Use the
same owner as an ordinary wait. Its struct result is the pattern reader
for `await foreach`, or a named reader for explicit requests. On an
explicit iteration place `MoveNextAsync` at the test inside the loop
and close the reader from finally. The named cursor protocol remains
a separate source call. A completed asynchronous dispose has no extra
turn. Its only operation is to end the cursor.

The runtime signatures in `async/Sequence.cs` are

```cs
Cursor<T>.Enumerator GetEnumerator()
Cursor<T>.AsyncReader ReadAsync(Flow owner)
AsyncReader GetAsyncEnumerator()
Request MoveNextAsync()
T Current { get; }
ValueTask DisposeAsync()
Request GetAwaiter()
bool IsCompleted { get; }
bool GetResult()
void OnCompleted(Action continuation)
void UnsafeOnCompleted(Action continuation)
```

`Request` is a struct awaiter. It contains an immediate answer or
the one pending `Advance<T>` gate and a reference to the cursor's
existing registration. Store the current element there until delivery,
then clear it. For a native async iterator use `Step` once. It reads
a ready result directly. For any other source issue one request,
then read immediately if the worker is absent or available. A ready
answer creates no gate. Only a pending move passes to `Advance`.
The gate owns the cursor until delivery or cancellation and registers
the continuation with the parent flow. Its delivered turn restores
the same registration. Closure while outstanding clears the registration
and closes the child first. Exhaustion and request failure consume the
handle. Dispose after either is a no-op. Do not retain the old
`Next(Flow, out Turn<T>)` entry. The synchronous `Next()` still serves
the published reader. No interface conversion of these structs is
required.

### Closing an offer that enters an overriding finalizer

Inspect the closed departure’s `arrival` followed by its ordered
`continuation`. Use the first `FinalizeAt` targeting an active explicit
join of `Protected.leavesFinalizer`. An ordinary inner finally may
precede it. The CLR runs each intervening native finally once as the
jump leaves the protected region. Do not inline those bodies or use
their entry indices for the outer jump. Without an active explicit
join leave the offer on normal disposal. Otherwise disposal alone
would skip the code after the yield. Mark that offer for resumption. The writer records
`Routine.resumeOnClose` if it emits such an offer. It uses the
existing iterator activation even with no unopened duties. With an
empty unopened close it exits immediately on `Interrupted` before
executing any source statement.

The ordinary runtime has one disposal operation in each iterator base.

```cs
// async/Sequence.cs on Iterator<T>
protected virtual void CloseCurrent(IEnumerator<T> active)
// async/AsyncSequence.cs on AsyncIterator<T>
protected virtual void CloseCurrent(IAsyncEnumerator<T> active)
```

The sync default calls `Dispose`. The async default calls `DisposeAsync`
and consumes its completed result. Suspension here is an invariant error.
The existing close paths set `Interrupted`, preserve unopened behavior,
settle any outstanding move first and call this operation at disposal.
There is no additional field or conditional in either ordinary iterator.
Registration is detached before close, so a second close does nothing.

Only a generated activation with `resumeOnClose` declares a private
Boolean and overrides `CloseCurrent`. The writer evaluates the offered
value first. It sets the Boolean immediately before that yield. The
first instruction after it checks `Interrupted`. Normal resumption clears
the Boolean before further source work. On close the override consumes
the Boolean before one move. For sync this is `MoveNext()`. For async
this is `MoveNextAsync()`, whose result must be complete and is read
once. A new item or suspension is an invariant error. Always call
`base.CloseCurrent(active)` in a CLR finally. An ordinary yield inside
the same activation leaves the Boolean clear and goes directly to
disposal. No other activation has an override.

The interrupted branch enters the exact closed cleanup, including
the claim of the delivered item, and jumps to `FinalizeAt.context`
at the existing join. A surviving close ends iteration. A replacement
follows its own destination, including code after a loop when a
finalizer breaks out of it. A fault escapes to the closer through
the existing fault path. No exception is used for a loop jump.

Exercise both iterator kinds before the first item, at a plain
offer and at a protected offer. Check that closing twice has no
additional effect, a throwing finalizer reaches the closer and no
next request runs. In `sequence-regions-at-suspensions`, closing at
one produces `[11, 1]`. Closing at two produces `[11, 1, 12, 2, 99]`.
With an additional native inner finally logging `20 + n` around
`yield n` inside the overriding loop and no token, closing at two
logs `22`, then `12`, then `99` once, in both iterator kinds.

### Machine and release expressions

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

### Selected native operands and destinations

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
Materialize a read of a value, bind a ref to a location. For a
`SelectOnly` use do not observe the occupant. Print `in` only where
a direct receiver is an address, an explicit parameter needs it
and the result aliases the receiver. Suppress `in` for a Binding
dispatch. Mutable views carry their address in the view itself.

Use the closed signature to choose a destination before writing
arguments. Read-only sum inputs take `UnionLoan`. A typed place
supplies the actual arm, an existing descriptor passes unchanged,
an absent arm gives the empty descriptor, a transient value owns
its independent storage. `CopyValue` materializes a descriptor by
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

### Observations, failure and departure

At `Sequence.fallthrough` use the outcome for the actual transfer.
An explicit completion path takes `completed`. An implicit function
exit takes `left`, including the end of a void body with owned
parameters. Consume its cleanup entry before leaving. A plain CLR
method can fall off the end. A ready or suspending task with no
source result returns its unit after that work. A closing cursor
uses `yield break`. `resumesWaiting` always preserves its pending
transfer. An unreachable fallthrough does none of this.

`Use.access` and `Use.mode` answer different questions. A read
argument with `CopyValue` observes its independent value before
passing it. If the C# formal takes `in` and the source names a
place, save the value once so a second argument changing that
place cannot change the first input. A later `Lend` observes the
original place. For a saved read of an owned call result, the
temporary is an independent value even where the body gives it
an address for a subsequent borrow. A `Read` or a projection of
a live place can bind by reference. The signature of a ref-returning
call, rather than a syntactic invocation, supplies its mode.

`Store.previous`, `Store.condition` and `Update` use one prepared
destination. Stabilize an observable selection before reading its
old value and before the right operand. An unchanged local or
direct field chain needs no extra ref. The exact saved coordinate
is also used by the install. A `Lend` capture in an environment
holds the original location. Reuse a shared cell, or bind a typed
getter to a CLR local or the sole supplied reborrow backing with
its selected field and evaluated index. A captured ref local itself
cannot be a lambda capture. Never replace a mutable capture with
a copy. Capturing a moved value does not move it twice.

For a checked bound use the original event's site, comparison and
failure route. `BoundFailure` writes `Fault.At(site, Messages.Bounds)`.
Save a failing check's error before a selected cleanup suffix and
allow that suffix to replace it. Only a language failure is caught
by the source handler. No failed index reaches the store or its right
operand. Skip a proven bound. A `TestOnly` bound runs in test builds. An `AlwaysCheck` bound runs in every build. For a
conversion with the truncate-or-fault rule, translate overflow at the
conversion itself. Evaluate the operand before entering conversion
handling. Preserve any earlier language failure and the selected site.

A sum cast delivers into the cast expression's own closed type first.
The following consumer accepts that exact result. A checked narrowing
selects its declared destination tags. A delivery widening that
result selects the source tags. No intersection of arm sets proves
an additional narrowing. Identity transports the same representation.

### Writable selections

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
`fieldStorage` in both the declaration and its client. A managed
`Loan<T>` field carries its original location. At initialization
capture the actual backing, at a `ThroughLoan` follow `Value`,
and when forwarding preserve the descriptor. A scalar copy and
a stored view have no separate managed field to follow.

### Numeric delivery and the bounds of an integer

`runtime/numbers/Number.cs` replaces `Read<T>(T)` with
`T Truncate<T>(double value, uint site) where T : struct, IBinaryInteger<T>, IMinMaxValue<T>`.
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

### Protected completion and projected entry changes

Read `Protected.after` after normal completion of the native protected
statement. Keep its selected onward work outside both handler and
finalizer. Use the single supplied local answer for a shared operation
in a finalizer. Distinct answers require the active waiting context.
For a projected first entry sample all guards before its changes,
also on a continuation, failure during cleanup or `NoWork`. Read
changes from that entry only. A skipped action does no work.
The enabled action still consumes its own `before` list.
A constructor whose identity uses `Owner` starts with
`Owner.Create<T>()` so its fields address an allocated payload.
An ordinary struct constructor keeps CLR initialization.


### Backing storage, absent arms and admission

A separate record keeps its generated empty CLR constructor as the
single allocator of its storage. A source constructor with inputs
chains to it using `: this()`. A source constructor that would occupy
that same empty signature uses the existing static factory form.
A separate record factory initializes its receiver with `new T()`.
This ensures that the first write through a ref property has a
destination, including in recursive aggregates. Neither case changes
how inline records are passed.

For `UnionLoan` the absent alternative has tag zero and no address.
An observation of this alternative preserves receiver evaluation and
returns the empty representation. It never asks `As<T>()` for an
absent payload. The typed descriptor carries the absence through a
subsequent loan to another optional.

A background statement evaluates its task once before attempting
admission. Only the admission runs inside a catch of `Fault`. The root
ends the work on rejection. Pass the resulting fault once to
`selection.facts.driver.report` with `true` using that method's normal
executor argument. Continue the containing block if reporting returns.
A failure of the report itself escapes, as does rejection of an explicit
`task.background` invocation. Once admitted, the frame owns failures.

### Guard storage in a fresh routine

Reserve flag homes from the projection before emitting any paths.
Emit a region's initial declarations at its `Sequence.enter`, including
re-entry on each loop visit. A region with no lexical declaration has
its initial values in the fresh routine prologue. Preserve these homes
across suspension. No second traversal of the body is needed.

At a named normal completion enter its selected `Path` once. A local
continuation has no such work. A value that precedes the entry must
be evaluated before the entry. Installation in a replacement plan
belongs to that plan. Only the first projected entry owns transfer
changes, including at handoff and after a wait. Keep `before` at the
enabled end itself. A plain start already has the prepared task.
Only a background statement needs a native admission expression.

### Ownership of a closure environment

`environmentEnd` consumes the selected capture bindings and release
policies. When it emits an end implementation, index that method in
`Symbols.environmentEnds`. The binding uses the generated environment
as its release policy. Otherwise it uses plain capture storage. Testing
only whether a capture needs native backing misses user end hooks on
inline records. A borrowed capture does not acquire its owner's duty.

### Passing a retained field loan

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
the retaining facts are `storedLoan`, `interfaceLoan`, `captured`, `suspended`, or
`escapes` into an owned result. Sequence activations and a task
with `canSuspend` also keep their inputs across the call boundary.
`Storage.interfaceLoan` names an input supplying the backing of a
borrowed interface delivery. A call scoped to this method can require
the address even when the result contains no loan. For example, in
`outer<S extends Source<string>>(source: S)` calling `first(source)`,
the CLR getter for the concrete receiver cannot capture an `in S`
parameter. Pass its location through the selected formal and forward
that location to the interface. Copying the record would change the
receiver. Do not inspect casts or call sites to select the signature.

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

### Ordered activation, offers and close

For a region whose ordered ends all have an unconditional
`activeFrom` at `Enter` or after a statement, open each certified
interval there. Group adjacent ends with the same activation. Close
those blocks from inner to outer. Each finally emits only the range
it protects in the supplied order. A move that can skip the action
requires the individual entry, as do missing or conditional intervals.
No ordering of point positions is involved.

For a producer with unopened work use the supplied close block before
any body work and outside protection of the started body. Synchronous
`Iterator.Close` enters `Produce` with `Interrupted` set. Run the
initial ends once and exit with `yield break`. `AsyncIterator.Discard`
checks for an absent iterator before any move. In that existing branch
call `protected virtual void CloseUnopened()`. The default is empty.
Only an activation with initial work overrides it. Render that block
directly against its parameters without a yield, move or user body.
Report any `Fault` to the closer through `Discard`. Reserve `Produce`,
`CloseCurrent`, `CloseUnopened`, `Interrupted` and `__resumeClose` with
the ordinary name allocator before assigning iterator fields.
A started CLR iterator disposes inside the active native finalizers.
In particular an inner source finally precedes the local end and
then the end of the owned input. Preserve an unstarted plain iterator's
lazy entry without a wrapper when it has no such work.

### Calls that end removed contents

Read `Outcomes.replacement` on the call’s invoke event even when
`Invocation.fails` is false. Preserve the same entry, samples and
guard changes as for all replacements. A projected `EndRange` acts
at the call itself. The CLR list operation publishes the shorter
length, releases detached items in reverse order and reports the
last failure. Pass that one expression as `ContentCall` to the
action. Its exception takes `Action.failure` through the ordinary
cleanup writer. Never repeat an end by indexing a shortened list
or reissue the call on its own failure path. A transfer of an item
to the caller such as pop supplies no such action. A direct failure
of the invocation uses the separate `failed` outcome.

### Split, staged parts and expression prefixes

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

### Nonreturning branches, interface loans and dispatch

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
of `M0` and qualify direct calls to them. A method on a generated
struct can therefore call the same dispatch as a module function.

The environment holds only the prepared slots in order. This
removes `CaptureValue` and `capturePlace`. A second operation in
the printer could take a captured owner twice or issue a getter
for a local that the CLR forbids returning by reference.
`stableHome` reserves a managed home only for an owned local
whose address must survive. `writeStoredLoan` is the single
producer for borrowed fields, inputs, deliveries and captures.

### Starting an asynchronous iterator

Both iterator forms create a cursor with `Start()`. The async
variant overrides `Produce` and starts on the first request.
`Execute` belongs to a task. Calling it at iterator creation
would start the body before an element is requested.

### Decisions with only one successor

Read `Use.decision`. When the event has one direct `Outcomes`,
`Impossible` in `yes` or `no` removes just that edge. When
`outcomes` is a list, retain the ordinary native test. Inside a
CLR finalizer its runtime condition handles all incoming reasons.
No context is needed to print the original test. Never select a
waiting chain merely to simplify a condition. Evaluate the test once at
the original point, including every iteration, even if its truth
value is fixed. A branch with an impossible false edge runs its
true arm directly even when no else was written. A loop can use
`while (true)` with the required observation at the test point.
Keep a normal C# condition whenever both outcomes are possible.
A return operand of type `never` ends with the same explicit
unreachable endpoint as a nonreturning conditional arm. There is
no language return or replacement of a pending result there.

### Staged elements and replacement inputs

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

### Transient slice inputs

A slice binding without backing, suspension, escape or capture can
use a native `ReadOnlySpan<T>` or `Span<T>` according to the
selected access. The span keeps the fixed array in place. Use
`Slice<T>` at every boundary that needs a managed view. A fixed
array supplies `ReadPart()` for reading and `Part()` for changing
before a range operation. Act on this span, preserving its length
and the requested bounds. A list block and the managed view
already own their range operations. An ordinary array supplies a
view of the same elements. Do not copy an array to adapt a borrow.

### Reference storage at a delivery boundary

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

### Native iteration, identity and union expressions

The `Scalars` protocol takes one evaluated text, a zero unit
offset and `TryNextScalar(ref offset, out var c)`. The text
operation advances by the width of one scalar. A suspended loop
retains the text and offset. A producer return after its selected
cleanup is `yield break`. Parenthesize an awaited result when it
is the receiver of `ReadAsync` or `Background`.

Use the existing `Binary.pointerIdentity` to choose `Owner.Same`
and its negation. Only ordinary value comparisons use C# equality.

The native type used for a union conversion can occur only in
an expression. Record each such type when constructing the
expression. Submit these requests through `Layout.select` at
`Frame.finish` with all the ordinary binding requests. Layout
already deduplicates them. Never walk the output again. A
conversion from `UnionLoan` reads the selected source payload
before inspecting native fields. The absence arm has a tag and
no payload. Preserve any evaluation of the original expression
and produce the empty representation without accessing `a0`.

### Locations visible on cleanup and suspension

A saved invocation result can be ended at invocation completion. Declare
its selected home before executing that completion. A pending return
owned across a native finalizer can be ended by failure of that
finalizer. If the payload carries a duty, reserve its home outside the
protected region, install there before arming its guard and return the
same value. Leave pending control with the CLR. Share an existing
outer payload home with a nested join.

An owned input that must supply a stable address keeps its parameter
name. At body entry initialize a cell from it. Subsequent uses read
the cell, including the end of the input. A captured or suspended
loan stores the original descriptor or a getter over the stable root
and saved coordinates. A copied input uses the actual observation for
its snapshot. A selected independent input in `Signature.homes` travels
as a value before its home is initialized. A read-only iteration value
without an address requirement may likewise provide a snapshot.

### Checking emitted outcomes

Follow [the shared writer contract](../../../shared/design/hld/writers.md#checking-emitted-outcomes).
A frame starts with the selected body's `emission()`. Its obligations
are independent of visits. A call records replacement in the arm that
performs the range operation, separately from failure. A store does so
at the selected installation. Ordinary lexical edges and propagation
use native disposition only when the CLR performs the transfer without
extra work. Local completion, failure, loop exhaustion, close and
return report the actual group or the supplied resumption index where
their work is emitted. Report an impossible alternative as such.
Never report from a query, preflight scan or group comparison.
Every accepted body passes `check()`. Shared's negative test in
`test/program/control/emission.mjs` omits only the replacement of
a clear. The C# target also runs the ordered failing-end examples
against actual emitted code. A complete mask cannot prove order.

For target dispatch the only input from a link is `Dispatch.callable`.
Its supplier selects a body number or an external key. Use the
published callable type directly without a reverse table of nodes.

The failure boundary belongs to the operation that can fail. For
`consume(move(x), 1 / n)`, an exception from division runs the
`Observe.failed` entry before control reaches the user's handler.
The call has not received `x` yet. A failure from an awaited
operation similarly belongs to `Suspension.point`. The writer
shares one `protectedValue` for these and invocation. It emits a
catch only for residual work outside existing protection.

The wait and its continuations use the same native group. The
awaiter owns cancellation of the child. `Gate.BeginClose` takes the
child of `Wait` before resuming the parent with `Closed`. In this
context `Resumption.outstanding` identifies the whole end that has
already run. Emit no second end for that binding. A projection, a
different local or the enclosing file in reading 14 remains subject to
its selected cleanup. If `closed` at the operation
still has work outside surrounding `finally` blocks, catch the runtime
`Closed` at that await and run the residual transfer. Propagate the
same close unless the transfer fails. Carry such a fault on `Closed`
so a source catch cannot intercept cancellation. An empty transfer
needs no catch. A pause has no separate list of deferred blocks.

A traversal advances inside its test. On a missing item follow
`request.exhausted` even on an asynchronous request, then
`left` at `Traversal.exhausted`. The item is unavailable on this
edge. On success take completion before delivery. A native `foreach`
supplies the test when every outcome is native and the source and
element facts permit it. A guard update on either outcome requires
an explicit advance. A source `break` skips the missing-item path
and meets it at `onBreak`. The corresponding implicit leave of
an ordinary loop is the negative test edge, including for `do`.

### Value representation at an edge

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
initializers. A closure environment belongs to `M0`. A receiver
method can construct it with its internal qualified name.

If an operand never reaches its observation, propagate that operation
through prefixes, spreads and delivery. Do not construct a value at
an unreachable edge. At a store this stops before evaluating any
replacement or installation work. A conditional store still skips
that entire arm on the other branch.

### Offers in protected code

Read `Protected.offers` together with handler and finalizer reachability.
A reachable finalizer containing an offer uses the explicit pending
join, since C# forbids yielding in a finally. A body with no live
handler can yield inside native `try/finally`. A yielding handler
uses a saved `Fault` and executes after the catch. A native finally
still encloses the handler and the body.

Only a yielding body under a live catch needs a local iterator. It
costs one extra iterator object plus any captured local storage.
Protect each `MoveNext` or awaited `MoveNextAsync`, then yield
`Current` outside the catch. Dispose the reader outside the catch
before entering the source handler. A failure on advancement reaches
the handler. A failure from the caller closing the sequence propagates
to that caller. The same rule applies when a pending join must catch
the failure of a yielding protected prefix.

The local iterator's selector starts at zero for early sequence end.
Fallthrough assigns one. An explicit exit to an enclosing loop or join
sets its own code from two upward and ends that reader. After disposal,
a caught fault takes priority. Otherwise resume the chosen exit in the
outer scope. Use the current loop and join depths at the transfer,
without inspecting already generated statements or rediscovering offers.

### Environments and native callbacks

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
