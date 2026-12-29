# JavaScript compiler low-level design

The [common outline](https://github.com/tsoniclang/tsonic/blob/9befefcc987f39861d2527aa9e301b850a92c8f4/compilers/shared/design/hld/writers.md#common-writer-outline) fixes the names. The [file inventory and size](inventory.md) compares the implementation with the proposed tree. The [skeleton](../lld/) is the declaration surface of that tree. The body contract is [shared typed bodies](../../../shared/design/hld/bodies.md), including the [host and launch answers](https://github.com/tsoniclang/tsonic/blob/872e5e5a864581a22d1e518e384a54e0218b6708/compilers/shared/design/lld/program/targets/control/bodies.ts) at `872e5e5a86` and the common outline at `9befefcc98`.

## Selection and layout

1. The driver passes a mutable assembly to `prepareJavaScript`. Only shared selection consumes project stamps. A selection error ends preparation at its supplied location. On success the request keeps its selection and borrows the checked program. Use this pair for names, adapters, declarations, startup, manifest and body output.
2. Resolve selected identities through the original program and `selection.facts`. Resolve each native export once at its declared ABI. The five-input limit changes the compiler caller from six positional arguments to `linkFunction(options, id, form, libraryExport(specifier, access, name))`. The descriptor is the existing LibraryExport. Validate access when constructing it, then validate the form and arity at binding. Move the command, build caller and fixtures together. No second accepted shape.
3. Native layout uses types, field positions, selected contents, external exposure, the binding’s storage, suppliers and loan facts. Use private JS classes only where ordinary construction, all admitted copies, deliveries and calling conventions preserve the required representation. Otherwise use plain values and free functions. Keep field names and key companions collision free. A missing optional optimization permits ordinary copying. A missing required program fact prevents emission.
4. Schedule each selected definition by domain and number. A closure has its own signature, bindings and body. Its creation expression visits only the named captures. Validate the requested device capability before emission. JavaScript has no device code generator. Never substitute host semantics for a device access.

## Every executable definition

`emit/module.emitModule` owns module assembly. `emit/body.writeBody` is the sole entry for a program body. Its Source holds the body selected by number and domain, its layout and a single cleanup projection. Every row below uses the same binding, statement, expression, event and cleanup reads. There is no path from the CLI, provider, printer or helper generation to a different program reader.

| Definition | Writer and placement |
| --- | --- |
| Function | `emitModule → writeBody` fills a FunctionItem for the selected host number. |
| Method | `emitModule → writeBody` fills a declared Method or the equivalent free function with its receiver. |
| Constructor | `emitModule → writeBody` uses ConstructorBody.receiver for the private class maker or plain-data function. |
| Closure | `writeFunctionValue → closure` records the capture expressions. `emitModule → writeBody` fills its reserved Arrow or Anonymous once, with its own stamp and signature. |
| Generator | `emitModule → writeBody` writes SequenceBody or AsyncSequence, `writeOffer` writes each suspension and `closeUnopened` handles actual initial duties. |
| Async function | `emitModule → writeBody` writes Task using `writeWait` and `resume` at the selected points. |
| Kernel and device helpers | `selection/failure.checkDevice` refuses required device emission with JS_PROVIDER at its first demand site before module output. Host variants use `writeBody`. [Part 6](06-libraries.md#kernels) covers unavailable devices without a CPU fallback. |
| Class hook | `emitModule → writeBody` writes the selected method or free function even if `writeEnd` is its only caller. |
| Module constant with code | `emitModule → writeBody` writes the selected executable initializer or referenced routine. `writeConstant` writes the resulting constant binding and pure data from constant rows only. |
| Generated copy | `emitModule → writeBody` writes the made instance. `copied` handles native representation copies and calls the selected routine when required. |
| Adapter with a program body | `emitModule → writeBody` writes its selected body. `writeHelpers` emits only target ABI glue and references that binding. |

### Identity and depth

Use `Facts.bodies.instance` or `closure` for an ordinary host. Use `Facts.kernels.hostNumber` for each selected host environment. `Expression.kernel` selects `Forward.number` on a helper or function value and `Submissions.launches` by formal on a submitting call. A null position is ordinary. Keep each concrete host binding distinct in OutputModule.functions, private links and emission. Reserve each ES binding before its callees so recursion reuses the binding. A closed declaration alone cannot identify all of its host variants. The public entry keeps its published id.

Use `Facts.kernels.deviceNumber` for a selected launch and `Invocation.device` for a direct device call. A device capture is fixed by `body.binding(body.signature.captures[i]).supplier`. JavaScript needs no device environment or body scan to omit device-only code. Evaluate actual host captures and arguments before supplying the unavailable kernel handle. A raw device operation required on the host is a located refusal.

### Native closure placement

At a lexical creation, evaluate captures left to right. Record references to the exact native homes or saved snapshots and their companion keys in capture order. Reserve one native expression at the creation mark. `Link` keeps that expression, the selected closure number, enclosing depth and native capture coordinates until `emitModule` takes the request. This record contains no source children or control decisions. For a referenced named function use its ordinary ES binding directly.

Store one native value or location per capture. A loan keeps its original coordinates. An owned capture with changing contents gets a private binding or cell as required by its selected storage. Build the visible owned ends in reverse signature order with the ordinary release chain and its recursive work list. Only such an environment needs a release method. A consuming body with these duties clears the pending right before its first action. Read the closure definition's own callable type here, even after conversion to another type at delivery. A reserved expression can be named or passed by its identity before completion. It is never a stable value, and reading the row contents must wait until completion.

For each request `writeBody` starts with the inherited depth and maps the new signature's capture positions to those native coordinates. Fill the reserved expression once. Nested requests use the same ordering. A loop executing that expression creates a new environment each time. The native expression must be complete before reading or printing it. A missing or twice-filled expression is an internal writer error. Neither a callback into statements from an expression nor another pass over the parent is needed.

## Entering a body

`emit/body.writeBody` takes a mutable Link and a read-only Source. At module entry use number and domain once to select the body. Pass its projected cleanup into the same Source. This keeps entry and region reads independent of mutations to the native frame. Use its stamp for all local references. A position in a different family or body never denotes this binding or site.

* Choose Homes from `SelectedBody.bindings` in order. Give each parameter, capture, local, generated save, error and implicit input its JS representation. Reserve only native names and locations here. Declare a local at the declaring child and enter its guard state at the supplied scope. Verification-only storage creates no JS declaration.
* Pass the actual retained storage to `body.cleanup` once. For JS the set is empty because the engine reclaims physical storage. A class hook, end of a held offer, lost result, unlock or weak expiry can still be observable. Keep its work and origin.
* Visit the root sequence once. Check block depth at entry during that visit. Count the root as one and siblings at one level. Keep a long alternative list iterative. Report JS_LIMIT at the opening site beyond the supported depth of 384. Restore the enclosing source mark and context on exit.
* Keep the statement family in one file and the expression family in another. Use a local explicit stack of unfinished native operands for long left spines. It records the actual parent, next child and native fragments. No stack entry survives into emitted JavaScript. No replay or reconstruction of a selected child is allowed.
* End the native routine in its chosen synchronous, async or producer form. Only after a successful module finish may the caller publish text and maps. Preserve each originating package, module and half-open source range, including a generated operation from a different file.

## Evaluation and representation

A `Stored` value carries a direct expression or a native base and key. An `Address` can also identify a fixed member for dot syntax. The use chooses the access. Compute any required selector and bound once in the specified order. With SelectOnly prepare the destination and do not load it. A saved key survives later calls that reuse the trailing key array. Emit the observation into its supplied home before any subsequent statement that could move it. If a native expression cannot include a later child's preparation, bind earlier outstanding native operands in order before appending that preparation. Do not lift a prefix out of an arm, loop test or right side of a shortcut.

Binding.storage.list is the only permission for private list specialization. Test the required lengthChange, capacity, removal, readProjection, changeProjection and readInput bits there. Null uses the ordinary ABI and says nothing about fixed length. Respect storage.requiresBacking even when a read could otherwise travel directly. Use the owned contents predicates hasRestrictedField and hasExplicitHook when deciding which native objects can be shared or exposed. There is no target storage pass.

Use JS reference identity only for its certified representation. A replaceable location uses base and key. A stable object input may use the object itself when its calling convention permits. An addressable local uses one cell shared by closures and all aliases. A scalar read loan may use its value when stable and address and escape are both unnecessary. On a returned or identity-sensitive loan keep the backing and coordinates. The native key convention does not change a read into ownership.

For a call, evaluate the explicit callee, receiver and inputs in order. The ordered native inputs keep these positions, omitting only absent children. Prepare each selected conversion on its own edge. Transfer only at the supplied handoff, then invoke with the prescribed result key and executor convention. A failed argument follows that argument's departure. The callee owns transferred values even on a failed invocation. For `Invocation.suppliers` distinguish a proved empty set from unresolved information. Match each callback to its own formal and preserve independent call and release executor needs.

Keep each call operand in native argument order while it can remain an expression. A plain callee name in a call such as `add(7)` is read by JS before the arguments even when the name is mutable. Before placing a later child's prefix statements, materialize the earlier outstanding operands from left to right. Do the same before a handoff with changes or an invocation with its own failure handler. A dispatch receiver used twice, a property used as a standalone function, machine operands and substituted kernel launches require prepared values. No argument failure may enter an invocation-only handler. This happens while writing the call, before building its invocation.

Dispatch `ReplaceValue` before interpreting any carrier. It is an exchange even if the value itself is a carrier. Its first prepared input holds the checked location, its second the complete replacement. After both evaluations read the old occupant once, store the prepared value immediately and return the old owner. An exchange has no old-value end.

For construction keep a single receiver. Use literals when acquisitions, marks, checks and failure work stay at the right instants. A field group binds one source, then the writer visits each selected initializer once. An array range reads `Event.giveTo` at its own install. Require identity with the enclosing store, private native storage and the supplied active arm before extending the original at replacement. Until then keep the old list intact, prepare only the authorized suffix and retain its failure work. With no permission use the specified copy. A zero Fill has no operands and creates independent mutable elements.

For open patterns keep every PatternCheck in sequence. Check the selected index against its one evaluated limit. A check after a default stays after that default. Use a native array pattern only for dense direct bindings with identical iteration, rest, absence and end behavior. Otherwise use the saved subject and explicit selected extractions. A hole cannot manufacture an acquisition. A non-null PatternCheck.delivery transfers its staged binding into the authored home and completes acquire only after check succeeds.

### Native identities

Homes retains the original JS binding of every declared local or parameter and the key binding of each two-input location. Declaration writers request these identities by BindingRef. Captures and receiver expressions require no new declaration.

Tree records name, repeatability and native effect information while allocating each expression. A fixed binding is settled before creating references to it. A mutable name is inert as a standalone read but cannot be repeated across other work. Literals are repeatable. A reserved function identity is inert but never repeatable. Other expressions stay observable. In particular a discarded comparison still evaluates its call operands exactly once. Numeric checks follow the shared check site. Neither arithmetic, slice operations nor call preparation reads back native expression rows. The printer reads them only when emission is complete.

### Native storage and control

Keep an evaluated element base across the selector. For an insertion, hold the operands before the check at the call. If the policy requires an emitted comparison and the length is MeasuredLength, use the supplied base type and already evaluated object to read its count once at MeasuredLength.at and bind the selected result. Use the same saved selector for comparison and access. Preserve the original fault site. Fixed extents and saved endpoints need no measurement.

A borrowed field storing a location has two native members. Carry the companion lvalue with its field address, store the supplied key at the same Install as the base and consume the companion at a selected Deref. When a constructor receiver requires a cell, initialize its local home from the native this before writing the body. Use this directly when no cell is requested.

A private instance may take a mutable class object directly at a formal when no caller is indirect, the formal does not replace the referent (Storage.replacesInput), and it needs neither an address nor a shared cell. Use the same predicate on the actual and the formal. Both direct calls and generated cleanup calls use directArgument with the selected host instance and input position. Count a receiver as position zero. An end method uses its native receiver. A free end function takes a box and key only when that formal requires the location. Only that form reads a replacement back from the box. Keep the base and key for published or unknown targets and for replacement. A lexical loan of a captured root with no demanded address, shared cell or save uses its JS lexical binding in the nested function. Never snapshot a changing lexical reference. At creation, Use.access determines what crosses the boundary. For Lend of a captured root keep both native coordinates of the loan, including a shared cell with its key. A lexical reference without a key uses the same local. A copied or moved capture takes the observed value even if its source has a shared cell. Select the independent environment home from the destination binding. Apply the same rules to nested captures. When the projection itself selects an element, keep the evaluated base and key through observation. A read loads the element. A mutable argument forwards those coordinates, including through a selected index with no additional place. No reconstruction from support.

Adapt values at their typed destination. For conditional arms, arguments, declarations and returns use the supplied destination type, retaining a location pair when selected. Widen once where the native union representation changes. An already narrowed subject of a type test is still evaluated and its single closed type is compared with the supplied alternatives. Always preserve the failure and observation points of the operand.

Use a local cell only for sharedCell or a required address. Use one declaration writer for locals, entry transfers, cursor acquisition and other saves. At entry install the exact Signature.homes pairs from their incoming values before a possible unopened close. A Cursor source's save is the actual cursor home. Only its advance child accesses this home at each request. A retained backing alone lives in the native activation. A stable dense traversal with no requested index or replaceable item uses for-of. Allocate the loop label at a jump and print it only if referenced. Read fixed array positions as indices. A pattern binding can be declared in the enclosing JS block because the native names are unique and selected scopes still own cleanup.

A full unmodified range of a dense array with identity element copies can use array spread in an array literal. Check for a one-input Part instruction and no saved intermediate, conditional update or installation work. Consume its operand exactly once. Keep the descriptor for an actual subrange or a non-native layout.

## Control and cleanup

At Use.decision and StoreCondition.decision read the named yes and no paths. When exactly one named alternative is Impossible and the other can execute, write only the possible arm of a conditional, short circuit, branch or conditional assignment. Preserve evaluation of the tested use and all decision work even if its value is discarded. The eliminated child need not have a selected body. No inspection of test literals or closure identities decides reachability. Keep the tested value once before any explicit changes or edge work. For a presence test keep the original value for delivery as well. Use the native operator directly on silent paths. A loop test with no statement prefix goes in the while or do-while condition. Otherwise keep its work and conditional break inside the iteration at the selected phase. Allocate a body label only when a continue needs to execute an explicit step, post-test or continuation action first. This also applies to traversals. Read the named loop directly from a jump.

One native declaration owns a selected home. A staged Construct declares its receiver before the parts and uses the same value identity for the result. If an operand save already has that direct home, keep it. A copy or a different home still needs its own binding. Use the native identities kept by Homes, without inspecting the emitted expression.

Evaluate a return value or a thrown error before explicit cleanup. If the departure names a pending payload, store it at that home so a failing end can consume the displaced value. Carry it on the native stack for a silent departure. A fallible end followed by exactly the same unconditional Install on either outcome can use a native finally if the failure path has no other changes or work outside already open finalizers. Keep the installation at its original position relative to every residual action.

Read an event by point, then by the enclosing waiting and closing context. Keep success, failure, left, yes, no, exhausted and closed separate. Null means the signal does not apply. Impossible cannot run. ContinueHere reaches its named point. A Path carries the exact pending transfer and fault site. Preserve its arrival and subsequent destinations when control crosses a handler or finalizer. The native stack can carry a simple pending return or exception. Bind a payload explicitly when its displacement requires work.

At a reachable Sequence.fallthrough with Event.resumesWaiting, the native finally resumes its own waiting transfer without choosing a context row. Close the native ends opened by the sequence as usual.

JavaScript carries pending transfers through a native finally. An event with several incoming contexts can use that single native continuation when every applicable path projects to no explicit JS action and carries the same delivery. A replacement may accompany this event only if every case supplies that event's immediate installation. Use the same directInstall decision as the store. This emits a single assignment on the authored path. A guarded action, another end, a changed guard or a transfer to further work requires a distinct case. Never select a representative for differing work. Apply all event changes independently of this choice.

Use [part 3](03-loans-and-releases.md#7-releases) to choose no finalizer, an ordered finalizer or labelled blocks.

1. Apply completion changes at their event. For a departure resolve its entry and sample that entry's guards **before** changing any transfer or entry state. Apply each departure change once, then each entry change once. Observe the supplied unless condition. On onward entries sample their own guards before their own changes.
2. Use `Entry.failure` directly. PassOn needs no local catch. EnterCleanup names the entry to run. Handler keeps the full local transfer. Preserve distinct live intervals, including an acquisition that fails before a scope's first end becomes due. A null region still has the supplied onward destination.
3. For Ordered start at the supplied index. A false condition skips both the end and its before changes. Otherwise clear the duty before executing the end. Use a lexical finalizer for each required suffix, sharing the end site across departures. A later end still runs after a failure. Carry the last escaping failure to onFailure after the suffix. On success use the supplied successor.
4. For a general plan follow its StepRef, guard alternatives, action changes, work and residual failure keys. Use labelled native blocks for shared continuations and a local case only for distinct pending contexts that a native transfer cannot express. Give a continuation one lexical definition per supplied identity. Do not compare suffixes or generate a runtime action table.
5. For Store evaluate the destination once. Test the old value at Store.condition.old for boolean truth or presence as directed. Only the writing arm evaluates the right side. For Update bind the old observation at Update.saved when supplied. This binding remains live through the right operand and any suspension. With no saved binding, consume the old observation once, naming it locally only if native preparation intervenes. At replacement use Outcomes.replacement. Without an entry, emit the installation block directly. With one, pass that block to the designated Install. A failed old end must perform the same installation before leaving. Arrival cannot perform a second installation.

A native finally can own an unconditional suffix of Ordered.ends. Use the supplied activeFrom only. Open the try after its exact direct declaration completes, outside the initializer. The declared home stays visible to finally. Open ends in reverse end order and close inside out at the sequence boundary. Preserve the explicit prefix, any entry snapshots, guards and changes. Do not open an end with a condition or before changes. If any ordered entry needs explicit successor or failure work after the end, keep that region explicit. Check the supplied residuals when choosing JS layout. Do not compare transfers to find a common end or infer a lifetime. A transfer covered by open finalizers needs no handler for that suffix. This applies to calls, returns, throws and normal completion alike.

## Suspension

Apply the [three assistance rules](05-tasks-and-threads.md#3-where-a-frame-lies) at the affected site only. Use native async and generator control when it preserves the selected start, required turns, ready and pending paths, cancellation, delivery and explicit close. Use the same native activation for resume. Where native control needs assistance, retain the selected live bindings, supports, pending values, outstanding request and held offer in that activation. Observe late completion exactly once. A resumed call cannot reenact a completed argument or handoff.

Use an input guard only if the initial producer's closed path owes work. First request transfers the inputs from that guard. Closing before the first request must end them without entering the body. For a paused close, take the current resumption case's closed path with the active cleanup context. Do not end a transferred offer. Native iterator closing cannot stand in for a failure path whose exception priority differs.

Check SelectedBody.taskLoss once, using its site, optional field and related site. Check Outcomes.delivered at the supplying return, provider call, wait or offer during emission. Test the actual JS layout for Promise assimilation only on a delivered type. A finalizer displacing a return on every path removes that delivery. Keep an independent root when Invocation.retainsTask requires one. Executor choice, callback multiplicity and background reporting follow the selected contract.

### Initial producer work and task ownership

Return the native form and routine together from `writeBody`. For an ordinary generator with no eager work, keep the authored native generator. When the initial closed path has input work, use an ordinary outer function that creates the parameter homes once. Pass a lazy generator and the supplied close work to the guard. Both see the same homes. A method's opening generator keeps its receiver. A native generator cannot run this setup before its first request. Published task arguments require observation on entry even where the producer needs no close work. In that case the outer function returns the unopened native iterator directly.

Use `guardSequence(open, end)` for synchronous sequences and `guardInputs(inputs, open, end)` for async sequences. In either case detach the pending right before dispatch. An unopened synchronous return runs end immediately, propagates a failure to this caller and never enters user code. A first next opens once. Subsequent requests delegate to the same iterator, including a return while a native finally still has a value to offer. The guard is its own iterable. Closing again before opening has no work.

At a call that retains an owned task pass the selected frame its payload release action, including the executor when required. A fresh bare task call that can outlive this operand gets the nonconsuming rejection observer immediately. An immediate await, forwarded return or background handoff accepts the value directly. A direct call to an async body without `retainsTask` already yields a promise. Unknown task representations may need `takeTask` before await. Preserve the single native await turn.

## Module boundaries

The layer order for types, selection, emission, the native tree, printer and project remains the [JS module order](01-output.md#2-imports). Within emission use these immediate dependencies. The groups on the right contain no imports back to the left.

| Directory | Other emission directories used |
| --- | --- |
| frame | none |
| values | frame |
| cleanup | frame, values |
| adapters | frame, values, cleanup |
| suspension | frame, values, cleanup |
| expressions | frame, values, adapters, cleanup, suspension |
| statements | frame, values, expressions, cleanup, suspension |
| emit root | frame, values, adapters, statements, cleanup, suspension |

The printer sees the JS tree, native bindings and marks. It has no access to selected bodies. See the [field choices](answers.md) and [worked emissions](readings.md).
