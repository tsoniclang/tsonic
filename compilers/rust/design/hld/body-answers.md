# Rust decisions by shared answer

Rows follow [the shared questions](../../../shared/design/hld/body-answers.md) in order. The [common outline](../../../shared/design/hld/writers.md#common-writer-outline) owns the traversal. All facts, nodes and sites belong to one selection. A missing answer goes to shared with the source and the missing field. No Rust pass fills it in.

## Selection and layout

| Row | Shared input | Rust decision |
| --- | --- | --- |
| 1 | Facts.entries, demand, index and SelectedBody.id, definition.owner, actuals, site | Key the module and symbol by selected instance, package and domain. Separate the native path from the exported identity. |
| 2 | Facts.names, declared visibility and public type ids | Keep authored spelling and case. Use raw Rust identifiers where legal. Qualify colliding imports, reserve fresh private names and represent forbidden path keywords by the explicit export mapping. |
| 3 | Program.types, classLayout, field, contracts, optionalPayload and deliveries | Use the closed struct in field order, enum, Option, Vec, fixed array or slice. Match the payload before taking its fields. Borrow a callable according to its contract. |
| 4 | Facts.contents owned edges, exposure, hooks, observability and failure, Facts.ends | Represent stored owners once. Use Drop only for an infallible, correctly timed end. Give observable fallible ends an explicit consuming method returning Result. |
| 5 | Facts.attributes, closed type width, alignment, extents and domain | Choose repr and width once, check target size and alignment and refuse an unavailable machine representation at the first demand. |
| 6 | Closed containment groups, identity and transfer mode | Keep by-value storage. Use indirection only to break a recursive size cycle or for a required stable identity. No automatic Rc. |
| 7 | Literal.constant, Program value bits, activeType and selected module constant | Print exact bits, including signed zero and NaN payloads. Select an enum variant by its supplied active type. Preserve constant identity. |
| 8 | Facts.dispatch, index, Invocation.target, Callable.known and exclusive | Call a known closed item directly. Otherwise use the selected function signature or a typed environment variant. Never run a supplier search. |
| 9 | Facts.demand, outside, selected external id, signature and rules | Resolve the selected Rust item, crate and adapter once. Check the inspected ABI before emitting any files. |
| 10 | External formal rules, result origins, delivery, capture capabilities and stored versus exposed arguments | Use the admitted conversions, borrow intervals and return representation. Lend a callback only for the approved duration. Transfer a retained one with its selected owner. |
| 11 | Facts.driver, needsProgramThread, needsExecutor, needsExecutorValue, needsExecutorRequirement, needsExecutorRelease, Signature.implicit, Invocation.requiresExecutor | Choose the driver boundary and its thread. Pass the executor only in required positions, including callable and end adapters. Keep executor state out of plain signatures. |
| 12 | Facts.kernels, SelectedBody.number and domain, Invocation.device, Expression.kernel, Forward.number, Submissions.launches[i] and binding(signature.captures[i]).supplier.invocation | Reject the first selected GPU demand at the original launch site before supply or output. No CPU substitution or second visitor. Forwarded kernels retain the shared launch identity. |
| 13 | Entries, definition, names, signature parameters, modes, result, fails and driver | Use pub where selected. Emit a native main wrapper only for a selected entry. Materialize implicit inputs and the selected Result boundary. |
| 14 | Operation family, domain, attributes, first demand and declaration, event, fault and end sites | Report the unavailable capability and its actual site and related declaration. A conversion or cleanup fault keeps its own site. |

## Bodies

| Row | Shared input | Rust decision |
| --- | --- | --- |
| 15 | SelectedBody.form, signature, definition, root, bindings and Sequence.scope, children. Binding.declaration, name, type, scope, mode | Enter writeBody once per body and domain. Open the root block, then local blocks in supplied order. Bind the selected declaration id to its Rust name. |
| 16 | Use.observe, save, selectors and Prefix.effects, result | Keep the supplied observation point. Bind a local once where required, including a saved receiver or index. Emit prefix effects in order before the result. |
| 17 | Use.access, mode, place and handoff | Read Copy data only with the supplied permission. Otherwise move, lend with & or &mut, or pass the retained handle as specified. Avoid implicit clones. |
| 18 | Use.activation, last and Support.last | Stage shared observations before the exclusive reborrow. Use native last use or end a short binding explicitly where required. |
| 19 | Result.origins, Use.support, wholeBacking, selectors, Support.part, backing, rights, reborrow and Facts.loans | Use the ordinary supported loan ABI. A single whole backing permits the local projection only. Express actual escaping ties with lifetimes. No all-caller optimization. |
| 20 | Binding.mutable and Storage.addressRequired, sharedCell, conditional, partial, suspended, escapes, support | Use let or let mut. Retain a stable place if required, separate partial fields and use Option for a conditional owner when Rust lexical occupancy is insufficient. |
| 21 | Storage.captured, changedAfterCapture, sharedCell, escapes, FunctionValue.captures, Signature.captures, implicit environment and Facts.environmentFree | Move owned captures. Lend a local into FnMut for a confined writer. Use shared storage only for required identity with multiple holders. Emit a function item for an empty environment. |
| 22 | Projection.base, part, Location.root and path, SharedField.members, SavedIndex.index, ThroughLoan | Project the selected field, disjoint slice, index or dereference from the bound root. Reuse the saved index. A check runs before its dependent access. |
| 23 | Call.callee, receiver, inputs, handoff, invoke and Invocation.signature, acknowledged, fails | Evaluate callee, receiver and actuals once from left to right. Complete fallible preparations before handoff. Invoke at invoke. Use ? for ordinary PassOn. |
| 24 | Store.place, condition, value, Update.old, right, operation, compute, Outcomes.replacement at replace, Entry.install | Bind the destination once. On the writing arm evaluate the right side, compute once for Update, end the old value, install even on old-end failure and continue with the surviving outcome. |
| 25 | Expression.type, Compare.relation, subject, TypeTest.types, Scalar.operation, Cast.numeric, delivery, Event.check and site | Use native matches, exact scalar widths, wrapping operations and checked conversions. Preserve short-circuiting and the fault site. Do not delegate language failure to Rust panic. |
| 26 | BoundCheck.index, length, inclusive, policy and event site | Compare saved operands with the specified inclusive or exclusive bound and apply the selected failure policy before indexing. |
| 27 | Construct.receiver, parts, complete, Initializer.position, FieldGroup.binding, AppendRange.remaining, Event.giveTo at install, install points and failed exits | Initialize fields or elements in source order. Arm each owned part at its install. End only initialized parts on failure. Extend in place only for the exact authorized store. |
| 28 | Destructure.source, Part.field, selector, binding, rest, acquire, PatternCheck, Split.at, mode, bindings and EndRange.bounds | Match once, apply the specified pattern checks and take each part at acquisition. Move the owned remainder by splitting the vector or consuming its iterator. |
| 29 | Choose.subject, keys, guard, body and miss, Conditional, ShortCircuit.decisive, Coalesce, Branch and Use.decision | Use if, match or short-circuit operators where Rust order agrees. Bind the subject once. Keep ordered dynamic keys and guard effects inside their selected arms. |
| 30 | Loop.initial, test, testAfterBody, step, onContinue, onBreak and Traversal.source, protocol, request, deliver, item, exhausted, waiting, close | Use for only with equivalent traversal and close. Otherwise use a labelled loop with the supplied test, continue phase, step, request, delivery and close points. |

## Transfers and delivery

| Row | Shared input | Rust decision |
| --- | --- | --- |
| 31 | Event.outcomes for the selected Context, Protected and Departure.pending, crossed, arrival, continuation | Use native control where it crosses the exact required work. Otherwise carry the pending value through a typed labelled block. Route a finalizer exit to its supplied continuation. |
| 32 | Path.transfer.entry and Entry.failure | Use ? only for direct propagation with no intervening explicit work. Otherwise match Err and enter the supplied failure path. A caught error binds only at its destination. |
| 33 | Cleanup.regions, entries, generals, Entry.start, success, onFailure, Ordered.ends and Action.failure | Use lexical destruction for compatible infallible cleanup. Write the ordered suffix once, or emit the selected general actions and branches as typed Rust joins. |
| 34 | Region.initial, Entry.sample, changes, Change.unless, OrderedEnd.condition, before, Entry.install and residual departure | Sample guards before mutation. Consume armed values once, honor unless and apply the ordered changes. A failed end enters the supplied residual with any required installation complete. |
| 35 | SelectedBody.canSuspend, Suspension.immediate, turnRequired, cancellable and ready, pending, resume points | Use an eager ready delivery for a non-suspending task. Honor every required turn and cancellation check even for an immediate result. Await only on the selected execution path. |
| 36 | SelectedBody.initial, Suspension.cases, Resumption.context, outstanding, offer, live, support, deliveries and closed exit | Keep live owners and backing in the pinned future when necessary. Use the designated initial or resume context. Close an outstanding child before applying its selected parent continuation. |
| 37 | Outcomes.delivered, SelectedBody.taskLoss, Departure.pending, arrival, continuation, residual ends, Invocation.retainsTask and Facts.driver.frame | Distinguish delivered value, failed execution and closed result. Retain only the selected task. Run loss and residual work on the specified executor before reclaiming state. |
| 38 | Invocation.suppliers by formal with invocation, callExecutor and endExecutor, checked retention, thread and multiplicity | Choose each callback adapter by actual supplier, including its separate invocation and release executor needs. Preserve unresolved versus proven empty. Respect the job thread and call count. |
| 39 | Use.save, activation, selected control, exact checks, result ownership, transfers and SelectedBody.cost | Inline only at the specified observation and ownership boundary. Introduce a local for saved work or native expression depth, without moving a check across a branch. |
| 40 | SourceSite on selected nodes and actions, definition and public identities | Print an already complete Rust tree with correct precedence, indentation, escaping, qualification and origin mapping. Perform no semantic selection in the printer. |
