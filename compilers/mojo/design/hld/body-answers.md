# Mojo decisions at the typed interface

Rows follow [the forty shared decisions](../../../shared/design/hld/body-answers.md) in order. Facts means the immutable facts belonging to this selection. Use Program only for published declarations, layouts, contracts, constants and their sites. Use the [writer outline](writer.md) with Mojo’s native tree and printer. The [examples](body-readings.md) show intended output.

## Selection and layout

| Row | Shared input | Mojo decision |
| --- | --- | --- |
| 1 | Facts.entries, demand, index and SelectedBody.id, definition.owner, actuals, site | Give each declaration one symbol and output module. Its applications differ in their arguments. Keep the package instance in its identity. |
| 2 | Facts.names, declared visibility and public type ids | Keep every authored spelling and case. Quote reserved spellings, qualify imports and disambiguate collisions in Mojo's namespace. |
| 3 | Program.types, classLayout, field, contracts, optionalPayload and deliveries | Use a struct in field order, Array, List, Span, Optional or a typed tagged alternative. A move-only alternative needs a consuming projection. |
| 4 | Facts.contents owned edges, exposure, hooks, observability and failure, Facts.ends | Hold only stored arguments. End an opaque owner once. A copied handle never owns its payload. Generate a typed consuming release for visible or fallible work. |
| 5 | Facts.attributes, closed type width, alignment, extents and domain | Choose native padding and aligned fields. Refuse a layout unavailable on the chosen CPU or device at its requirement. |
| 6 | Closed containment groups, identity and transfer mode | Break recursive size with typed indirection. Use the stack budget for large values. Keep one owner across any move of the carrier. |
| 7 | Literal.constant, Program value bits, activeType and selected module constant | Render exact bits. Use comptime for eligible scalars and a typed accessor for storage with an address. Record aggregate constructor demand here. |
| 8 | Facts.dispatch, index, Invocation.target, Callable.known and exclusive | Emit a named call, typed receiver, trait adapter, environment dispatch or specific MachineTarget. No body for an external. |
| 9 | Facts.demand, outside, selected external id, signature and rules | Bind to the actual package and symbol in the resolved Pixi installation. Report MOJO_LINK at first demand if the provider cannot meet it. |
| 10 | External formal rules, result origins, delivery, capture capabilities and stored versus exposed arguments | Check arity, trait and exact access. Use a consuming wrapper for a once-only transfer and a borrowed adapter for a synchronous loan. |
| 11 | Facts.driver, needsProgramThread, needsExecutor, needsExecutorValue, needsExecutorRequirement, needsExecutorRelease, Signature.implicit, Invocation.requiresExecutor | Thread the selected executor through the ABI where required. Enter a fresh worker through its own launch. Use the package driver for root lifetime. |
| 12 | Facts.kernels, SelectedBody.number and domain, Invocation.device, Expression.kernel, Forward.number, Submissions.launches[i] and binding(signature.captures[i]).supplier.invocation | Name the host variant and submission from the selected occurrence. Map each capture to its nested typed environment or native data field. Visit each device binding once. Null means no specialized use or no fixed capture at that position. |
| 13 | Entries, definition, names, signature parameters, modes, result, fails and driver | Render public wrappers, exported methods, manifest and selected startup. Keep library calls on the caller executor. |
| 14 | Operation family, domain, attributes, first demand and declaration, event, fault and end sites | Record imports from emitted constructs. Carry the original site through helpers and generated diagnostics. |

## Visiting a body

| Row | Shared input | Mojo decision |
| --- | --- | --- |
| 15 | SelectedBody.form, signature, definition, root, bindings and Sequence.scope, children. Binding.declaration, name, type, scope, mode | Reserve parameter, local, environment or frame homes in binding order. Allocate a spelling only when a home is needed. Start at the root sequence. |
| 16 | Use.observe, save, selectors and Prefix.effects, result | Materialize at the observation before the invalidating sibling, even in an argument or subscript. Emit effects only inside the chosen arm. Mojo can otherwise read late as in measurement P3. |
| 17 | Use.access, mode, place and handoff | CopyValue uses the legal native copy, MoveValue consumes the chosen occupant, Lend retains a right, SelectOnly prepares coordinates without a load. Transfer owned arguments at the call. |
| 18 | Use.activation, last and Support.last | Establish a constrained reference now, after Deferred.child, or together with the supplied Simultaneous.children. Hold backing through required ends. Last alone never grants a move. |
| 19 | Result.origins, Use.support, wholeBacking, selectors, Support.part, backing, rights, reborrow and Facts.loans | Use origin parameters, an actual stable reference or a tagged owner and saved coordinates. Reconstruct only when reborrow is given. No alias test on coincident paths. |
| 20 | Binding.mutable and Storage.addressRequired, sharedCell, conditional, partial, suspended, escapes, support | Use a direct local, fixed ref, typed cell, optional occupant, separate fields or typed frame. Request explicit storage release only for the homes that require it. |
| 21 | Storage.captured, sharedCell, escapes, FunctionValue.captures, Signature.captures, implicit environment and Facts.environmentFree | Emit a free function or closed environment. Preserve a shared mutable cell and its lifetime. A copied field remains independent. |
| 22 | Projection.base, part, Location.root and path, SharedField.members, SavedIndex.index, ThroughLoan | Address the supplied field in each native alternative. Save dynamic selectors once. Dereference only the chosen backing. |
| 23 | Call.callee, receiver, inputs, handoff, invoke and Invocation.signature, acknowledged, fails | Evaluate in that order. Place each handler around the child whose failure it serves. Hand off once before invoking the function. Use Signature.fails for the enclosing raises clause. |
| 24 | Store.place, condition, value, Update.old, right, operation, compute, Outcomes.replacement at replace, Entry.install | Select once. Only the writing arm evaluates the replacement. Compute at the given width. If an entry exists its Install owns both successful and failed old-end installations. Otherwise install at the supplied point. |
| 25 | Expression.type, Compare.relation, subject, TypeTest.types, Scalar.operation, Cast.numeric, delivery, Event.check and site | Use fixed-width Mojo arithmetic where exact. Use the truncating division helper and explicit checked conversions where native rounding or faults differ. |
| 26 | BoundCheck.index, length, inclusive, policy and event site | Evaluate operands once. Proven omits the comparison, TestOnly emits it in test builds and AlwaysCheck emits it in every build. Native debug assertions cannot implement AlwaysCheck. |
| 27 | Construct.receiver, parts, complete, Initializer.position, FieldGroup.binding, AppendRange.remaining, Event.giveTo at install, install points and failed exits | Give a range prefix to its named store only with giveTo. Otherwise reserve once per chosen range. Construct fields in evaluation order, including empty spread evaluation. Record fieldwise initializer demand on this visit. Use the prefix end for a failed part. Fill takes its extent and zero element from the closed type. |
| 28 | Destructure.source, Part.field, selector, binding, rest, acquire, PatternCheck, Split.at, mode, bindings and EndRange.bounds | Use typed extraction and spans. Leave holes without new bindings. Keep checks between defaults where supplied. Publish the shorter length before descending ends. |
| 29 | Choose.subject, keys, guard, body and miss, Conditional, ShortCircuit.decisive, Coalesce, Branch and Use.decision | Use ordered if/elif or a native match on compatible labels. Short-circuit effectful labels and guards. Keep an impossible arm's required test prefix. |
| 30 | Loop.initial, test, testAfterBody, step, onContinue, onBreak and Traversal.source, protocol, request, deliver, item, exhausted, waiting, close | Use native for on a compatible stable collection. Otherwise request explicitly. Bind only the published Elements.index. Cursor.advance is a call. Deliver with the given access. Continue reaches the supplied step or request. |

## Exits, pauses and output

| Row | Shared input | Mojo decision |
| --- | --- | --- |
| 31 | Event.outcomes for the selected Context, Protected and Departure.pending, crossed, arrival, continuation | Keep null, Impossible, ContinueHere and Path distinct. Preserve pending values through one native handler and one shared source finalizer. Carry a tag only when the continuations differ. |
| 32 | Path.transfer.entry and Entry.failure | PassOn uses native raises. EnterCleanup enters the named scope and entry. Handler uses the supplied transfer to the lexical except or resumed handler. |
| 33 | Cleanup.regions, entries, generals, Entry.start, success, onFailure, Ordered.ends and Action.failure | Emit no action for NoWork. Share one linear suffix from OrderedStart.index. Give each general step one native block and preserve the distinct failed successor. |
| 34 | Region.initial, Entry.sample, changes, Change.unless, OrderedEnd.condition, before, Entry.install and residual departure | Snapshot before transfer and entry writes. Skip both the end and its writes on a false condition. Clear an active duty before calling it. Install once even after failure. Continue ending displaced owners, retaining the last failure. |
| 35 | SelectedBody.canSuspend, Suspension.immediate, turnRequired, cancellable and ready, pending, resume points | Use inline ready delivery only when its turn and cancellation contract agree. Otherwise store the precise continuation in a typed frame and yield to its owner. |
| 36 | SelectedBody.initial, Suspension.cases, Resumption.context, outstanding, offer, live, support, deliveries and closed exit | Preserve only the indicated fields and positions. Revoke before detach. Close an unopened producer through initial, a paused one in the saved context. EndOffer applies only to an unclaimed item. |
| 37 | Outcomes.delivered, SelectedBody.taskLoss, Departure.pending, arrival, continuation, residual ends, Invocation.retainsTask and Facts.driver.frame | Deliver only at the surviving arrival. Register a pending retained result with no root once. Direct forwarding and immediate waits add no root. An abandoned result follows its given end. No native Promise assimilation exists in Mojo. |
| 38 | Invocation.suppliers by formal with invocation, callExecutor and endExecutor, checked retention, thread and multiplicity | Bind the precise job adapter and cancellation end. Preserve empty versus unresolved supplier evidence. Use the selected fresh launch or plain job. No supplier search in layout. |
| 39 | Use.save, activation, selected control, exact checks, result ownership, transfers and SelectedBody.cost | Inline where Mojo preserves those observations. Otherwise bind once. Apply the depth limit for the native expression tree independently of the inlining hint. |
| 40 | SourceSite on selected nodes and actions, definition and public identities | Print the completed native tree with correct precedence, qualification, escaping, indentation and source mapping. Printing makes no lifetime or dispatch decisions. |

## Native demand during emission

Construct records demand for an initializer on the closed native type. So do selected aggregate constants and concrete device projections. Allocate a stable name on first demand. Finalize the affected struct's method list once those uses have been emitted, before rendering the module. A constructor body uses ConstructorBody.receiver and the actual receiver binding. Never count proof instructions or revisit a body to decide whether a constructor is wanted.

For two mutable arguments into the same container, preserve the selected supports and simultaneous rights. Pass constrained, disjoint native projections when expressible. Otherwise keep the original owner and typed coordinates in the representation of each granted right. Do not infer disjointness, swap a third element into place or clone an argument. A joint projection needing a new proof stops at the shared boundary.

Read the selected formal supplier and task retention answers and the ordered binding list directly. Use taskLoss only for its stated evidence. An uncertain loss never changes delivery. A missing required answer is a compiler defect. The Mojo command cannot reinterpret an absent answer as an unused callback or synchronous task.
