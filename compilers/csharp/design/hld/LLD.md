# C# writer

Use the [common outline and direction of calls](../../../shared/design/hld/writers.md#common-writer-outline).
[Forty shared answers](writer/answers.md) map the published fields to C# choices.
[File inventory and size](writer/inventory.md) covers `src`. The [declarations](../lld/src/emit/body.ts)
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
| Local function or closure | `writeBody` for the closure number | `writeFunctionValue → emit/expressions/expression.environment` acquires captures at the expression. The closure definition is written separately from its selected signature. |
| Task, including async closure | `writeBody` for `Task` | `writeWait → suspension/resume.suspend`. Use the selected executor and task convention. |
| Generator or async generator | `writeBody` for `SequenceBody` or `AsyncSequence` | Start lazily. Use `closeUnopened`, `writeOffer`, `resume` and `closePaused` for the matching state. |
| Specialized host forward | `writeCall → expressions/calls.invoke` | Call the reservation for `Forward.number`. `emitModule` schedules that variant independently, even when another body has identical code. |
| Device code, placement or launch | `selection/modules.selectProgram` | [Part 9](09-kernels.md) refuses the reached demand. No substitute host method. |
| External, machine, constant, generated boundary bridge without a selected definition | `selection/links`, `expressions/machine.emitMachine`, `emit/values/constant.constants`, `printer/projection.projections` | Use the linked target, closed instruction, constant record or selected public signature respectively. None supplies a second source of executable bodies. |

## Recursion and module ownership

The expression, statement and cleanup dispatchers own all recursive
calls in their respective families. This includes type imports in
the module order. Read downwards from the statement writer.

| Owner under `emit` | Recursive work | Native operations outside the recursion |
| --- | --- | --- |
| `statements/statement` | Child statements, nested protection, iteration and branch bodies | `choices` evaluates tests and reserves their joins. `stores` installs pattern parts. `exits` manages pending transfers and handlers. |
| `expressions/expression` | Child uses including coalescing, construction groups and capture values | `calls` completes observations and calls. `places` preserves an evaluated location. `construction` stages groups and installs fields. `types/environment` selects a capture home. |
| `cleanup/entries` | Entering a cleanup, ordered and general routes, actions and their failure paths | `ordered` writes a suffix. `general` owns a prepared content call and successor jumps. `ends` emits a single duty. |

`frame/bindings` chooses a range type without importing the live frame.
`frame/frame` owns stable homes and redirects between joins and readers.
Both suspension and statement exits use those operations. A projection
or cleanup can select a place without invoking an expression or statement
writer. No callback or second dispatcher connects the families.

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
   names after reserving user names. Take the ordered candidates for a binding,
   expression or synthetic role from shared. The C# tree retains alternatives
   for the printer to resolve in the surviving declaration spaces. Try the
   candidates in order before numbering, without inspecting the emitted
   initializer to invent a name. Use the captured operand's candidates for
   capture homes and the collection's for a saved receiver. Expression
   evaluation owns capture order. Environment construction selects the
   method and homes, without calling back into expression evaluation.
   A literal absence needs no evaluation before a completion prefix.
   Emit the completion at its point and let the consuming operation
   select the representation of absence. For a compiler-created declaration
   of the singleton absence type, use the literal itself as the home if
   there is no identity, suspension, capture, conditional lifetime or support.
   Mutability alone cannot change a singleton. Preserve observation, evaluation
   of any replacement, and every completion. Keep named and addressable homes.
   Record required physical releases and
   call `body.cleanup(retained, null)` once. Managed storage alone contributes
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
   Use the fixed C# keyword table at each declaration. Preserve the
   source spelling where valid. Use a verbatim identifier for a reserved
   word and for contextual words only in restricted positions. Reuse that
   decision at every reference. Test the table against the pinned compiler
   outside user builds.
   Use C# break or continue for the nearest compatible target. When
   the transfer needs a jump, keep the source loop label on the target.
   An advance and an exit are distinct destinations. Reserve labels in
   the routine's label namespace independently of value identifiers.
   Resolve shared module paths and type homes once in project emission.
   Pass the printer only the native file paths, C# owners and type homes
   keyed by the numbers already in the native tree.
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
borrowed text. For Text equality compare the lengths first. Empty ranges
are equal. For nonempty ranges the same backing object and start
establish equality. Compare the visible UTF-16 units in every other
equal-length case, including equal text held in different allocations.
Text equality operators, typed equality and object equality use that
one value relation. Hash the same visible range with the ordinal CLR
span hash. A string operand for an operator is compared only by length
and visible units, with null rejected. It is never imported implicitly
and never accepted by object equality.
Capture an update target only when its selection would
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
native type already matches needs no cast. Write `a + b` for Target
and `unchecked(a + b)` for Wrapping. Keep a mixed calculation such
as `wrappingAdd(a, b * c)` in source order. Capture a if necessary,
compute the ordinary product outside the unchecked scope and use its
result once inside. Apply the same separation to calls and casts that
would otherwise include an ordinary integer operation.
In runtime/numbers/Number.cs use normal multiplication in Power and
explicitly unchecked multiplication in WrappingPower. The method choice
belongs to emission. No mode travels with a runtime value.

## CLR suspension storage

Use a local async function when every input to `AsyncTask` passes by
value and the routine has neither a receiver nor a capture environment.
The native input modes already exclude every suspended byref. Keep
the selected storage on the binding. A second list of fields would
repeat that decision. Both sequence forms keep the request mode and
read the single unopened close block from `Routine.unopened`.
A nonsuspending method builds Job directly from its completed CLR task
or stored Fault. The local async form captures a nullable execution.
Pass it by reference to Job.Wait. Create it only for a pending child
or a cursor gate. Evaluate the local function first, then take the
execution and apply the result release policy. With no execution,
the CLR task must already be complete. An explicit activation passes
itself.

A Job holds either that completed task with owner thread and release
policy or the sole execution which owns the outcome. Check the thread
before consuming either. Retire a retained execution before transfer,
clear the source once and preserve the existing discard rule on both
paths. Retaining a completed task never schedules it. Materialize a flow
for background or publication roots when the root needs it.
A Job hands the child to
Wait exactly once. The value awaiter samples child readiness once at
construction. A ready child needs no gate. A pending child keeps one
gate across copies of the awaiter to register, resume or close this
wait. IsCompleted tests for absence of that gate. GetResult propagates
a close before reading the child, otherwise reads its result or fault
directly. A native producer request already has its awaitable. No CLR task
scheduler owns language cancellation. A span enumerator cannot survive
a yield or wait. For such a traversal use the supplied stable collection
with a native index and form the short-lived element access per iteration.
Keep foreach on an ordinary stable value traversal.

## Source failures at entry

Raise.located identifies the exception projection at the throw statement.
The writer omits source locations by default. When it supplies a location,
Fault.AtThrow(site) sets it once on the same language fault. A residual CLR rethrow leaves it intact.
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

Every release traversal begins with no pending fault. Initialize the
fault field explicitly since a program without failing actions never
assigns it. Keep it a field for the reference used by failing actions.

Each outer action of runtime Pending.Step has its own integer case,
including a conditional release with its entire nested arm. The runtime
advances before this action can push more work. Terminate each case and
pop only on the default case. Policy.End uses the same statement printer
without an advance switch. The printer consumes native blocks directly.

## Native signatures and support at construction

When a source name hides a runtime type, import the runtime namespace
as Runtime, or TsonicRuntime when the first name is already visible.
Use a suffix only on collision with both names. Carry the owner of a
runtime call separately from the member syntax until file names and local
scopes are known. Nested calls preserve separate owner nodes. The printer
uses the same lookup for these calls, loan projections, machine operations
and type positions. Provider conversions in each direction use that file's
runtime names, including a loan around a returned handle. Keep the original
type keys for selecting conversions and use the resolved spellings only to
write the operation. Only a real ambiguity requires a longer spelling.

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

## Detailed writer rules

- [Operands, construction and delivery](writer/values.md)
- [Locations, calls and captures](writer/locations.md)
- [Decisions, failure and cleanup](writer/control.md)
- [Iteration and suspension](writer/iteration.md)

## Source forms

Apply the [shared output rules](../../../shared/design/hld/output.md)
to the entire writer. Each decision below uses the checked facts for this
emission. Resolve identifiers before writing C# expressions.

| Rows | Decision and owner |
| --- | --- |
| 1–18, 20, 28–29, 70, 77–80 | Project emission assigns the package and directory components, declaration homes and file classes. Symbols binds uses, including callbacks and the entry, by identity. Group imports by the consuming file. Reserve child namespaces, authored types and authored siblings first. Extend conflicting declarations by the shortest distinguishing source word, then role, then a free ordinal. Use parseFunc and piValue for class-name conflicts and frameModule beside frame/. Qualify the call on ambiguous imports, hiding or overload changes. Emit sorted imports once. Derive a public owner from package, directory and file. Both the manifest and the client consume the resolved owner and member directly. Keep separate implementation and conversion types in distinct scopes. |
| 19, 21–22, 45, 49 | Frame binding chooses the receiver from its location and lifetime. Collect instance methods by the selected receiver before printing its fields and body once. A stable borrowed receiver can use extension syntax when the argument order and selected binding are identical. Keep a factory when an ordinary constructor would lose a partial owner. |
| 23 | Bind a constant to the class of its defining file. Keep first-use materialization separate when effects or dependency order require it. Never run an initializer for an import. |
| 24–27, 62–63 | Layout uses the selected public alias, defining home and declaration order from TypeNames. Index facts by type identity even when spellings coincide. Expand illegal open aliases. Constrain generic bodies only on proven common representation, calls, rights, cleanup and cost. Choose closed dispatch for identity-changing boxing. Selection supplies residual operations. |
| 31–33, 36–40, 75 | Emit a native pattern for disjoint cases. Otherwise use the exact named discriminator and active payload. Reuse a borrowed projection only on the matching stamped decision and taken edge supplied by shared. Invalidation ends reuse. Keep the subject single and each lazy expression on its selected edge. |
| 34–35, 66 | Control reconstructs loops from their test, step, exit and continue edges. A stepped continue executes the step once. Use structured control for outer transfers. Native iteration must preserve first advance and child close. |
| 30, 41–48, 50–52, 56, 65 | Expression emission follows the ordered operands and saved places. Use the shared transfer, loan and capture decisions. Retain the smallest binding needed for use count, ordering, failure, address, lifetime, control join, suspension or cleanup. Check destination before replacement. Inline only equivalent text conversions. |
| 57, 59–60, 64, 67–68 | Control and runtime emission preserve the selected handler and pending outcome through reverse cleanup, including partial fields, temporaries and discarded results. Keep explicit failing and awaited cleanup. Keep a frame for incompatible suspension, cancellation or close. Use the selected thread scope, join, guard and ordered provider. |
| 53–55, 58, 61, 69 | Literal and machine printers preserve bits, width, overflow and encoding. Native adapters perform the selected conversion once, preserving faults without synthesis of source locations. Reject a missing provider. |
| 71–74, 76, 79 | Attach notes to surviving declarations, expressions and members. Project configuration owns intentional policy warnings. Remove generated causes of diagnostics. |
| 49 | Layout selects a value, fixed extent, list, span or durable view from the representation and location proofs. Never copy a reference to manufacture a new identity. |


Validate with colliding declarations, external and local calls, aliases,
type-only modules, confined and retained receivers, and paired observations
of evaluation and failure order. Compare complete regenerations byte for
byte and record departure counts against the same generated compiler.

Layout platform owns the C# spelling table. Command and direct API
emission carry one styleNames value to shapes, routines and public
selection. Apply shared word conversion to authored identifiers before
C# escaping and scope allocation. Keep CLR bindings, runtime messages,
data keys and source paths outside this conversion. Read import aliases
from Program at the importing module. Sort using directives with the
native string comparison. Use the C# compiler with nullable flow enabled
for the complete generated compiler.


For rules 4 and 11, public selection compares authored spellings in
the final owner before applying the enclosing-type suffix. Report
both source names at the second declaration when styling joins them.
Reserve every unaffected public member before allocating a generated
suffix. Never diagnose the suffix as an authored conflict. Resolve file
hosts after collecting sibling directories, types and unchanged stems.
Use the nearest unused parent word to distinguish a reserved Module host.

Rules 6, 14 and 15 keep the author's declarations independent of runtime
versions. No runtime type list participates in layout or file allocation.
Resolve a conflicting runtime type at its use, qualifying that reference
inside a scope that can see the authored declaration.

For rules 12–15 and 25 the module's imports record type demands by
the selected product key. Project emission queries Program.importName
for each distinct imported product and reserves the local declarations
first. Prefer the explicit rename. Use the closest source component for a
type hidden by a child namespace. Keep one alias per imported product.
An alias is local to type uses, including fields and calls to constructors.
Never change the layout key, provider symbol or exported type.
Place using directives inside the namespace. Qualify the root only if a
nearer declaration can capture it.

For rules 4–6, 10, 11 and 18 a closed public type first uses its
selected public name. In a collision prefer the shared closed argument
words. Only use the declaring file for names still equal in the same
namespace. A public field keeps its authored spelling after applying
the style unless its enclosing product has that name. Reserve all
other field names before adding Value. Diagnose a styled collision
between two authored fields before considering synthetic suffixes.

For rules 44–47 use the selected binding's lendInitial only for the
local at its declaration. Prefer the existing in variable and ref readonly
declaration when the source is an addressable CLR place. Keep the implicit
copy for a property, conversion, temporary save, backed home or expression
without a durable address. Preserve each selected initializer event, save,
formal input, transfer and end. A final read is insufficient.

A selected comment group carries its paragraph break independently of its
remarks. Put that break before the first surviving statement and its
leading remarks, only between statements in the same block. Keep the
trailing remarks on the final statement of the expansion. Erased groups
produce no output.

Carry the shared permission on Declare through final field selection.
Resolve it once against the native tree, after attributes and storage have
chosen fields, properties and cells. A field chain rooted in an ordinary
variable can supply its address. A conditional needs two such addresses
of the same representation and one evaluation of its condition. Keep the
original expression for any other case. Never infer a loan from syntax.

Keep runtime imports at file scope and program imports in the generated
namespace. A product visible beside a file host of the same name needs
an explicit type alias in their common support scope. A call to the host
keeps its qualified owner. User source files use the same precedence and
consider the hosts of the namespaces they actually import. The runtime
has no reserved-name list. Qualify a hidden runtime type at the use.

Storage operations belong to the native representation. A selected method
whose CLR declaration would collide with one has the same explicit
receiver convention as another erased signature collision. Preserve the
source name, receiver mode, argument order and statically selected method.

For rule 62 the selected Definitions partition is the only proof that
different applications can share code. Refine it with native storage and
passing requirements before resolving C# member names. Check every
selected body and layout, even when a single declaration prints for the
group. Use the first representative's native name at every use. Render a
type parameter only from a declaration and position in the open origin.
In particular, two parameters instantiated at the same closed type need
distinct names, and a fixed argument with that type stays fixed. Record
the selected call site on an invocation so an open caller can supply its
own type parameters at a nested call. Separate a shape whose open spelling
cannot represent its C# storage, policy, constraints or member signature.

When emitting an instance member, include the fields and method group
names of the declaring type in simple-name lookup. A matching member
hides an imported static method even with a different argument count.
Use the static method's full owner in that case.

For nominal definitions plan the common name before selecting physical
types. Keep the constructed spelling at every closed use. Give an inline
product a common declaration only when its field origins, storage,
placement and whole constructor group agree. Check the receiver owner and
all constructor inputs by binder. Emit the constructor under the bare
declaration name and give the struct its parameter list. A constructor
of a different application still creates that closed application. A
product with a different native member surface must be split before
allocating any name. Keep the physical layout entry for each demand.

For local names plan the C# declaration spaces of the emitted control
tree. Assign the parent space before its children. A sibling branch can
reuse a name. A declaration and all its descendants cannot. Keep switch
sections in the shared switch space unless they have explicit braces.
Reserve authored names and backed or captured homes first. Try all words
supplied by the selected binding, then the physical field supplying a
read. Number only unresolved conflicts, starting with the second use.
Use the union of visible spellings when checking static name lookup.

For ordered choices the rejected test alone owns its continuation label.
Keep the block for a case-local declaration or lifetime. A sequence of
ordinary expressions, assignments or exits can occupy the containing
search block. A departing arm has no fall-through jump. Only a selected
edge to the fallback or normal continuation introduces its label.

A declaration space owns just its local names. Check its parent chain
when claiming a candidate, with the reserved input names at the root.
Empty branches need no copies of enclosing name sets.

For a read on a proven branch, bind the selected payload at its first
consumer. Index the binding by the exact decision and its outcome, the
emitted subject slot and the concrete arm. The declaration must dominate
the next use in the native block tree. An inline field or a loan's typed
address gives a ref readonly local. A scalar read out of a descriptor
gives the scalar itself. Keep the first extraction inside the selected
block, including the surviving path after a return. Never reuse a stamp
for a move, a write, a save or a retained address. The shared proof is
required on each read. Lazy expression operands keep their own extent.

Absence has no payload address. A selected read save of a constructed
absent value without identity, backing, suspension or cleanup can carry
the constant representation directly. A descriptor consumer uses the
zero descriptor. A save required for cleanup stays declared even when the
original type proves absence. Evaluate the producer before this choice.

Methods written inside a product use the product's file for imports,
aliases and static-name lookup. Select that file when assigning the
output homes, before collecting names. Free routines and extensions
retain the file of the declaration. Include static types introduced by
a namespace import in CLR lookup, also when no static member of that
type is called. Physical cell fields use the same type spelling as
ordinary fields. An import of a generic declaration under its original
name is not a rename of each of its closed applications. Retain the
argument words on each closed product. Take the local word and the
explicit rename decision together from the shared import query. C#
spelling and escaping follow that decision.

A lexical routine follows the method that encloses it, recursively.
When an instance member moves into its product file, follow its local
function declarations and collect their imports in that file as well.

Namespace lookup for program imports includes sibling namespaces of
the emitted runtime and native libraries. Reserve their roots under
Tsonic as well as those declared by the program. Qualify a directive
from the global namespace when a nearer sibling would capture it.

For a nominal field declared as a growable array of a type parameter,
bind the element at its declaration position and bind its Items policy
at the same position. The Items constraint belongs on the declaring
struct or method. Close the pair from the element layout after allocating
all aggregate names. Keep each distinct shared layout and routine group.
Neither the selected payload's closed name nor the release method's name
is evidence for sharing. A field that holds its element directly still
requires a uniform field representation, including its cleanup.

Use the open binding of an array initializer receiver for both its local
and its factory. A saved projection uses the expression origin at the
point where its value was produced. An open use of a nominal application
has to resolve to the same generic family as the closed occurrence.
Carry the open type on the typed tree until the native refinement has
selected a representative. Use the constructed type for closed consumers
and the open self type inside the declaration. Import each nominal type
in the arguments as well as the outer declaration.

When a shared routine owns an open element, a selected taking read must
clear exactly the transferred place. In C# a type parameter cannot
invoke the concrete product's Take method. Use a typed local function
that reads and clears a ref argument at that same evaluation point,
only in a representative with such a transfer. The value-type constraint
comes from the closed element representation. A fixed binding that
happens to have the same closed type keeps its own storage operations.

Within a shared layout group partition candidates by their complete
selected constructor group, including the absence of a constructor.
Split a member surface with unsupported storage off on its own. A split
must not disable sharing among the remaining compatible applications.

Partition a routine group by its native signature before choosing the
member. A scalar read returns by value. A place returned by reference
keeps the selected ref or ref readonly result. Distinguish these keys
from a retained loan descriptor and from an erased union loan. Require
matching parameter modes, open result and storage operations. Propagate
each split to callers through Definitions.refine.

Only a nominal occurrence of the matching declaration can introduce
its product parameters. An open variable bound to a closed product is
still a variable. Inspect type arguments only on the open applications
handled by the C# plan. Leave other open forms to their own layouts.

Give the physical tag of each selected union arm one uint constant in
UnionTag in the generated program namespace. Derive its name from the
arm's allocated payload name, reserve Absent for zero and disambiguate
before printing uses. Retain the shared arm identity and the CLR storage
width, including conversions between unions. Use those constants for
tests, selections and construction. Other discriminants, such as method
slots of a binding, belong to their own representation.

A lexical finalizer may implement an uninterrupted suffix of the
selected ordered cleanup. Record the first entry it covers for each
active scope. At a departure emit the selected prefix up to that index,
then let the CLR unwind the suffix. After each acquisition the suffix
grows toward the front. Its start is Enter or the exact completion point
of the declaring statement, including the phase. Stop at the first
unproved lifetime. An inactive, conditional or differently phased end
stays explicit. Preserve the original behavior for failing ends and
for any successor requiring explicit work after a deferred end.

For file lookup collect the declarations in each namespace once. A
namespace import exposes its types and static classes, even those that
the file does not mention. It does not import child namespaces. Include
the implicit generated namespace. Use those names and the enclosing
namespace chain when shortening any runtime type or static import.
Keep type operands of projection and materialization separate from the
operation until the printer selects the file spelling. A type used as
the receiver of a static method must also survive expression lookup.

A constant used as the root of a retained descriptor needs one stable
address. Choose a static readonly cell as the declaration itself. Read
its field for ordinary uses and lend that same cell for retained uses.
Never take a writable reference to a readonly field or make a second
home for a loan. Plain constants retain their ordinary representation.

Follow emitted block edges for local declaration spaces. A condition
expanded into a loop shares the loop body scope, regardless of where
its instructions were assembled. A static factory outside a generic
product has no enclosing product parameters and uses closed inputs.

A confined projection can supply a ref local. When a subsequent
projection must instead escape through a descriptor, select the owner's
loan at the original declaration. Keep the index and owner evaluations
there. A static projection consumes that descriptor, never the ref
local itself. Do this only for a declaration whose direct projection
has a stable origin. Never replay a call to recover an address.

Conditional homes and guard bits are requested by the selected cleanup
plan. Materialize only the ones that the native control flow uses.
Reserve a conditional home when an emitted binding, read or capture
needs it. Count guard samples, conditions and exceptions to a change
as reads. A change itself is a write. Omit initialization and literal
writes to a guard with no remaining read. This decision is confined
to writer-owned booleans. It never removes user computations, cleanup
edges or ends. Preserve the continue position when omitting a write.

### Retained block elements

A storage block's read or edit selects a place just as an indexed
projection does. Keep the CLR ref for a confined selection. When a
field of that element escapes, select the block and the index once at
the original declaration and keep the resulting indexed loan there.
A whole retained element uses the same operation. Project the field
from that loan. No closure may capture the intermediate CLR ref.

### Constructor exits

A constructor written as a static factory returns its initialized
receiver on every successful exit. Preserve explicit exits, including
a final bare return, after the selected cleanup. Supply a fallthrough
return only when the body can fall through. An instance constructor
keeps the native bare return form. A failing exit never returns a value.

### Physical releases after a transfer

A direct routine may express a selected sequence of physical releases
with nested CLR finalizers. Shared still owns the obligations and the
transfer decisions. A finalizer starts after a direct initialized local
declaration. Each chain must be a subsequence of reverse acquisition
order. Keep every residual entry and its continuation in that order.
Use the original release and its site once at the end of the interval.

A gap in such a chain is admissible only for the very same local home
whose CLR representation is cleared by taking it. The writer emits a
Take on the stored place, leaving default there. A later installation
reuses the same home. A default dynamic list has zero live elements,
a default union has no active arm, and a default separate record has
no storage. A generated inline record qualifies only when the stored
parts visited by its End qualify recursively. Null cells are skipped.
Prove this from the selected layout. Require no language duty and no
user hook on the owner. No general property of default(T) is assumed.

Leave partial places, arbitrary resources, captures, stored addresses,
suspension, guards, installs, selector changes, user hooks, failing
ends and chains with an unprotected successor on their existing paths.
Do not derive permissions from a method name or from printed code.

### Immediate C# bindings

For a protected value call, let the immediately receiving declaration
be its uninitialized destination before the try. Keep the call in the
try and preserve its handler and source site. The declaration has to
consume the exact private result expression. No intervening operation,
conversion, capture, conditional home, backing or ref binding qualifies.
Keep the separate result otherwise.

A call can read a constant or an immutable scalar or borrow in its
existing place. Omit a compiler-only argument save only when the read
is immediate, the representation agrees, and the save has no other
role as a home, selector, address, retained loan or cleanup operand.
A mutable snapshot, transfer, explicit copy, conversion, capture or
repeated effect keeps its own evaluation.

### Named release operations

The closed type owns the spelling of its release policy and its
pending action. Derive a single distinct stem from the shared name
of that closed type, before constructing any container or closing
any generic product. Use Release followed by the stem for a whole
end and Unwind followed by the same stem for its resumable action.
The action can run inside its own policy. Keep their roles distinct.
A hook, executor, collected failure, recursive group and physical End
keep exactly their existing order. A type row number remains a key
inside the writer only. Carry the stem with the emitted routines so
that all signatures, clients and delegates use that same decision.

Use the imported simple runtime type where unambiguous. A module that
needs a runtime type hidden by another declaration can give the runtime
namespace a short alias. Reserve it in that module's import scope, after
resolving authored names. Keep the full path if a lexical declaration
also hides the alias. Resolve each type independently inside a generic
argument list, before writing C#.

### One protected interval for consecutive inert releases

Group an uninterrupted run of infallible, unguarded physical releases
of direct homes in a single source scope. Start the interval after
the first successful initialization. Declare each later home with
default immediately before that try and assign to it at the original
initialization point. A failure or early exit before its acquisition
can then visit only its proved inert default state. Never move an
initializer, mark a home live in shared, or change the saved value of
a return. End the group in the selected reverse order in one finally.
Do not group across a residual entry, an observed or failing end, a
borrowed place, a capture, an address, or another lexical scope.

### Constructor selection and native signature collisions

Member selection proves a single constructor body for each admitted
generic product family. A second application with the same closed CLR
owner and erased constructor signature refers to that same member.
Keep its constructed type at the call site. Emit the body once. Preserve
a separate receiver factory where the member cannot be represented,
including a collision outside that proved family. Such a factory has
no enclosing type parameters. Refine its routine key independently.
An admitted product constructor already uses the product's type and
item parameters and does not enter free routine specialization.

### Absent values and zero storage

An absence literal has neither a payload nor an effect. A synthetic
non-addressable local that exists only to supply this literal to an
immediate optional argument or store does not need a home. Preserve
named locals, mutable and captured homes, retained loans and all
observable operations. For a union constructed with its absent case,
name that case Absent on the value type. It returns the zero union.
Only declare the case when used. Project a payload only on a branch
where its tag establishes presence.

Keep the fields of a separately stored record in one value layout.
Give it a single standard CLR StrongBox, allocated when the record is
constructed. Each ref projection names a field of the box's value.
A zero record still has no box. Zeroed storage before a field's first
write is not a constructed non-null reference. The ref projection,
take and end protocols are unchanged.

When no arm can be copied, the tag and the reference to a separate
payload need only value access. They may be auto-properties with a
readonly getter. Inline payloads remain addressable fields. For a
record with no constructor or aggregate creation, an unaddressed
scalar, managed handle or inline product with no storage obligation can be an auto-property. Keep explicit field requests,
interop layouts, packed fields, ABI attributes, addressed storage,
reference cells, parameters of an open layout and owners intact.

The unit for foreign scalar declarations contains only the standard
generated header and the exact checked declarations. Those signatures
use intrinsic scalar spellings. They need no product or support imports.
The unit verifier must reject added directives and nullable warning
suppression. Derive a release stem for a structural union from its
alternatives, using the same bounded carrier rule as its storage.

### Operand projections

A printer receiving a known literal, aggregate or reference prints the
projected value through the renderer of that case. Operand dispatch and
expression dispatch use the same renderers. A release already carries a
reference. It takes the same reference renderer directly. Never assemble
a second union to test a case already established by the caller. A call
argument is read once as its whole operand unless a selected place mode
requires a retained reference.
