# Typed bodies for the four writers

[Program and selection](writers.md#delivery) own the answers. JavaScript, C#, Rust and Mojo start emission at the root of a **closed typed body**. A writer visits the declaration, loop, call or expression that the program means to execute. It chooses a native representation for that construct. It never searches instructions for a source construct.

[One page for all four writers](body-page.md) · [Examples and output limits](body-examples.md) · [Change, tests and work order](body-change.md)

**A writer chooses only how to express the answer in its language.** Shared states what happens, when and in what order, the type of each result, who owns it, what must end and what can fail. The answer lives on the node, use, binding or cleanup. Never derive it from syntax, the shape of the tree, neighboring nodes or a second walk. If two writers must decide the same semantic question, give the answer one shared owner before either writer proceeds.

## 1. One body and its proof

Typing builds the tree. Lowering records the correspondence as it produces the operations used for verification. A typed node can have several evaluations. For example, two arms can evaluate the same projection. Give each occurrence its own children and proof sites. Preserve a single evaluation shared by two users as a binding and two reads.

Keep the typed structure needed for execution. Discard trial rows, open requirements, type inference state, unreachable alternatives and source-only syntax. Share the tree's immutable parts across instances. The closed body owns its references to resolved types, targets, places, bindings and occurrences. Do not retain a second copy of a value, signature, literal, operation or proof for presentation. The proof is indexed by body and occurrence. The syntax origin identifies the location for a diagnostic or source map. It cannot identify an evaluation.

A verification operation has exactly one owning occurrence and phase. For example, one assignment can select an element, check the index, read the old value, evaluate the right operand, replace the old value and install the result. Other nodes may refer to the same proof. A child owns its own events. A constant may have no operation. A step needed only for verification has an owner and no native instruction. No target enumerates steps to emit a body.

## 2. Interface

Use five reads. [Selection](../lld/program/targets/selection/selection.ts) lends a [selected body](../lld/program/targets/control/bodies.ts). Its three node reads borrow from it. The storage-dependent [cleanup projection](../lld/program/targets/control/cleanup.ts) owns its result and uses references from that same body. References are typed and local to that closed body and domain. Never mix activations or selections. A writer starts at the root and follows children. It cannot submit a candidate sequence for recognition.

| Read | Necessary answer | Why it is separate |
| --- | --- | --- |
| `selection.body(number, domain)` | Closed signature, form, parameters, captures, implicit inputs, result, definition, actuals and root block | A selected instance or closure needs a calling convention and an entry point before its children can be visited. |
| `body.statement(id)` | Statement kind, named children, sites and departures. A block is a statement with scope, ordered children, entry and fallthrough even when empty. | A writer needs control, declaration order, protected regions and jump targets. |
| `body.expression(id)` | Selected meaning, type, value or place, children, sites and departures. A call carries its target, receiver, arguments, conversions and handoff. | A writer needs the selected result, operand order and access, which a statement alone cannot supply. |
| `body.binding(id)` | Declaration, source name if any, closed type, scope, rights and storage interval through last support, end or resume | Multiple uses, shadowing and suspended references must identify one owner, even outside the declaring child. |
| `body.cleanup(retained)` | Scope regions with entries by departure, shared actions and successors projected for the required native storage | Only after native layout is known can shared remove irrelevant physical work while preserving all changes and destinations. |

The [structure](../lld/core/bodies/structure.ts) assigns a distinct stamp to each body and domain in a selection. A typed reference combines that stamp and a family-local position. A point names a node and a phase position within that node. Resolve it through the statement or expression read. The [event](../lld/program/targets/control/events.ts) at that position identifies the phase. Distinguish invocations of the same body by their activation and pending context. The root is always a sequence.

At a successful or failed outcome, continue locally, take the attached departure or rule out that outcome. A departure's entry key indexes the projected entries. A scope position indexes regions and a step position indexes that region's steps. A scope without physical work may have no region. Every entry still has a successor. The projection takes the set of binding references whose storage needs explicit native release. It may filter only that work. Apply the event's changes at completion and the departure's changes at transfer. Sample entry guards before entry changes. The three sets are disjoint. A failed action replaces the pending transfer and continues at the supplied residual entry. The same pending transfer reaches its original arrival through an ordinary completion. Preserve the continuation through intervening handlers and finalizers.

Six former lookups become fields on their owners. The definition belongs to the selected body. A block uses the statement read. Each child edge owns its use, with role and position, observation point, passing mode, place, saved selectors, supporting owners through conversions, activation, interval and handoff. Each node owns its named event phases. A phase records reachability, completion, required check or effect, changes and fault site. Its outcomes carry the departure for each active waiting and closing context, or the proof of impossibility. A departure identifies the crossed scopes, pending reason and payload, changes, arrival and continuation. Only a wait, yield or request (including the initial producer request) carries suspension data, including timing, liveness, ready, pending, resume and close. Repeated answers may share storage without exposing another search.

A missing required fact fails publication. An absent optional permission keeps the explicit typed construct and any necessary bindings. A writer sees no instruction id. For example, the first argument of `save` has a call expression and an owned use. The failure of its sibling enters that scope's cleanup. The writer never has to find the producer by scanning backwards.

Each reached instance has its own closed body. A writer emits each instance separately. Immutable child storage shared inside the compiler is invisible at this boundary. Shared can supply a verified size for a native hint without exposing instructions.

### Statement and expression families

* A block owns an ordered sequence. A binding, destructuring pattern or field initializer carries its named parts, holes, acquisition order and completion. A store carries its selected place. An update also carries the old read, operation, width and overflow policy. A split carries the two rights and interval.
* A branch has its test and two children. A selection has its one subject, ordered keys, guards, arms and miss, including the order of effectful tests. Preserve a written switch when typing its cases. An ordinary chain of conditional statements stays a chain. It need not be recognized as a switch.
* A loop has its initializer, test and test position, body, step and exact continue and break destinations. A traversal has its source evaluated once, item binding, selected element, scalar, cursor or producer protocol, request, item delivery, body, exhaustion and close. Include the index only when its value, location or check is needed. A delegated yield names its producer and transfer.
* A protected statement has body, optional handler with its error binding, optional finalizer and the bound continuations. A jump, return, throw or close carries its checked reason even when it has no work. A yield carries the offered value and its ownership until acceptance.
* Expressions include constants, named reads, projections, tests, conversions, arithmetic, comparison, conditional values, short circuit, coalescing, construction, interpolation, function values, calls, starts, waits and machine operations. Keep the chosen operator or call and evaluation domain. For a short circuit record the decisive value and which child runs on each arm. A skipped operand has no evaluation or cleanup on that path.

Use closed alternatives and typed references throughout. An external without a body has a selected contract and no invented block. A written call and an implicit call use the same call form. A selected machine operation keeps its exact instruction, types, permission, bounds and fault policy.

### Decisions, arguments and construction

A switch evaluates its subject once. Its ordered keys are boolean tests of that binding. Evaluate even the final exhaustive test when it has effects. A final empty-key arm is the default. For labels sharing the default body, refer to the same child from the miss. Without a default, keep the supplied miss or impossible exit. Put the Test point on the evaluating child. The corresponding Child and Use have that exact decision point. For example, the second key of arm three and its guard have distinct points, even with empty successors. Resolving a compile-time choice keeps only the selected child and any required evaluation of the test. Never discard an effect merely because the result is known.

For `sink(a(), is<T>(effect()) ? x : y)`, suppose closure decides true but the call inside the test must run. The second input is Prefix with the surviving evaluation of `effect()` and the result `x`. Keep the prefix in that operand even if its result is unused. Failure of `a()` skips it. Failure of `effect()` ends the caller's acquired prefix as required and skips `x`. Preserve the original support, failure sites and end points. An empty prefix collapses to the chosen result. For statement choices keep required evaluations in the original sequence and scope.

Use Field when a projection has one selected position. For `u.x` with different positions on two members, use the same SharedField for the typed projection and the selected path. Keep the member types and actual positions in checked order. Closing to a single position requires the substitution's field decision. No target recovers a position by matching a name.

A numeric update in a closed body has the chosen operation. For an open operation, concatenation, overloaded combination or conditional assignment, bind the selected place once and preserve its original access and activation. Read the old value before the right side. Use the selected expression and store, or a branch whose writing arm alone evaluates and stores the new value. A saved location cannot introduce an earlier exclusive loan. The [language](../../../../docs/language/LANGUAGE.md#forms-that-are-not-here) excludes optional chains, assignment expressions and value-producing increments.

* `[a, b]` constructs the selected collection with two ordered initializers. `{name, size: 1}` constructs the record with its two selected field positions. Source order controls evaluation even when layout order differs.
* `[a, ...xs, b]` has an AppendRange for `xs` with one later individual element. Its use distinguishes lent and consumed sources. `{...person, age: 56}` has a FieldGroup that binds `person` once and installs the selected fields, then an initializer for age. Preserve the source's evaluation even for an empty group.
* In `longest(name, a, b)` typing already gathers a final collection holding a and b. Pass its construction and any slice conversion as the last call input. In `longest(name, ...names)` pass the chosen view of names directly. There is one child per formal input, including the empty gathering. No second rest list. A machine operation is a Call whose Invocation has a MachineTarget. A direct signature already stored as CallSignature needs no invented function type.

## 3. Build the correspondence forwards

The current `Origin` identifies a syntax node, role and optional pattern source. Typed expression and statement ids identify rows in a typing arena. Neither gives each evaluation its own identity. A projection remembered twice can lose its earlier site. An erased generic operation leaves no site to find. The selected facts for uses, live places, exits and continuations already exist. What is missing is the forward link from each typed occurrence to those answers.

Keep evaluation identities in `core/bodies/structure`, named children in `core/bodies/statements` and `core/bodies/expressions`, and the private correspondence in `core/bodies/links`. Record correspondence in `lowering/frame/occurrences` through the body builder. Let `instances` carry it with existing relocation. Bind selected views in `program/targets/control/bodies` and scope entries in `program/targets/control/cleanup` using the current action and flag projection. The closed program owns the data. The view adds no second interpreter or target-specific reconstruction. See the [inventory](modules.md).

One BodyStamps counter belongs to the project. Allocate before each fresh build, trial, closure, relocation and selection of a body in a domain. Discarded stamps stay consumed. Pass the source separately from immutable proof data. A serial is meaningful only within its project. Compare the stamp before indexing. No global generator, wrapping or local restart in an instance or a second selection. The builder reserves dense rows on entry and seals the columns on completion. Body lends its sealed Structure.

1. Commit only the final typing round. Keep expression and statement ids local to their typed owner. Preserve the source names and scope of bindings. Keep the structured alternatives at the point typing chooses them, including switch arms before they become branches.
2. On entry to a construct, open its occurrence under the parent role and index. When creating an instruction, record the occurrence and phase with the new id. Record empty regions, conditional children, generated bindings and the move into a receiver or argument at construction. A list of consecutive instruction numbers cannot represent nested arms.
3. Carry these links in the same substitution and numbering passes as the instructions. Close types, static choices, constants, selected operations, fields, closure owners, targets and ownership modes. Remove a discarded event from its owner. When a generic read requires a new conversion, give the read and conversion distinct phases of that use in order. Remap retained children, references and exits together. Reject stale ids.
4. Verification still proves each reachable operation, use, storage transition, departure and suspension. Bind those answers at the recorded sites. For each selected domain use the selection's actual suppliers, effects, loan and end answers. A total signature does not rule out a locally caught failure. A failed end alone can reach a handler.
5. Check coverage before publishing. Every reachable semantic effect, required check, delivery and exit has one execution site on its path. Every retained event belongs to a reachable construct or has a verified reason for omission. Check typed child order against the verified order including the first and later loop visits, failed handoffs, partial construction and close. An unmatched event, duplicate execution, cross-body reference or changed effect fails publication. This is a check of recorded links, never a search for a replacement tree.

For a compiler-created body, the creating component builds the typed construct and its proof sites together. For a structural clone these are field reads in the selected order, calls or copies, field installations and completion, with cleanup for each failed prefix. A generated binding receives an id and scope even without a written name. Attribute diagnostics to the requesting declaration or use. A compile-time fragment that leaves only a constant publishes the constant. An arrow has its own closed body and captures. Native adapters implement the selected boundary only.

If an expansion copies a body, remap occurrences, bindings, scopes, proof sites, returns and continuations into that invocation. Keep the callee's diagnostic site and the caller's handoff and surrounding destinations. A native inline hint changes no ids and creates no new typed body. Never paste an unverified expression or transfer a template proof to a different instantiation.

## 4. Evaluation and storage

A writer receives typed nodes and attached answers only. The operation tables, block walker, proof instruction ids and numbering maps are private to shared. A proof site exposes its semantic answer through the interface above. It exposes no operation or link to an instruction stream. This also applies to layout, captures, selection queries consumed by a target, native clients, device code, generated methods and suspended bodies.

At each child specify what must already have happened, when its value is observed, when its rights activate and when the parent takes it. Use child order for ordinary strict operands. Represent conditional execution by the appropriate child arm. Give a saved value or selector a binding at the original evaluation point when it must survive a later effect. Preserve the distinction between selecting a place and observing its contents.

Compute these answers while visiting the recorded uses and verified changes in execution order. Carry outstanding observations to their consumers. At a write, move, call, release, branch join or suspension, retain an earlier observation when it cannot safely be delayed. Join alternatives only with the evidence common to all arriving paths. A later read through a loan must still have the original backing, selectors, rights and lifetime. Include conversions and intervening support in the shared loan graph. A binding may support an end or a resumed use even when it has no other reader.

The writer chooses a direct expression when the native evaluation rules meet those requirements. Otherwise it binds just the affected child at its checked point. For a language that evaluates the right side before the target of a store, bind the earlier selectors and required checks first. Never use a second copy to force the order. Preserve a required evaluation even when its result is unused. Never reserve a declaration or an empty output line for an internal verification temporary.

| Typed construct | Required observation |
| --- | --- |
| `use(xs.count, change(xs))` | Observe the count before changing the collection. A later length read changes the answer. |
| `xs[index()] += right()` | Select and check the index once, read the old value, run the right side, compute at the selected width and activate the write. Failure before replacement leaves the old value. |
| `call(make(), fail())` | The caller owns the first argument until handoff. Failure of the second ends the first in the caller. Failure in the callee does not. |
| `a && b()` | Call and end the second operand only on the true arm. |
| `new Pair(f(), g())` | Keep the completed prefix on failure. Assemble one value on success. No address may cover a missing field. |

## 5. One cleanup per scope

Shared supplies a region for each scope with explicit work. It has entry points for the live prefixes, the ordered actions, guards and changes, any conditional order, failed-end continuations and the outward transfers. Intersect the projected work with the retained native storage once. Partition at scope boundaries using the checked crossed scopes. Entry changes stay at entry. A departure through a child reaches the child's cleanup first, then the supplied parent entry. Empty scope exits still have their destinations.

Represent the common work once per scope. Build a common suffix from the checked action identity, place and ownership, guard snapshot, changes, success and failure transitions and surviving context. Carry a differing reason or payload into that work as data. Do not duplicate it per reason, throwing expression or waiting parent. A late declaration can use a shorter entry into the same cleanup. For two conditional field orders keep the supplied selection. For an action whose failed successor differs, branch to that successor only. Never merge solely because two actions invoke the same function.

1. Save the pending normal, return, error, break, continue or close transfer, including ownership of its payload. A native block can carry this implicitly. Distinguish only the alternatives still needed at a join.
2. Sample guards on entry before any corresponding change. Clear the consumed duty before calling its end. A false guard performs neither the end nor its changes. Use the supplied order, including reverse acquisition for a partial object. Preserve independent flag changes even when no physical work remains.
3. Follow the checked success or failed-end transition. A later escaping failure replaces the pending failure. Continue the remaining required ends. Run a required installation exactly once after the old end, including its failed path, before a handler can observe the destination. A shortened collection exposes its new length before ending the removed items.
4. Run each finalizer once for that activation. A locally handled failure leaves the enclosing pending transfer intact. On replacement, end the displaced payload at its specified boundary. Its failed end can change the outgoing error again. Select the saved continuation only where execution actually differs.
5. Native ownership or a lexical cleanup suffices when it consumes precisely the live parts at the specified time, in order and with the same effects. An infallible unlock can still be observable. A native automatic end cannot report a fallible hook through an unrelated exception or panic. Use explicit typed control for any difference. No raw storage, address cast, invented initial value, per-action callback list or runtime copy of the verifier graph.

For a body with many failure sites and two live owners, each failure transfers only its reason and required inputs. The same two end sites serve all exits. A replacement end in the body and the later scope end of the new occupant are distinct events.

## 6. Waiting, generators and close

A function that waits and each kind of producer have the same structured body as a synchronous function. The waiting child carries the selected executor, launch, ready and pending deliveries, error and close entries, live places including backing and partial values, and any active handler, finalizer and held transfer. A yield also distinguishes the offered item, acceptance, rejection and close while the item is still held. An asynchronous traversal has separate request and item handoff sites.

Use native waiting or iteration only when start timing, suspension, resumption, failure and explicit close agree. A ready result may still owe a turn or a cancellation opportunity. For a native form that cannot express the complete contract, the target splits its **native** control at the supplied suspension sites. Preserve the enclosing child position, active iteration phase and continuations. Save only the indicated live values, loans, owners and pending work. An activation resumes after the completed child. It never repeats the prefix, input handoff, selector or condition. Closing an unopened producer ends its owned inputs. Closing a paused activation enters the same scoped cleanup with its stored context.

| Writer | Native choice |
| --- | --- |
| JavaScript | Expressions, block bindings, native loops and compatible `try` and `finally`. Use native async or generator constructs where their delivery and close agree. Keep the required executor turn. |
| C# | Direct locals, references and managed ownership. Use `foreach`, `await`, iterator blocks and CLR handlers where their effects agree. Use an explicit pending transfer outside a CLR finalizer when control must escape it. Never keep a managed byref across a wait. |
| Rust | Places, moves, references, patterns, iterators and `Result`. Native `async` and `.await` express waiting. An eager start, a fallible close or a stored producer may need additional native control. Never rely on dropping a future to report a failed end. |
| Mojo | Native bindings, moves, loops, calls and raising functions where applicable. Form a typed frame for a pending request or resumable producer that the native construct cannot express. Keep origin lifetimes and consume each offered value once. |

For `use(first(), await second())`, save the first value before starting the second. On immediate delivery continue once. On suspension carry the first value with its support. Failure or close before handoff ends it in the caller. Success transfers it once. No state machine is a second input language for writers.

### Deliveries and contexts

Each Event has an ordered list of Outcomes by exact waiting and closing context. Keep the nested protecting points, pending values, continuations and closing points, innermost first. Each applicable signal occurs once in that context, including an impossible outcome where proved. Use Yes and No at a decision, Left on a transfer, Exhausted on normal traversal exhaustion, Completed on success, Failed on failure and Closed on close. The signal selects one existing outcome.

Suspension.point identifies that event. Each Resumption.context is the position of its Outcomes row. Carry the chosen case through suspension. For the initial request and a yield, RequestDelivery selects Completed. For a wait, ValueDelivery selects Completed and ErrorDelivery selects Failed. A suspending traversal request also has ExhaustedDelivery selecting Exhausted. Select Closed in the same row as the original pause. Never use the first context by default. Initial belongs to the producer body before its first request. An offered value belongs to this frame until accepted. Its conditional end needs no synthetic producer slot.

Evaluate Change.unless against the flag snapshot before applying the corresponding changes. When true skip just that write. For a shortening, the bounds point records the new and old lengths once. Publish the shorter length first. EndRange visits the removed interval from old length minus one down to the new length inclusive. Continue remaining ends after failure with the specified replacement policy.

## 7. Boundary tests

* Compare the ordered effects of typed nodes against independent verification traces for small bodies. Include empty blocks, untaken children, repeated rounds and changes in failure order. Reject a mismatched parent, role, type, owner, scope, handoff, context or missing close path.
* Check a written switch with several labels, a conditional chain, a general loop with a step on continue, a traversal, an effectful left operand, a generic read that acquires a conversion, a generated clone with a failed second field and an expanded body used twice.
* Compare native event logs for normal exit, each failed argument, failed replacement, failed cleanup alone, two failing ends, nested catch in a finalizer, lost return, cancellation, unopened and suspended close and ownership of an unclaimed offer.
* Check all four dependency graphs and exported types. A writer cannot import verification steps, their walkers, typed front-end arenas or the old pattern searches through an alias, adapter or re-export. Verify public and installed clients too. No alternative body reader, including for native helpers or tests of generated output.
