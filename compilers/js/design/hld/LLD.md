# JavaScript compiler low-level design

The [common outline](../../../shared/design/hld/writers.md) fixes the names. The [file inventory and size](inventory.md) compares the implementation with the proposed tree. The [skeleton](../lld/) is the declaration surface of that tree. The body contract is [shared typed bodies](../../../shared/design/hld/bodies.md), including the additions at `96ed04d5c6`.

## Selection and layout

1. The driver passes a mutable assembly to `prepareJavaScript`. Only shared selection consumes project stamps. A selection error ends preparation at its supplied location. On success the request keeps its selection and borrows the checked program. Use this pair for names, adapters, declarations, startup, manifest and body output.
2. Resolve selected identities through the original program and `selection.facts`. Resolve each native export once at its declared ABI. The five-input limit changes the compiler caller from six positional arguments to `linkFunction(options, id, form, libraryExport(specifier, access, name))`. The descriptor is the existing LibraryExport. Validate access when constructing it, then validate the form and arity at binding. Move the command, build caller and fixtures together. No second accepted shape.
3. Native layout uses types, field positions, selected contents, external exposure, selected storage uses, suppliers and loan facts. Use private JS classes only where ordinary construction, all admitted copies, deliveries and calling conventions preserve the required representation. Otherwise use plain values and free functions. Keep field names and key companions collision free. A missing optional optimization permits ordinary copying. A missing required program fact prevents emission.
4. Schedule each selected definition by domain and number. A closure has its own signature, bindings and body. Its creation expression visits only the named captures. Validate the requested device capability before emission. JavaScript has no device code generator. Never substitute host semantics for a device access.

## Entering a body

`emit/body.writeBody` takes one Link, program, layout, number and domain. Read the selected body using that lookup key. Use its stamp for all local references. A position in a different family or body never denotes this binding or site.

* Choose Homes from `SelectedBody.bindings` in order. Give each parameter, capture, local, generated save, error and implicit input its JS representation. Reserve only native names and locations here. Declare a local at the declaring child and enter its guard state at the supplied scope. Verification-only storage creates no JS declaration.
* Pass the actual retained storage to `body.cleanup` once. For JS the set is empty because the engine reclaims physical storage. A class hook, end of a held offer, lost result, unlock or weak expiry can still be observable. Keep its work and origin.
* Visit the root sequence once. Check block depth at entry during that visit. Count the root as one and siblings at one level. Keep a long alternative list iterative. Report JS_LIMIT at the opening site beyond the supported depth of 384. Restore the enclosing source mark and context on exit.
* Keep the statement family in one file and the expression family in another. Use a local explicit stack of unfinished native operands for long left spines. It records the actual parent, next child and native fragments. No stack entry survives into emitted JavaScript. No replay or reconstruction of a selected child is allowed.
* End the native routine in its chosen synchronous, async or producer form. Only after a successful module finish may the caller publish text and maps. Preserve each originating package, module and half-open source range, including a generated operation from a different file.

## Evaluation and representation

A `Stored` value carries a direct expression or a native base and key. An `Address` can also identify a fixed member for dot syntax. The use chooses the access. Compute any required selector and bound once in the specified order. With SelectOnly prepare the destination and do not load it. A saved key survives later calls that reuse the trailing key array. Emit the observation into its supplied home before any subsequent statement that could move it. If a native expression cannot include a later child's preparation, bind earlier outstanding native operands in order before appending that preparation. Do not lift a prefix out of an arm, loop test or right side of a shortcut.

Use JS reference identity only for its certified representation. A replaceable location uses base and key. A stable object input may use the object itself when its calling convention permits. An addressable local uses one cell shared by closures and all aliases. A scalar read loan may use its value when stable and address and escape are both unnecessary. On a returned or identity-sensitive loan keep the backing and coordinates. The native key convention does not change a read into ownership.

For a call, evaluate the explicit callee, receiver and inputs in order. The ordered native inputs keep these positions, omitting only absent children. Prepare each selected conversion on its own edge. Transfer only at the supplied handoff, then invoke with the prescribed result key and executor convention. A failed argument follows that argument's departure. The callee owns transferred values even on a failed invocation. For `Invocation.suppliers` distinguish a proved empty set from unresolved information. Match each callback to its own formal and preserve independent call and release executor needs.

For construction keep a single receiver. Use literals when acquisitions, marks, checks and failure work stay at the right instants. A field group binds one source, then the writer visits each selected initializer once. An array range reads `Event.giveTo` at its own install. Require identity with the enclosing store, private native storage and the supplied active arm before extending the original at replacement. Until then keep the old list intact, prepare only the authorized suffix and retain its failure work. With no permission use the specified copy. A zero Fill has no operands and creates independent mutable elements.

For open patterns keep every PatternCheck in sequence. Check the selected index against its one evaluated limit. A check after a default stays after that default. Use a native array pattern only for dense direct bindings with identical iteration, rest, absence and end behavior. Otherwise use the saved subject and explicit selected extractions. A hole cannot manufacture an acquisition.

## Control and cleanup

Read an event by point, then by the enclosing waiting and closing context. Keep success, failure, left, yes, no, exhausted and closed separate. Null means the signal does not apply. Impossible cannot run. ContinueHere reaches its named point. A Path carries the exact pending transfer and fault site. Preserve its arrival and subsequent destinations when control crosses a handler or finalizer. The native stack can carry a simple pending return or exception. Bind a payload explicitly when its displacement requires work.

Use [part 3](03-loans-and-releases.md#7-releases) to choose no finalizer, an ordered finalizer or labelled blocks.

1. Apply completion changes at their event. For a departure resolve its entry and sample that entry's guards **before** changing any transfer or entry state. Apply each departure change once, then each entry change once. Observe the supplied unless condition. On onward entries sample their own guards before their own changes.
2. Use `Entry.failure` directly. PassOn needs no local catch. EnterCleanup names the entry to run. Handler keeps the full local transfer. Preserve distinct live intervals, including an acquisition that fails before a scope's first end becomes due. A null region still has the supplied onward destination.
3. For Ordered start at the supplied index. A false condition skips both the end and its before changes. Otherwise clear the duty before executing the end. Use a lexical finalizer for each required suffix, sharing the end site across departures. A later end still runs after a failure. Carry the last escaping failure to onFailure after the suffix. On success use the supplied successor.
4. For a general plan follow its StepRef, guard alternatives, action changes, work and residual failure keys. Use labelled native blocks for shared continuations and a local case only for distinct pending contexts that a native transfer cannot express. Give a continuation one lexical definition per supplied identity. Do not compare suffixes or generate a runtime action table.
5. For Store evaluate the destination once. Test the old value at Store.condition.old for boolean truth or presence as directed. Only the writing arm evaluates the right side. For Update keep the old observation before the right operand and computation. At replacement use Outcomes.replacement. Without an entry, emit the installation block directly. With one, pass that block to the designated Install. A failed old end must perform the same installation before leaving. Arrival cannot perform a second installation.

## Suspension

Apply the [three assistance rules](05-tasks-and-threads.md#3-where-a-frame-lies) at the affected site only. Use native async and generator control when it preserves the selected start, required turns, ready and pending paths, cancellation, delivery and explicit close. Use the same native activation for resume. Where native control needs assistance, retain the selected live bindings, supports, pending values, outstanding request and held offer in that activation. Observe late completion exactly once. A resumed call cannot reenact a completed argument or handoff.

Use an input guard only if the initial producer's closed path owes work. First request transfers the inputs from that guard. Closing before the first request must end them without entering the body. For a paused close, take the current resumption case's closed path with the active cleanup context. Do not end a transferred offer. Native iterator closing cannot stand in for a failure path whose exception priority differs.

Check SelectedBody.taskLoss once, using its site, optional field and related site. Check Outcomes.delivered at the supplying return, provider call, wait or offer during emission. Test the actual JS layout for Promise assimilation only on a delivered type. A finalizer displacing a return on every path removes that delivery. Keep an independent root when Invocation.retainsTask requires one. Executor choice, callback multiplicity and background reporting follow the selected contract.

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
