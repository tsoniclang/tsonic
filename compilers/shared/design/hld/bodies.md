# Typed bodies for the four writers

[Program and selection](writers.md#delivery) own the answers. JavaScript, C#, Rust and Mojo start emission at the root of a **closed typed body**. A writer visits the declaration, loop, call or expression that the program means to execute. It chooses a native representation for that construct. It never searches instructions for a source construct.

[One page for all four writers](body-page.md) · [Four readings](body-readings.md) · [Writer decisions](body-answers.md) · [Examples and output limits](body-examples.md) · [Change, tests and work order](body-change.md)

**A writer chooses only how to express the answer in its language.** Shared states what happens, when and in what order, the type of each result, who owns it, what must end and what can fail. The answer lives on the node, use, binding or cleanup. Never derive it from syntax, the shape of the tree, neighboring nodes or a second walk. If two writers must decide the same semantic question, give the answer one shared owner before either writer proceeds.

## 1. One body and its proof

Typing builds the tree. Lowering records the correspondence as it produces the operations used for verification. A typed node can have several evaluations. For example, two arms can evaluate the same projection. Give each occurrence its own children and proof sites. Preserve a single evaluation shared by two users as a binding and two reads.

Keep the typed structure needed for execution. Discard trial rows, open requirements, type inference state, unreachable alternatives and source-only syntax. Share the tree's immutable parts across instances. The closed body owns its references to resolved types, targets, places, bindings and occurrences. Do not retain a second copy of a value, signature, literal, operation or proof for presentation. The proof is indexed by body and occurrence. The syntax origin identifies the location for a diagnostic or source map. It cannot identify an evaluation.

A verification operation has exactly one owning occurrence and phase. For example, one assignment can select an element, check the index, read the old value, evaluate the right operand, replace the old value and install the result. Other nodes may refer to the same proof. A child owns its own events. A constant may have no operation. A step needed only for verification has an owner and no native instruction. No target enumerates steps to emit a body.

Each closed expression has the type its producer delivers before any conversion on the consuming
edge. Check the operation's own result, the binding or constant being read and every installation
on a choice at their recorded sites. Check a converted home against the delivered type. A closed
type in range alone is insufficient. The writer does no second type inference.

Keep a binding's introduction independent of its spelling. A projected write can introduce an
unnamed operand with a declaration. Record that site just as for a named declaration. Keep a
temporary with no introducing statement distinct. A protected statement with a finalizer owns
a place for its pending error, separate from a handler's input. Check forward and reverse links
against the same body, including after substitution. Read the name from the slot.

An effect determines whether failure is possible. Flags have dense identities. A release obtains
its type from its place. Each verified use belongs to one operation or cleanup action and every
release has an owning action. Several exits can share a suffix. A unique program key has one
row, whether read by index or by enumeration. Check these relations before publication.

## 2. Interface

Use five reads. [Facts](../lld/program/targets/selection/facts.ts) closes demand, effects, loan and supplier decisions without a dependency on control. Control uses those facts to publish all reached bodies. The returned selection owns the same facts and the completed bodies. Its facts never lead a writer back to private proof rows. [Selection](../lld/program/targets/publication/select.ts) lends a [selected body](../lld/program/targets/control/bodies.ts). Its three node reads borrow from it. The storage-dependent [cleanup projection](../lld/program/targets/control/cleanup.ts) owns its result and uses references from that same body. References are typed and local to that closed body and domain. Never mix activations or selections. A writer starts at the root and follows children. It cannot submit a candidate sequence for recognition.

| Read | Necessary answer | Why it is separate |
| --- | --- | --- |
| `selection.body(number, domain)` | Closed signature, form, parameters, captures, implicit inputs, result, definition, actuals and root block | A selected instance or closure needs a calling convention and an entry point before its children can be visited. |
| `body.statement(id)` | Statement kind, named children, sites and departures. A block is a statement with scope, ordered children, entry and fallthrough even when empty. | A writer needs control, declaration order, protected regions and jump targets. |
| `body.expression(id)` | Selected meaning, type, value or place, children, sites and departures. A call carries its target, receiver, arguments, conversions and handoff. | A writer needs the selected result, operand order and access, which a statement alone cannot supply. |
| `body.binding(id)` | Declaration, source name if any, closed type, scope, rights, required identity, occupancy, capture, escape and suspension | Multiple uses, shadowing and suspended references must identify one owner, even outside the declaring child. |
| `body.cleanup(retained, through)` | Scope regions with entries by departure, shared actions and successors projected for the required native storage | Only after native layout is known can shared remove irrelevant physical work while preserving all changes and destinations. |

A host number identifies a reached instance or closure with its selected bindings. An ordinary host keeps its body number. Additional bindings of the same helper receive distinct numbers beyond the original body list. On a host call or function value, `Expression.kernel` gives Forward with the bound helper number or, on a submitting call, Submissions with a selected launch per formal input. Absent entries are ordinary inputs. A writer needs no instruction identity to choose an adapter.

A function built in device code can pass through a local or helper input without ever being captured by a kernel. At each reached device closure construction read `Expression.deviceLayout`. At every fixed device binding, including an input, local or capture, read `Binding.supplier`. Both name the same environment layout for the same fixed function. The instance determines the bindings, so two instances of one body can have different layouts. Host expressions and expressions without a reached device construction have no device layout. A fixed function has a supplier even when it is passed to a helper that never calls it. Read `facts.kernels.environments[supplier.layout]` for its ordered fields, types, modes and nested layouts. An empty layout has no fields. Layout alone never selects executable code. A null `supplier.invocation` means there is no selected invocation. Every actual device call must have an exact destination.

A device number identifies one selected kernel instance with its supplier bindings and method site. Different bindings of the same proof body have distinct device numbers and stamps. The selected kernels map each launch to its number. A direct device call gives the destination in `Invocation.device`. Use that number in `selection.body(number, domain)`. The original instance or closure identity alone cannot choose a supplier.

Read `binding.storage.list` for the selected whole list. Its lengthChange, capacity, removal, readProjection and changeProjection describe separate obligations. A reserve can change capacity without changing length. A synchronous reader need not change either. readInput records a read formal in this body sharing the whole owner. A null answer permits no private specialization. A target chooses a list, array or view only when it can meet all obligations, including element ends and the calling convention.

`Storage.storedLoan` marks each loan binding that supplies a field or closure environment or stays in a frame across a wait. This includes a saved loan whose projection is captured. Preserve the loan for the stored use even when the binding itself is never captured. A binding that owns the referent has separate address and lifetime requirements.

For each union result, read union input and lent union in a selected binding, saved temporary, closure capture or field, [union suppliers](../lld/program/targets/publication/select.ts) records what reaches it across the selection. Preserve whole values of the exact type, moved, copied or lent alternatives and narrower unions as distinct possibilities. Follow forwarding to its sources. An outside or unresolved caller and a cycle without a source contribute an unknown possibility even beside known deliveries. Keep the lifetime of the backing visible separately. Each target chooses its representation from these facts.

For each field of a concrete type, `Selection.fieldExtraction` says whether selected code takes or ends that field or a part of it after assembly. Refilling the field leaves that observation in force. Releasing fields of an unfinished object does not extract them from an assembled owner. Mark outside use unknown independently. A target decides how those observations constrain its representation and cleanup.

Before layout, `Selection.fieldNeedsPlace` and `Selection.armNeedsPlace` say whether a concrete field or union alternative must remain a place. Preserve the place for change at or below it, a stored or escaping loan, identity comparison, and foreign or unknown use. A confined read of a plain value alone leaves the answer false. These observations are independent of extraction and of the chosen representation.

For a borrowed field, [loan suppliers](../lld/program/targets/selection/loan-suppliers.ts) answers a different question. Which whole places can supply this field across the selected program? Follow the incoming edges of the existing loan graph through transfers and exact reborrows. Report a whole local, a module constant or the exact owned field and its enclosing closed type. Lending a whole field is a projection of its owner. A loan of a smaller part does not lend that field as a whole.

Keep projected and unresolved sources visible alongside known ones. Account for entry inputs even when there are also internal callers. An outside value, a missing supplier or a cycle without a source gives no proof of a whole place. A target may specialize a representation only if it covers every source. This query changes no access, lifetime, assignment, identity or release decision.

`Storage.requiresBacking` covers a list, fixed array or slice whose backing must survive a projection. Returning a subslice can require this of the input slice and its backing collection even when their names do not escape. A slice supplied to an activation with a suspension frame or to a lazy producer needs backing from entry, even when its last read precedes the first pause. The activation takes its inputs before running the body. This requirement reaches the caller through forwarded views. It does not make the input live across a pause. A synchronous read alone needs no persistent backing. Keep that backing even for a list with unknown requirements. A writer that needs one layout for all occurrences of a type honors all their requirements. It never traces loan edges or compares private group numbers. `Use.wholeBacking` separately authorizes the whole owner at a particular use.

Use `SelectedBody.bindings` in reference order to choose physical storage. The stamped binding read indexes that same list, including generated homes and implicit inputs. Project cleanup once for the chosen representation before walking the children. Every event and fault carries its original package instance, module and half-open source range, including foreign and inlined sites.

A store through a mutable loan displaces a live value. The binding holding the loan need not own that value. For the [cleanup projection](../lld/program/targets/control/projection.ts), a target supplies its retained bindings and the closed types whose old storage needs an explicit end through a dereference. Keep the recorded physical end of such a value before installation. This additional demand never releases the loan holder, adds a hook or changes the order or failure behavior. Ordinary owned storage still uses the retained binding. A target whose assignments already release old storage supplies no additional types.

Each answer has one owner. `body.place(use)` is the place of the expression that the use observes. `body.site(point)` is the site of the statement or expression that owns the event. `names` holds the spellings of a binding or expression. The passing mode of a call input is the convention of the called signature, also for a constant.

A scope is a cleanup region. A Sequence opens the region of a written block. The region of a temporary is opened by the statement or expression that evaluates it, and has no Sequence of its own.

The [structure](../lld/core/bodies/structure.ts) assigns a distinct stamp to each body and domain in a selection. A typed reference combines that stamp and a family-local position. A point names a node and a phase position within that node. Resolve it through the statement or expression read. The [event](../lld/program/targets/control/events.ts) at that position identifies the phase. Distinguish invocations of the same body by their activation and pending context. The root is always a sequence.

Use a point only for identity and direct lookup. A writer never orders points, subtracts positions, visits the phases between two points or compares lifetimes. Observation names the event at which to select the place or read the value and save it if requested. Handoff names the event where the parent takes responsibility. Decision names the event with the two test outcomes. The traversal's destinations and the suspension's ready, pending and resume points name continuations. The node and phase positions locate the event even when another occurrence has the same source site. All interval arithmetic stays inside shared.

At a successful or failed outcome, continue locally, take the attached departure or rule out that outcome. A departure's entry key indexes the projected entries. A scope position indexes its projected region. Only a general plan needs a step position. A scope without physical work may have no region. Every entry still has a successor. The projection takes the set of binding references whose storage needs explicit native release. It may filter only that work. Transfer guard changes stand only in the projected entries, so an event and a departure name no guard that the projection left out. On every start, including a continuation and a failed end, sample the guards of the first entry before its changes and apply each change once there, also when no work follows. An enabled end keeps its own changes immediately before the end. A local continuation carries no guard change. A failed action replaces the pending transfer and continues at the supplied residual entry. The same pending transfer reaches its original arrival through an ordinary completion. Preserve the continuation through intervening handlers and finalizers.

Six former lookups become fields on their owners. The definition belongs to the selected body. A block uses the statement read. Each child edge owns its use, with role and position, observation point, passing mode, saved selectors, supporting owners through conversions, activation, last use and handoff. Each node owns its named event phases. A phase records reachability, completion, required check or effect, changes and fault site. Its outcomes carry the departure for each active waiting and closing context, or the proof of impossibility. A departure identifies the crossed scopes, pending reason and payload, changes, arrival and continuation. Only a wait, yield or request (including the initial producer request) carries suspension data, including timing, liveness, ready, pending, resume and close. Repeated answers may share storage without exposing another search.

A missing required fact fails publication. An absent optional permission keeps the explicit typed construct and any necessary bindings. A writer sees no instruction id. For example, the first argument of `save` has a call expression and an owned use. The failure of its sibling enters that scope's cleanup. The writer never has to find the producer by scanning backwards.

Each reached instance has its own closed body. A writer emits each instance separately. Immutable child storage shared inside the compiler is invisible at this boundary. Shared can supply a verified size for a native hint without exposing instructions.

### Statement and expression families

* A block owns an ordered sequence. A binding, destructuring pattern or field initializer carries its named parts, holes, acquisition order and completion. A pattern bounds check has its own statement at the checked sequence position, even after earlier defaults. Evaluate the limit and check the fixed index there. A check acquires nothing. Transferring a list into its hidden parts stays atomic.
* A store selects its place once. For `??=`, `||=` and `&&=` its condition observes that place and records the presence or boolean test, decision point and which answer writes. Only that arm evaluates the right side, replaces the occupant and installs the result. The other arm makes no change. An update also carries the old read, operation, width and overflow policy. A split carries the two rights and interval.
* A branch has its test and two children. A selection has its one subject, ordered keys, guards, arms and miss, including the order of effectful tests. Preserve a written switch when typing its cases. An ordinary chain of conditional statements stays a chain. It need not be recognized as a switch.
* A loop has its initializer, test and test position, body, step and exact continue and break destinations. A traversal has its source evaluated once, item binding, selected element, scalar, cursor or producer protocol, request, item delivery, body, exhaustion and close. Include the index only when its value, location or check is needed. Traversal.deliver is the acquisition point before selection. After selection it supplies that point, sourceUnchanged and the item access. A delegated yield names its producer and transfer.
* A protected statement has body, optional handler with its error binding, optional finalizer and the bound continuations. A jump or return from the protected body or handler runs cleanup on the way to its destination. Only a failure escaping the finalizer can replace that transfer. A finalizer can await when the close rules permit it. Only a protected body or handler can offer an item. A jump, return, throw or close carries its checked reason even when it has no work. A yield carries the offered value and its ownership until acceptance.
* Expressions include constants, named reads, projections, tests, conversions, arithmetic, comparison, conditional values, short circuit, coalescing, construction, interpolation, function values, calls, starts, waits and machine operations. Keep the chosen operator or call and evaluation domain. For a short circuit record the decisive value and which child runs on each arm. A skipped operand has no evaluation or cleanup on that path.

At a call, `Invocation.suppliers` gives one set per formal input. Preserve the selected invocation and the executor needs of both calling and ending each supplier. At an individual call an empty set proves absence and null leaves the answer unresolved. In a grouped body only a non-empty set is an answer. Neither null nor an empty set proves absence. `Invocation.retainsTask` says whether to root a pending task at its producer. A direct await needs no independent root. Saving the task across a different await does.

A loan normally requires an address for a fresh whole result. A fresh
operand of any type, including an object or text, may stay at its call
when the value and its loan each have one use and the call reads it
immediately and synchronously. Neither the callee nor the result may
retain its address. A conversion qualifies only when its result is the
value lent and meets the same conditions. Preserve the verified backing,
access, support, activation and operand order. Keep a home for delayed
activation, suspension, a selector needed later, a later saved operand
or an independent end. An implicit scalar copy in the callee does not
extend the loan. Check the result origins of this input, including a
receiver, even if the result borrows another input.

A local declaration can keep a read of its initializer instead of making an
implicit copy only when `Binding.lendInitial` permits it. This describes the
declaration, independently of how the function received its inputs. It does
not permit a move or change any later access. The writer may always keep
the selected copy.

Shared proves this for constant text and implicitly copied value aggregates
with no stored loan, indirection or release. Check all fields and union arms,
including those hidden behind another value. Take the source from an input,
receiver or named local, directly or through ordinary fields of a value.
The source must remain available and unchanged throughout the loan.
An initializer may select between several such places. Prove the same
conditions for every leaf. Include every possible source and its own
declaration sources in the demands of the new binding on every exit.
A text join and a synchronous read that cannot carry the
argument out are observations. A copy made by the callee is independent.
A separate scalar copied from the aggregate no longer needs the aggregate.
Follow dependent declarations back to their original source. An owned delivery, an explicit copy at
initialization, access by identity, a change, capture, escape, suspension,
a required move or an uncertain source prevents the loan. Choose transfers
only after this proof. No final read may transfer a borrowed local. No reference
object, indexed path or second indirection supplies this proof.

A callable may borrow at one storage position and be independent of local backing at another position of the same type. `Selection.independentInput` and `independentField` certify the value on entry to one host formal or installed in one frozen owned class field or one owned field of a closed record. Include every supplier of that position in the selected program. A named function, an owned environment without loans and the driver’s own retained callbacks can establish independence. The installer’s immediate registration callback has no such guarantee. A nullable arm with no callback contributes no loan. Ordinary outside callers, writable aliases, unresolved paths and mixed borrowed and independent suppliers cannot establish independence. Use the existing callable flow and loan place identities. For a record, consider all installations at that field of the same closed type, including writes through a loan of the enclosing record. A writable loan of the field itself can install an unobserved value and prevents certification. Empty storage with no possible source cannot introduce a loan. A writer may instantiate a lifetime as permanent only with positive evidence. Preserve bounded storage otherwise. This changes no source admission rule, grants no new permission to call or keep a value, and refuses no previously valid program.

For a frozen field, distinguish supply of its owner from transport of an existing owner.
A generic operation that has no rights on a parameter can carry an instance of that
parameter without being able to build one or reach inside it. Invoking a function
exposes the call contract. Its private captures remain in the ownership and retention
graphs. Take the union of all concrete sources of each closed type. This includes entry
inputs, callback arguments and writes, regardless of whether another route merely
transports that type. For an ordinary closed class that the selected program never
constructs and no outside operation can supply, no loan can enter its frozen fields.
Require all construction paths to be accounted for before using this fact.

For `xs = [...xs, f()]` read `Event.giveTo` at the spread installation. For `s = s + f()` and `s += f()` read it at the event at which the first part of the `Interpolate` is copied. That is the observation of this part, or `Store.previous.old` in the compound form. A text inside the first part of another text can carry the permission too. No part after the first one may lend from the place of the store, by its place or by the loan of a binding. For `xs = [...xs, ...xs]`, `const rest = xs.slice(1); xs = [...xs, ...rest]` and `s = s + s` the answer is null and the writer copies as for any other store. Only the certified store may grow its existing list or text, and only at its `Replace`, when every part that can fail is ready. A writer that cannot wait that long keeps the copy. A conditional prefix applies only on its certified arm. Preserve suffix evaluation, observations and cleanup, including the old list on failure when it must remain visible. Never derive permission from equal spellings or a target search for an append.

`Outcomes.delivered` gives the payload type reaching a caller, wait or offer recipient, including successful provider task calls. Follow saved returns through their finalizers. A return always displaced before delivery has no delivered type. `SelectedBody.taskLoss` identifies the first certain ordinary loss of an owned task, directly or through a mandatory field. Keep the operation site and available creation or field evidence. A writer applies only its native representation rules to those facts.

For a call input observed by an implicit copy, `Use.sourceUnchanged` proves that a protected source remains unchanged through evaluation of the remaining inputs and the call. Require a single read with no later retention and a direct synchronous call. Check the result origins against this input, including the receiver position. A loan of a different input may escape. An unknown origin or target cannot certify the read. Check overlapping places independently, even when the result names only the receiver. An immutable module constant qualifies as a whole or through plain fields alone. Constant evaluation excludes stored atomic words and interior cells, including those nested in aggregates. Never extend this permission through an index, arm selection or dereference from a module constant. Withhold this proof for a captured source, an intervening change, a conflicting loan or a suspension. A read loan can come from a borrow, a reborrow or a call. Use its actual holder once, whether named or temporary. Require that holder to survive through the handoff. Protect every checked source of the loan, including required parent grants and selectors. This also applies to an indexed element, a loan in a field and a field common to the arms of a union. Never replay the producer or reconstruct a reference from a supporting owner. Require the original place and every supporting declaration through handoff even for a final, unprojected read. This demand excludes a simultaneous transfer of that place or an enclosing owner. A writer may read the original only with this proof and a read-only formal. A genuinely owned input still transfers when the source has no outstanding demand. Preserve the observed access, order, required saves and cleanup. Writers do not search expressions for another proof.

For `for (let item of items)`, a read loan on items alone cannot justify a native iterator. Shared checks the entire active traversal for changes to the source or its elements, including aliases, calls, ends, back edges and pauses. Use `deliver.sourceUnchanged` to decide if a native iterator requiring an unchanged collection is eligible. False requires a representation that permits the selected changes. Preserve request, delivery and close in either case. Read `deliver.access` independently. Lend binds in place with the item binding's rights, CopyValue copies and MoveValue consumes. No writer tests the loop body for mutation or infers a copy from the item type.

Both `sum` and `longest` receive Lend for a borrowed element. The native representation of a read loan of a copyable scalar may hold the value when the source is unchanged and the item requires neither an address nor escape, as for a read parameter. Shared sets `Storage.addressRequired` or `Storage.escapes` whenever the loan itself is returned, saved, captured, compared by identity or used to back another loan. In those cases retain the original backing even for a scalar.

Use closed alternatives and typed references throughout. An external without a body has a selected contract and no invented block. A written call and an implicit call use the same call form. A selected machine operation keeps its exact instruction, types, permission, bounds and fault policy. Its MachineTarget.storedInput reports the storage type filled by each input, or no type when the operation does not store that input.

A record spread projects each surviving field at its source storage type. Any conversion to the destination field belongs to the child at the same point as for an explicit field. A writer sees the projection and the conversion separately.

### Decisions, arguments and construction

A switch evaluates its subject once. Its ordered keys are boolean tests of that binding. Evaluate even the final exhaustive test when it has effects. A final empty-key arm is the default. For labels sharing the default body, refer to the same child from the miss. Without a default, keep the supplied miss or impossible exit. Put the Test point on the evaluating child. The corresponding Child and Use have that exact decision point. For example, the second key of arm three and its guard have distinct points, even with empty successors. Resolving a compile-time choice keeps only the selected child and any required evaluation of the test. Never discard an effect merely because the result is known.

Test the place that holds the union. Excluding alternatives does not produce
another value. For a named path the operand of a type test is the original
read or projection, even after an earlier test ruled out some alternatives.
Keep that knowledge in the proof. A payload projection, an index evaluation
or a real conversion still has its own work. A call, assignment or return
requiring the smaller type keeps its delivery. A separate use of that type
never changes the operand of the test.

A selected projection of a union payload may name the decision that established
that alternative. Match the entire stamped decision point and the outcome of
the test as written. The right child of a conjunction runs on true, that of
a disjunction on false. After one arm exits, only the other outcome reaches
the continuation. A compound test can establish several exclusions on that
path. A link requires the same stable subject and one surviving alternative.
A change, conflicting loan, suspension or ambiguous arrival invalidates it.
The writer may use a pattern binding in scope at that projection. Keep the
selected access, checks, evaluation, handoff and cleanup. The link alone
grants no transfer and the absence of a link permits no payload reuse.

A key known to be false after a dynamic key runs only if control reaches it. A guard runs only on a match. Keep required effects in that exact position as `Prefix(effects, false)`. Keys and guards that retain effects use one false ConstantId from the enclosing template group, including its nested arrows. Formation reuses a false literal in that group or supplies one before specialization determines which effects remain. The new predicate owns its Test with an impossible true successor. A bound check or a read that can fail counts as an effect. Selecting a place without fetching it needs no work once all its required checks and selector effects are accounted for. Drop a false arm only when none of its key or guard effects are required. If an effectful key must remain before a pure false guard, keep the guard's false result and preserve short circuit between the keys. Use an empty sequence for an unreachable destination. Other live labels sharing a body keep that body.

For `sink(a(), is<T>(effect()) ? x : y)`, suppose closure decides true but the call inside the test must run. The second input is Prefix with the surviving evaluation of `effect()` and the result `x`. Keep the prefix in that operand even if its result is unused. Failure of `a()` skips it. Failure of `effect()` ends the caller's acquired prefix as required and skips `x`. Preserve the original support, failure sites and end points. An empty prefix collapses to the chosen result. For statement choices keep required evaluations in the original sequence and scope.

Use Field when a projection has one selected position. For `u.x` with different positions on two members, use the same SharedField for the typed projection and the selected path. Keep the member types and actual positions in checked order. Closing to a single position requires the substitution's field decision. No target recovers a position by matching a name.

A numeric update in a closed body has the chosen operation. For an open operation, concatenation, overloaded combination or conditional assignment, bind the selected place once and preserve its original access and activation. Read the old value before the right side. Use the selected expression and store, or a branch whose writing arm alone evaluates and stores the new value. A saved location cannot introduce an earlier exclusive loan. The [language](../../../../docs/language/LANGUAGE.md#forms-that-are-not-here) excludes optional chains, assignment expressions and value-producing increments.

* `new int32[4]()` uses Fill. The closed array type gives the extent and the element type. Initialize each element to its zero value. Fill has no operands. This also covers a zero extent and a nested array whose element type supplies the next extent.
* `[a, b]` constructs the selected collection with two ordered initializers. `{name, size: 1}` constructs the record with its two selected field positions. Source order controls evaluation even when layout order differs.
* `[a, ...xs, b]` has an AppendRange for `xs` with one later individual element. Its use distinguishes lent and consumed sources. `{...person, age: 56}` has a FieldGroup that binds `person` once and installs the selected fields, then an initializer for age. Preserve the source's evaluation even for an empty group.
* In `longest(name, a, b)` typing already gathers a final collection holding a and b. Pass its construction and any slice conversion as the last call input. In `longest(name, ...names)` pass the chosen view of names directly. There is one child per formal input, including the empty gathering. No second rest list. A machine operation is a Call whose Invocation has a MachineTarget. A direct signature already stored as CallSignature needs no invented function type.

## 3. Build the correspondence forwards

The current `Origin` identifies a syntax node, role and optional pattern source. Typed expression and statement ids identify rows in a typing arena. Neither gives each evaluation its own identity. A projection remembered twice can lose its earlier site. An erased generic operation leaves no site to find. The selected facts for uses, live places, exits and continuations already exist. What is missing is the forward link from each typed occurrence to those answers.

Keep evaluation identities in `core/bodies/structure`, named children in `core/bodies/statements` and `core/bodies/expressions`, and the private correspondence in `core/bodies/links`. Record correspondence in `lowering/frame/occurrences` through the body builder. Let `instances` carry it with existing relocation. Bind selected views in `program/targets/control/bodies` and scope entries in `program/targets/control/cleanup` using the current action and flag projection. The closed program owns the data. The view adds no second interpreter or target-specific reconstruction. See the [inventory](modules.md).

Removing an operation never removes the open type of another one. Record open call keys before compaction. For a copy of an open nominal application such as `Rc<T>`, retain the application as the owner of a copy key only when the closed operation calls a clone with that same nominal declaration. The key describes the owner's arguments. The closed operation still selects the implementation. A copy of a bare parameter, a representation copy and a different receiver have no such key. Keep the original template owner and result. Carry the declared slot and step types and the expression types and call keys through the same numbering as the rows they describe. Omitted rows have no entry. Synthesized storage has no declared row. A compile-time choice keeps its source identity and answer. Move its destination to the corresponding boundary in the retained operations, including the boundary at the end of the body.

A body has two open result types. `result` is the type of a returned value, and `signature` is the result of the function in its signature. They differ in an asynchronous function: `async function put<T>(x: owned<T>): Task<T>` returns a `T` and has the result `Task<T>`. `Definitions.result(id)` gives the one of the signature, so it always belongs to the closed `signature.result` of the selected body.

One BodyStamps counter belongs to the project. Allocate before each fresh build, trial, closure, relocation and selection of a body in a domain. Discarded stamps stay consumed. Pass the source separately from immutable proof data. A serial is meaningful only within its project. Compare the stamp before indexing. No global generator, wrapping or local restart in an instance or a second selection. The builder reserves dense rows on entry and seals the columns on completion. Body lends its sealed Structure.

1. Commit only the final typing round. Keep expression and statement ids local to their typed owner. Preserve the source names and scope of bindings. Keep the structured alternatives at the point typing chooses them, including switch arms before they become branches.
2. On entry to a construct, open its occurrence under the parent role and index. When creating an instruction, record the occurrence and phase with the new id. Record empty regions, conditional children, generated bindings and the move into a receiver or argument at construction. A list of consecutive instruction numbers cannot represent nested arms.
3. Carry these links in the same substitution and numbering passes as the instructions. Close types, static choices, constants, selected operations, fields, closure owners, targets and ownership modes. Remove a discarded event from its owner. When a generic read requires a new conversion, give the read and conversion distinct phases of that use in order. Remap retained children, references and exits together. Reject stale ids.
4. Verification still proves each reachable operation, use, storage transition, departure and suspension. Bind those answers at the recorded sites. For each selected domain use the selection's actual suppliers, effects, loan and end answers. A total signature does not rule out a locally caught failure. A failed end alone can reach a handler.
5. Check coverage before publishing. Every reachable semantic effect, required check, delivery and exit has one execution site on its path. Every retained event belongs to a reachable construct or has a verified reason for omission. Check typed child order against the verified order including the first and later loop visits, failed handoffs, partial construction and close. An unmatched event, duplicate execution, cross-body reference or changed effect fails publication. This is a check of recorded links, never a search for a replacement tree.

Keep a quotation read in a template as a private OpenQuotation. Substitution maps the parameter position to the selected quotation for compile-time evaluation. Coverage rejects any surviving quotation before publication. An arrow evaluated at run time has its own body and captures.

For a compiler-created body, the creating component builds the typed construct and its proof sites together. For a structural clone these are field reads in the selected order, calls or copies, field installations and completion, with cleanup for each failed prefix. A generated binding receives an id and scope even without a written name. Attribute diagnostics to the requesting declaration or use. A compile-time fragment that leaves only a constant publishes the constant. Native adapters implement the selected boundary only.

If an expansion copies a body, remap occurrences, bindings, scopes, proof sites, returns and continuations into that invocation. Keep the callee's diagnostic site and the caller's handoff and surrounding destinations. A native inline hint changes no ids and creates no new typed body. Never paste an unverified expression or transfer a template proof to a different instantiation.

## 4. Evaluation and storage

A writer receives typed nodes and attached answers only. The operation tables, block walker, proof instruction ids and numbering maps are private to shared. A proof site exposes its semantic answer through the interface above. It exposes no operation or link to an instruction stream. This also applies to layout, captures, selection queries consumed by a target, native clients, device code, generated methods and suspended bodies.

A use states whether this is the last requirement on all continuations, including ends and support of other loans. Last use alone gives no right to move. Activate immediately, after the supplied child, or simultaneously at the common handoff of the supplied arguments. A null activation needs no right. Use the exact backing, part and reborrow permission. Never infer an alias relation from two paths that happen to look alike.

Shared selects the access for each occurrence. Keep the verified body as the proof of the source program. A plain scalar keeps its checked access. For other implicitly copyable values apply these rules at the original acquisition point.

* For an owned use transfer an initialized, independently movable owned value if all continuations allow it. Count outstanding rights, captures, saved selectors, backing and observable ends. Never take from a loan, a dynamic index or a capture that another invocation needs. A field may transfer while a disjoint sibling is still needed if no hook or later use needs the owner or an overlapping part. The source is empty on that path until the next complete installation. No selected end, release or frame may read it in the meantime.
* A proved active terminal alternative of an owned union may transfer as a whole. Its owner must have no observable end. Keep the discriminant and payload together for demand. A later tag test, a use in a handler or any overlapping loan keeps the union live. A complete new installation of the union ends that demand for its previous occupant. Borrowed and shared owners grant no such transfer.
* A conditional may supply a read directly when all its arms are implicit reads of stable places of the result type. Protect each possible source through the common consumer. Evaluate the test once and only the selected arm. If any arm produces a fresh value, converts the representation or lacks that protection, retain value delivery for the entire choice. A constant declaration follows the same rule through all its dependent reads.
* For a read lend the source if it remains available, stable and unchanged from observation through the last use by that operation. Include remaining arguments, deferred activation and handoff. Otherwise acquire the independent snapshot at the original point.
* A materialized result used solely for a read may use an equivalent borrowed result supplied by its producer when the same interval is valid. Preserve argument evaluation, bounds and character boundary checks, failure sites and cleanup order. An escaping owned result still owns its value. Neither shared nor a writer may identify this opportunity by a library name.

**When a value waits in a home.** `Use.save` is the only answer, for every kind of child and every target. Two questions decide it, and each has one owner in `program/targets/publication`.

1. Which home could hold the value (`saving.ts`)? The role of the child names it: what an acquisition writes, the checked index, the root of a computed base, the backing of a lent new value, or the temporary that the use takes.
2. Does the value have to wait (`held.ts`)? It waits if something between observation and use can change what the use would read, or can fail while cleanup needs the value. Cleanup that needs the home decides before every role.

A steady value never waits in a synchronous body: a literal, a module constant or a plain field of it, a plain field of an owned local or input that nothing changes, and infallible arithmetic and comparison over steady operands. A loan of a plain place is steady too: the place is a local or an input, what a loan variable with one value refers to, or a plain field of one of them. The checker lets nothing change or take the lent value before the loan ends, and nothing moves the place. So `xs.push(next())` names `xs` in the call. The property belongs to the whole delivered expression and the whole interval. A conversion, a decision, a call, an operation that can fail or a read through a loan ends it. An input lent for reading is steady like an owned one: the caller keeps the loan for the whole call. So `n + (b ? 1 : 2)` names the input `n` in the sum. The old value of a compound update needs no home either: in `n += next()` the update holds `n` for change, so the checker refuses a right side that changes it. Only a frame keeps it across a pause.

| Source | Home |
| --- | --- |
| `f(x.count, next())`, and nothing changes `x` | none, `x.count` stands in the call |
| `f(x.count, x.add())` | a home for `x.count`, because the call changes `x` |
| `f(first(), second())` | none, both stand in order |
| `f(new Push(n), next())`, and the input is `Push \| Pop` | none, the value becomes the union before `next()` runs |
| `xs.push(next())` | none, the place of `xs` is the same after `next()` |
| `rows[at()].add(next())` | a home for the element, because the index is work |
| `f(first(), a[index()])` with a home for the index | a home for `first()`, which has to run before the statement of the index |
| `const p: mut<T> = a[i]; p.add()`, and nothing assigns `i` | none for `i`. The change reaches the element, and the index only selects it |
| `const p: mut<T> = a[i]; i = 0; p.add()` | a home for `i`, because the variable changes before the last access with it |
| `while (i < n) { total += a[i]; i += 1; }` | none for `i`. The change comes after the last access, and the next round reads `i` again |
| `compare(5)` with a lent constant | none, the reader takes it at once |
| `present("a")`, and the input is `string \| null` | none, the value becomes optional at the call and the reader takes it at once |
| `start(5)` whose task keeps the loan | a home for the constant |

A result that nobody takes and whose end the program cannot observe needs no home either: `make();` for a class that holds only a text. Most targets end it by themselves. `Use.dropped` names its temporary, which is the binding that the release plan ends if a target lists it. Such a target declares the temporary at the call.

A target adds a home only where its own language cannot write the value at the use. It never removes one and never asks again whether the order permits a later evaluation.

Compute demand backwards on the verified continuations. At a join keep every requirement from any successor. Include loop back edges, catches, finalizers, release, return, suspension, resume and close. Only a definite complete installation kills demand for the previous occupant. A failing replacement still needs the old occupant on any departure that observes it. A loop that installs a fresh value before its next read has no demand on the earlier value from that read.

Publish one answer through the existing child access and storage information to all writers. Record why a copy remains in the audit, including a required snapshot, a later demand or a source that cannot move. Verify selection against execution and inspect generated copies with the same programs and target inputs.

When an access would conflict with a loan held in a value, use the checked
loan facts to decide whether independent fields can be taken out. The loan
checker records the access at which the loan would be invalidated. Keep the
whole holder through the last use of that loan. Include loop back edges,
failure paths, waiting continuations and all releases. Do nothing when no
field of the holder is needed after the conflict.

For a necessary separation, choose the event immediately before the first
conflicting access if it dominates every affected use. If different arms
meet again or an access repeats, try the boundary after the last use of the
loan that precedes every conflict. It must dominate the affected uses too.
A later use of the loan or the whole holder, a release hook on the holder,
or paths that cannot be separated require the same loan finding on every
target. A distinct loan in another field may still be used.

At that boundary `Event.separations` lists each selected `Location` once,
before the event's access. A later read through that path names its entry
in `Use.separated` by the event's `Point` and the position in that list.
Both belong to this selected body. Read a scalar, move an owned field or
copy a shared right without evaluating an index again. A writer with
independent native storage can keep the fields in their current locations.
Include the independent owned fields required only for release. Follow
the checked release lists at scope exits and replacements, including
the arms selected by an occupancy flag. An earlier move can leave the
holder empty on some arrivals. Detach only a present field and keep its
original release guard, position and failure continuation. A new whole
installation ends the earlier separation. Leave the holder intact while
a whole use or a hook still needs it.

The prefix before `Event.releaseFrom` supplies source uses. The suffix
lists fields required only if the target has release work for them.
Omit a suffix entry when its type needs no such work on that target.
Storage alone never changes the language verdict. An unaffected event
has an empty list and an unaffected use has a null reference. A writer never searches for conflicts or decides separability.

The binding states whether an address must stay stable and whether aliases must observe the same cell. It also states capture, later change, conditional or partial occupancy, escape and survival across suspension. The particular suspension gives its own live bindings, supports and selectors. Keep a value live through every supplied end. A writer chooses how to implement these requirements, including when a native local already meets them.

A bound check names the already evaluated index and length, comparison and policy. Proven requires no test. AlwaysCheck applies in every build. TestOnly applies in a test build. The writer preserves every required input evaluation even when omitting the comparison. Keep the original failure site in the compiler and apply the [writer policy](writers.md) to its emission. A different checked fault uses the supplied fault and event site.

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

Shared chooses the form while constructing the plan and again after removing unneeded physical storage. Use Ordered when all entries select suffixes of one order. Each end has at most one named condition. A skipped end skips its changes too. Every remaining end runs even after a failure. The last escaping failure wins. Supply the onward destination on success and on replacement of the pending transfer. NoWork names an empty suffix. OrderedStart names the first end in a nonempty one. Reject the ordered form if the checked successes, failures, guard changes or surviving destinations disagree with that rule. A writer never has to prove that a graph is linear.

A GeneralRef indexes the projection’s own general plans separately from lexical regions. Use the general form for a conditional order, a different failed successor or an installation that must happen after a failed end. A store or update addresses its replacement entry directly at the replace event. This work may precede the first crossed scope or run with no scope exit. The lock in [retire](body-readings.md#4-the-lock-in-retire) therefore still has one ordered end. The two installations belong to the stores. Never install again on arrival at the ordinary successor.

After projection, give each possible failure its direct answer at the supplied entry. PassOn permits direct propagation only when no intervening work, change, handler, protected transfer, close or displaced payload remains. EnterCleanup identifies where to start required work. Handler preserves the supplied local transfer, including a catch, finalizer or saved transfer. The full departure preserves the pending value and continuations for explicit control. The writer uses the supplied answer even if an original physical release has disappeared.

Represent the common work once per scope. Build a common suffix from the checked action identity, place and ownership, guard snapshot, changes, success and failure transitions and surviving context. Carry a differing reason or payload into that work as data. Do not duplicate it per reason, throwing expression or waiting parent. A late declaration can use a shorter entry into the same cleanup. For two conditional field orders keep the supplied selection. For an action whose failed successor differs, branch to that successor only. Never merge solely because two actions invoke the same function.

1. Save the pending normal, return, error, break, continue or close transfer, including ownership of its payload. A native block can carry this implicitly. Distinguish only the alternatives still needed at a join.
2. Sample guards on entry before any corresponding change. Clear the consumed duty before calling its end. A false guard performs neither the end nor its changes. Use the supplied order, including reverse acquisition for a partial object. A flag exists only for the tests that remain. When the projection drops its last test, it drops the flag with its first value and its changes. A cleanup exists only where a selected departure enters it. When selection proves that an end cannot fail, the cleanup after that failure has no steps, and its tests create no flag.
3. Follow the checked success or failed-end transition. A later escaping failure replaces the pending failure. Continue the remaining required ends. Run a required installation exactly once after the old end, including its failed path, before a handler can observe the destination. A shortened collection exposes its new length before ending the removed items.
4. Run each finalizer once for that activation. A locally handled failure leaves the enclosing pending transfer intact. On escaping failure, end the displaced payload at its specified boundary. Its failed end can change the outgoing error again. Select the saved continuation only where execution actually differs.
5. Native ownership or a lexical cleanup suffices when it consumes precisely the live parts at the specified time, in order and with the same effects. An infallible unlock can still be observable. A native automatic end cannot report a fallible hook through an unrelated exception or panic. Use explicit typed control for any difference. No raw storage, address cast, invented initial value, per-action callback list or runtime copy of the verifier graph.

For a body with many failure sites and two live owners, each failure transfers only its reason and required inputs. The same two end sites serve all exits. A replacement end in the body and the later scope end of the new occupant are distinct events.

## 6. Waiting, generators and close

A function that waits and each kind of producer have the same structured body as a synchronous function. The waiting child carries the selected executor, launch, ready and pending deliveries, error and close entries, live places including backing and partial values, and any active handler, finalizer and held transfer. A yield also distinguishes the offered item, acceptance, rejection and close while the item is still held. An asynchronous traversal has separate request and item handoff sites.

Use native waiting or iteration only when start timing, suspension, resumption, failure and explicit close agree. The target follows its native order for an already completed task. Check liveness at every possible suspension, even if completion can be immediate. Preserve the close path whenever execution actually waits. For a native form that cannot express the complete contract, the target splits its **native** control at the supplied suspension sites. Preserve the enclosing child position, active iteration phase and continuations. Save only the indicated live values, loans, owners and pending work. An activation resumes after the completed child. It never repeats the prefix, input handoff, selector or condition. Closing an unopened producer ends its owned inputs. Closing a paused activation enters the same scoped cleanup with its stored context.

| Writer | Native choice |
| --- | --- |
| JavaScript | Expressions, block bindings, native loops and compatible `try` and `finally`. Use native async or generator constructs where their delivery and close agree. Keep the required executor turn. |
| C# | Direct locals, references and managed ownership. Use `foreach`, `await`, iterator blocks and CLR handlers where their effects agree. Use an explicit pending transfer outside a CLR finalizer when control must escape it. Never keep a managed byref across a wait. |
| Rust | Places, moves, references, patterns, iterators and `Result`. Native `async` and `.await` express waiting. An eager start, a fallible close or a stored producer may need additional native control. Never rely on dropping a future to report a failed end. |
| Mojo | Native bindings, moves, loops, calls and raising functions where applicable. Form a typed frame for a pending request or resumable producer that the native construct cannot express. Keep origin lifetimes and consume each offered value once. |

For `use(first(), await second())`, save the first value before starting the second. On immediate delivery continue once. On suspension carry the first value with its support. Failure or close before handoff ends it in the caller. Success transfers it once. No state machine is a second input language for writers.

### Normal completion of a protected statement

A protected statement completes at its own after point while execution
stays in the enclosing sequence. If that same completion leaves the sequence,
the lexical fallthrough owns the transfer, including its cleanup and any
resumption of a waiting exit. Land a normal exit from either the body or
the handler at that owner. A handler that ends a finalizer therefore preserves
the pending return, failure or close. Never dispatch it twice.

### Occupancy at ordinary installation

Each replacement entry gives the occupancy of the exact destination before
it changes. A live optional holding null is occupied. A moved value is
vacant even if the place was written earlier. When both reach the same
replacement start, sample the existing presence guard before changes.
This fact describes the original state on both installation paths. It
does not order another end when the cleanup plan already ended the value.

### Replacement in explicit frame storage

A writer that manages initialized storage in a frame may request the prior
occupancy of a store or update. Limit the answer to bindings live at a
resumption. It covers the exact destination, including a field. Each install
of that write in cleanup gives the same decision for its incoming path.

Use the ownership checker's state before replacement. For a vacant place
initialize it directly. For an occupied place end the old value on assignment.
Only when the incoming paths disagree, sample a presence guard before changing
the place. Use the same subject and flag changes as the release proof. Reserve
the guard before publishing transfers so it includes earlier moves and
installations, through loops, failure and suspension.

The ordinary selection needs no frame guard or frame change. An explicit
frame request preserves the normal release order and never schedules a second
end of a value already released by the plan.

### Deliveries and contexts

An event with one context supplies Outcomes directly. An ordinary body has one empty context. Use a list only when the same event has multiple contexts. Keep nested protecting points, pending values, continuations and closing points innermost first. Read completed, failed, left, yes, no, exhausted or closed by name. A null field is inapplicable. Impossible is an applicable outcome that verification excluded. The replacement field names the local entry for a store or update.

Suspension.point identifies that event. Keep the chosen context across a pause. Use the sole row directly or the supplied context index for several rows. Initial request and yield use RequestDelivery with completed. Wait uses ValueDelivery with completed and ErrorDelivery with failed. A suspending traversal also uses ExhaustedDelivery with exhausted. Use closed in that same context. Initial belongs to the producer before its first request. An offered value belongs to this frame until accepted. Its conditional end needs no synthetic producer slot.

Evaluate Change.unless against the flag snapshot before applying the corresponding changes. When true skip just that write. For a shortening, the bounds point records the new and old lengths once. Publish the shorter length first. EndRange visits the removed interval from old length minus one down to the new length inclusive. Continue remaining ends after failure with the specified replacement policy.

## 7. Boundary tests

* Compare the ordered effects of typed nodes against independent verification traces for small bodies. Include empty blocks, untaken children, repeated rounds and changes in failure order. Reject a mismatched parent, role, type, owner, scope, handoff, context or missing close path.
* Check a written switch with several labels, a conditional chain, a general loop with a step on continue, a traversal, an effectful left operand, a generic read that acquires a conversion, a generated clone with a failed second field and an expanded body used twice.
* Compare native event logs for normal exit, each failed argument, failed replacement, failed cleanup alone, two failing ends, nested catch in a finalizer, lost return, cancellation, unopened and suspended close and ownership of an unclaimed offer.
* Check all four dependency graphs and exported types. A writer cannot import verification steps, their walkers, typed front-end arenas or the old pattern searches through an alias, adapter or re-export. Verify public and installed clients too. No alternative body reader, including for native helpers or tests of generated output.

### Relations of every selected body

`test/program/bodies/relations.mjs` checks these relations for every body of the corpus and of the libraries, and `relations.test.mjs` proves that a single wrong field is reported. Targets rely on them without a check of their own.

| Part | Relation |
| --- | --- |
| References | Each reference has the stamp of its body. |
| Tree | Each expression and each statement has exactly one parent. Several labels of one switch may lead to the same statement. |
| Events | An event is stored at its own point. A reachable event belongs to a reachable row. One context is stored directly, not as a list. |
| Operands | An operand is observed at itself. Its handoff, conversion and decision name existing events. Exactly a loan is activated. The whole backing is the one whole support. |
| Homes | A home has the type of its value, unless the value is converted. A saved value does not count as unchanged. |
| Bindings | A binding is declared at most once and used only inside its scope. A read has the type of its binding, or a narrower one that a test has proved. |
| Exits | The path of an exit ends, and no value is ended twice on it. |
| Calls | A call gives every input. An input has the type of its parameter, unless it is converted, or a proof has chosen the function for some alternatives of the union that it reads. The call has the type of the result. If it is a union, one of the two can have fewer alternatives: a test has narrowed the call, or a proof has chosen the function for fewer alternatives. |
