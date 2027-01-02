# Rust writer from closed typed bodies

Use the [common writer outline](../../../shared/design/hld/writers.md#common-writer-outline) and the [five reads](../../../shared/design/hld/bodies.md#2-interface). The [signature tree](../lld/src/emit), [native decisions](body-answers.md), [fourteen readings](body-readings.md) and [file changes](files.md) describe one implementation. [Output](01-output.md) lists its complete inventory.

## 1. Entry

`Rust.emit` receives the same mutable assembly as the other targets. The API enters `emitRust`, then `emitProject` and `selectExports`. Invoke shared `select` once. Preserve the first SelectionIssue with its site and related site. After selection borrow assembly.program. Never retain a mutable assembly in Layout. The returned Selection owns facts and all published bodies.

Use facts.entries for roots, facts.bodies for numbering, index for membership and demand for order, home and reason. Preserve each package identity. Use distinct output items for distinct closed numbers even where the source declaration is identical. Apply [Rust provider admission](09-kernels.md) before resolving native supply. An unavailable requirement stops the output before any generated file is committed.

`emitSelected` prepares the Rust layouts from program declarations and the selected facts. `emitModule` calls `routine` once per selected number and domain in that module. `routine` supplies a Link with the module tree, layout and program. `writeBody` obtains its SelectedBody from `selectedBody`, selects the calling convention from form and signature, calls `homes`, `retained` and `projectCleanup` once, separates Source from Frame, enters `writeStatement(body.root)` and calls `sealRoutine`. Only a completed Rust routine is added to the module. A refusal propagates to the owner of the output.

| Entry or reference                                                                              | Writer                                             | Output                                                                                                                                                                                                                           |
| ----------------------------------------------------------------------------------------------- | -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Free function, static function, instance method, accessor or operator                           | routine → writeBody → writeSequence                | Ordinary Rust function. Bind the supplied receiver separately from parameters.                                                                                                                                                   |
| Selected generic instance, generated forwarding body, initializer, copy or end hook with a body | routine → writeBody                                | Same path under the closed identity. A reference to a hook in writeEnd calls that item.                                                                                                                                          |
| Closure or generated callable with a body                                                       | routine → writeBody                                | Use Signature.captures and implicit environment. writeFunctionValue only binds the environment and references this item. A confined closure can be placed at its sole selected construction site without writing the body twice. |
| ConstructorBody                                                                                 | routine → writeBody, ConstructionPlan, sealRoutine | Bind form.receiver and expose the value only at completion. Use safe initialized storage.                                                                                                                                        |
| Task                                                                                            | routine → writeBody, needsFrame, sealRoutine       | Eager admission and the selected ready delivery or native future. writeStart and writeWait handle uses.                                                                                                                          |
| SequenceBody and AsyncSequence                                                                  | routine → writeBody, closeUnopened, writeOffer     | One producer with the selected request protocol. The synchronous interface never starts an asynchronous job.                                                                                                                     |
| Program entry or exported item                                                                  | entryPoint                                         | Supply public ABI and selected driver inputs and call the selected item. No separate body traversal.                                                                                                                             |
| Constant or type without an executable body                                                     | globals, constant, emitTypes, environment, arrow   | Use the selected stored value or layout. Any executable initializer has its own routine.                                                                                                                                         |
| Native import, callback trampoline or machine instruction                                       | prepareCall, foreign, invokeCallback, machineCall  | Bind the already selected target. An adapter with a selected body uses routine like any other function.                                                                                                                          |
| Device or launch                                                                                | selectExports                                      | The current Rust provider refuses the selected demand. No kernel source is emitted.                                                                                                                                              |

Every numbered item starts at the same root regardless of the kind of callable that references it. There are no special visitors for closure creation, background launch, library bodies or stored producers.

## 2. Body and binding access

For a routine or an arrow use the body of its published definition throughout one visit. A closed selection serves admission and calls. It cannot replace the body of the group. Each visitor that needs shared rows takes a read-only Source next to the mutable Frame. Source borrows the program, layout and selected body and owns the one cleanup projection. Frame borrows only the native tree, holds the stamped local mapping and owns the open blocks. A visitor can keep a reference into an event, argument or cleanup entry while building children without copying a row or borrowing the whole module for mutation. Evaluate native operands before appending the enclosing node.

| Read                           | Entry in src/emit                      | Consumer                                                               |
| ------------------------------ | -------------------------------------- | ---------------------------------------------------------------------- |
| Published definition body for the domain | frame/source.selectedBody              | Bind the definition, form, signature, number and root.                 |
| body.binding(id)               | frame/bindings.binding                 | Resolve a stamped reference into the same declarations used by homes.  |
| body.statement(id)             | statements/statement.writeStatement    | Dispatch a single named statement.                                     |
| body.expression(id)            | expressions/expression.writeExpression | Dispatch a single named expression at writeUse.                        |
| body.cleanup(retained, null)         | cleanup/entries.projectCleanup         | Project once into the frame, indexed by scope, entry and general plan. |

Frame is output state for one routine. Link holds module resources. The frame's child blocks hold Rust rows only. `eventAt` uses Point.node to choose the statement or expression read, then indexes events by phase. `outcomesAt` reads the answer with Event.at. A context index belongs to exactly one event. For a FinalizeAt, read its index directly on the named Sequence.enter. At any other event pass that checked Context to Event.index. Outside a finalizer use the single answer directly or the root entry context. For a resumption use its supplied index directly at Suspension.point and translate the point's Context through Event.index at pending and resume. Never match waiting chains locally or cache a table of destinations. Owner stamps never cross selected bodies. Never compare numeric ids to infer order, reachability, fusion, a lifetime or an exit.

Tasks and asynchronous producers retain suspended locals in the pinned async block. A synchronous producer stores its selected live places in the [named iterator](05-tasks-and-threads.md#7-sequences). A home records release and vacancy. It has no private numbering of suspended fields. Request explicit ends for owned bindings whose types require end work, including partially occupied values of those types. Addressability, backing and suspension alone do not introduce an end. Only sharedCell requires a shared cell.

Choose each native home from the declaration and Storage in binding order before visiting children. Use an ordinary binding unless the supplied obligations require more. Keep support and backing through their last specified uses, including a required end. An addressable home has a stable place. A partially present aggregate keeps its occupied fields independently until assembly. A conditionally occupied end may use Option and take. An escaping borrow carries its actual origin through the signature. Only exposed ties require named lifetimes. Preserve a shared mutable capture's identity. Prefer a direct borrow for confined access and a moved field for a sole owning capture. Use Rc only for multiple owners of one local identity, never for transfer across threads.

Use requiresBacking directly. Use the ordinary list ABI when storage.list is absent. A private list form must satisfy all six selected needs. A change of length, observable capacity or removal prevents substituting a fixed slice for an owning list. A changing projection needs writable access. A read-only projection or input alone never grants ownership or exclusive access. Use wholeBacking only at its individual observation. No caller walk and no scan for a field-only constructor.

The retained set lists every binding needing explicit physical destruction once. Omit an automatic physical end only where Rust lexical destruction has exactly the required timing, support and effects. Shared still owns all observable duties. The projection retains the required guards, entry changes, local replacement and failure destinations. Do not project twice to obtain a cheaper answer.

A transfer of one bare native variable to the identical home without conversion writes no Rust assignment and requests no mut. Apply this to an ordinary store and to Install in a general plan. Run both selected points, effects, guard changes and cleanup even when the native transfer needs no text. Compare the prepared native binding identities. An address, projection, conversion, slot operation or genuinely staged transfer still has work to do.

At a direct authored Store.install, Update.install or pattern installation use Event.priorWrite to mark a repeated write. Two first writes in separate arms do not make the name mutable. A move between installations does not erase the earlier write. Keep counting actual writes to synthetic homes and mark mutable loans independently. The root of a field projection needs mutable storage unless the root is already a Rust mutable reference. Use the same Rust pointer decision for a formal parameter and its operand. Passing a plain numeric value or an existing compatible reference adds no address operator. A borrowed numeric item that the native signature represents by value uses a by-value pattern on the shared iterator. A comparison borrows its operands, so reading text solely for that operation requires no clone.

The environment layout owns native lifetime and adapter choices. Keep suppliers only for selected callable alternatives. The job writer takes its supplier from the invocation. Remove the old body/slot and body/operation lookup tables, unused direct traversal adapter and unused delivery field. Recursive trait ends use the queue of their release group, independently of iteration over source sequences.

Storage.partial allows holes in the owner. A Rust struct binding normally holds the remaining fields at their original names, even after moving a field. Use a separate field identifier only when Frame already allocated that part for construction. A lookup while addressing or ending a field cannot create a new home. Constructor receiver fields still follow the selected assembly choice.

A constructor reserves separate typed homes for its receiver fields. Use the supplied receiver root and field path at installation and on reads. At Outcomes.completesReceiver assemble the still separate homes into the receiver immediately after the selected installation, or at root entry for an empty class. Preserve a whole receiver on a path that has already assembled it. Further operations, including implicit and explicit successful returns, use that receiver. Never load a partially initialized receiver.

For a captured binding, homes receives the environment binding before allocating the contiguous body homes. Use a Member of that environment as the home itself. A shared invocation receives a shared environment, an exclusive invocation reborrows it mutably and a consuming invocation receives the value. Record indirect invocations at the call using the selected callable type and ArrowForm. Enum storage alone creates no explicit end. The selected visible work plus physical resources propagated by Releasing determine which local ends to project.

Use one native home for the assembled receiver, declared outside the statement that first assigns it. Route subsequent accesses to that home. The assembly point comes from the active outcome. A sibling arm starts with its own incoming homes. Reuse the receiver for return and cleanup. Record the actual field home as the destination of an initial write, including when a second write precedes completion. Use the selected incoming state for a join that can have both representations.

### Separated fields

Shared accepts a use of the backing of a loan while another field of the holder is still read later. Event.separations then names the fields that leave the holder before this access, and Use.separated names the event that took the field a later use reads.

    let holder = new Holder(row[1], 7);
    print(row[0]);
    print(holder.key);

    let holder = Holder::new(&mut row[1], 7);
    let key = holder.key;
    print(row[0]);
    print(key);

frame/separated.ts keeps one row for each field with its root, position and native name. A row holds for the native block that declares the name. expressions/separate.ts writes the declarations at the first operation of the event, in the order of the list, once. The write of a store is the access of its install event. The fields that this event names therefore leave their holder before the native write, together with those of the replace event. A read or a write below the field starts at the native name. A store of the whole root hides the rows of that root. The end of the root as a whole ends each field that has an end of its own, in reverse order of the fields, and starts at the native name for a separated one. A root without such a field needs no statement.

A name can be written only as a statement. When the value of the event has already been formed and its effect changes the same root, the value gets a name first. A use with Use.separated and no row and a separation of an unassembled receiver are writer errors. Neither can fall back to the holder.

Use every entry before Event.releaseFrom. In the remaining entries keep
only fields whose type has a physical end in this target. These entries
protect the original scheduled release even without a source read.

When a holder occupies an Option, its selected fields have the same
occupancy at separation. Reserve their empty slots together. Take the
holder once if present and put its selected fields into those slots.
An earlier consuming arm leaves all slots empty. A later read or write
projects the occupied field. A move or scheduled release takes it.
Retain the original guards, reverse field order, failure routing and
replacement boundary. Neither separation nor a missing field on a
vacant arrival is an additional end.

An occupied holder may separate inside one arm and end after the arms
meet. For a guarded field crossing a native block, declare one empty
slot beside the holder. Populate it only at the shared separation. The
sibling arm starts with the incoming names. On completion of the choice
make the surviving slots visible in the enclosing block for the common
guarded end. A whole replacement hides the old field names. A later
separation of the new installation can use the same empty storage.
A location for a field never authorizes a read or an end by itself.

A published field slot identifies a possible location. A sibling may
have installed a different whole owner. At the enabled end consume the
intact owner when its slot is occupied, otherwise end the separated
fields. Use the same failure continuation for either representation.
When a call consumes an enclosing holder with stored references, take
its value at input evaluation. Keep the call result, including failure,
and explicitly assign the vacant option after the invocation before
dispatching that result. An assignment while the old input remains live
cannot end its loan. At a split clear the whole
slot on both outcomes of its presence test. This ends the old Rust loan
before an access to its backing, even if another arm later needs the
whole slot. Rust cannot infer this from a call through a mutable
reference. Do not add a source separation or a new liveness flag.

When the ends of two or more fields can fail, every one of them runs and the last failure is the result, as for a whole holder. endFields then writes an Endings of its own around them: each field ends with Remember, and the failure block of the holder follows. Inside an Endings that is already open the fields record there. An installation that is common to a success and a failure needs one Result of the old value, so a separated holder with two failing fields takes the two ways apart.

### Unions at a delivery

The form of a value comes from its own type and access, never from the consumer.

| Given | Wanted | Text |
|---|---|---|
| Union lent, consumer reads one arm | the arm | The payload of that arm out of the loan |
| Result of a call whose signature names a wider or narrower union | the type of the expression | The arms of the result, converted once after the failure check |
| Place reached through a loan | an owned union | The arms are copied out of the loan enum |
| Owned place of a reference type | `Option<&T>` or a loan enum | `Some(&place)` |

### Choices with one possible arm

When a comptime test excludes one arm of a conditional expression, only the selected arm is written. Its statements stand in the current block. The test is written only for its effect.

### Values that nothing reads

`observed;` on a loan has no effect and no owner to end. It is written as `let _ = *observed;`. A part of a decomposition that nothing reads keeps its authored name, because the name decides when the part ends. The `let` carries `#[allow(unused_variables)]`. A function type that is stored and never called keeps the variant for the stored value with `#[allow(dead_code)]`.

### Checking emitted outcomes

Follow [Checking emitted outcomes](../../../shared/design/hld/writers.md#checking-emitted-outcomes). Open body.emission(cleanup) with the same projected cleanup used by the writer. After writing the block and before accepting the routine, check the record, also for a task, a sequence, an arrow or a selected device routine. Never mark a signal during selection, preflight, inlining tests, lookup or cleanup comparison. A failed check is an error in the writer. There is no second emission attempt.

The operation that commits a native construct registers its own edges in frame/events. At Call.invoke, writeCall accounts for the delivered native result on an unchanged completion. Nonempty work stages the result before proceeding. An impossible completion leaves no value to address or project. Keep the diverging operand and its preceding effects alone. Use the active context index or its exact projected NativeGroup. Within a finalizer use the current Waiting.entry arm. A native join serving the selected group accounts for its members together. No representative can speak for a different group. A suspension selects the checked case on the wait point, with the corresponding context on its other points.

| Signal | Responsible writer |
| --- | --- |
| completed | Shared supplies sequential completions, including ContinueHere. Explicit completions, including a finalizer residual, belong to proceed, point, residual or delivery. |
| yes, no | The written predicate or pattern supplies each selected native branch independently. An impossible arm uses impossibleSignal. |
| left | The transfer, implicit loop edge or fused return that actually leaves the interval. |
| failed | The checked expression, index or split, sequence request, await or selected shortcut. Use nativeSignal for native propagation and writtenSignal for an emitted error branch. |
| exhausted | The traversal or resumed request supplies its exhaustion edge. |
| closed | The emitted pause, initial close or fused close path owns only its selected close. |
| replacement | The selected store or shortening operation at the point where it writes the projected entry or the direct native operation. A failure check has no effect on this signal. |

Register yes and no at the decision that emits the test. Use the point of Store.condition, the test operand of a Branch or Loop, the left operand of a short circuit or coalescing expression, the test of a conditional, the keys and guard of a comparison arm, or the decision of the cursor. The empty cursor arm rejoins the request decision after exhaustion handling. A normal rejoin has one completion. An abrupt arm bypasses it. A loop takes the true rejoin before its body. A false test leaves the loop. Never discharge signals by sweeping the events of a completed node. Check omission of an empty break independently of ordinary sequential fallthrough.

A shortcut owns the exact native statements it replaces. Record the component invocations, returns, wait delivery, close and sequence fallthrough at commitment of the common chain, caught return or terminal wait. A discarded alternative in a planning check owns nothing. Test the negative case with the shared emission fixture. Omit just the clearing call's replacement in a generic constructor after all the reads and require rejection. Keep the native trace of the ordered releases as a separate check.

The native join of a simple continuation or conditional serves every group in which the very same emitted construct supplies the edge. Check that signal in each group independently. No native continuation accounts for a projected change, an end or a different kind of transfer. Shared owns the obligations of unreachable phases and nodes. A constant Rust match supplies the selected key comparisons and their literal operands. The explicit bounds branch of a pattern owns its failure path. The native Rust iterator supplies the ordinary exhaustion edge. A cursor or producer has explicit request handlers. Close uses the selected closed signal on the pending event or, for a suspending request with closed on the request itself, on that request. Never substitute the request's failure. On leaving a traversal apply its selected onBreak completion at the exit of the native loop.

With a comparison switch, writeKeys nests the keys of one arm. Each miss enters the next key. A hit bypasses later keys. Before a separate Arm.decision, complete reached key tests from innermost to outermost on their normal joins. The joint test, or a single direct key, chooses the guard or body and the remaining search. Complete an enclosing guard or arm test only where its selected path rejoins normally. A native match uses labels for these operations.

A return with a selected Install before Leave first evaluates the returned value, saves the payload and publishes the installation's changes, then follows Leave. A trivial publication still allows direct tail delivery. Read the named phase on this return itself. Do not infer a guard from the operand or a neighboring statement.

Use Signal.outcome on an outcome signal and Signal.replacing to distinguish the entry key. A delivery may name an unreachable resume, for example after waiting for Task<never>. Stop there before recording or emitting that continuation. The wait itself, failure and close remain separate.

At the native match arm commit, pass the original zero-based arm index to emission.labels(body, cleanup, id, index) once per constant arm. The subject, guard and arm body retain their own operations. Do not register the default or a dynamic comparison with labels. Emit a diverging arm for a supplied but unreachable block when Rust requires that alternative.

### Constructor paths with a mixed receiver

A constructor returning its own receiver through a finalizer keeps the receiver in place until the final return. Check the selected ReturnResult payload against ConstructorBody.receiver. The pending selector carries the continuation, with no second copy of the receiver. A finally block that updates this.n writes the same constructed object that the caller receives. If an error in the finalizer replaces the return, its selected end consumes that same home. A return, break or continue cannot leave the finalizer. A return of a separate value still travels in its pending payload.

At a selected completion with Outcomes.conditionalReceiver mark the receiver and its separate field homes as mixed in the native tree. This mark applies to the declaration and every use, including earlier loop entries. Record it in the one body visit. No target walk of predecessors is needed. A choice of a cleanup whose one side ends a separate field of the receiver, while the other side ends nothing, marks them as well: the assembly behind it then has fewer parts on one way. If neither supplies this fact keep plain Rust locals. In that case a first write to a separate field uses the field's Event.priorWrite, and assignments of the completed receiver in independent branches are each an initialization.

In the mixed case each declared home starts as a mutable Option with no occupant. Record a Part with both identities, the field spelling, the ordinary split or whole choice and the requested access. For a read or a mutable address match the receiver by shared or mutable reference. Select the member of the existing receiver when present, otherwise the occupied separate field. Use Installed for a direct field store. Evaluate the right side once into a local, assign the member in the present branch and install Some in the separate home in the other branch. Nested projections use the selected address. A release that consumes a separate field takes it from its home: Part.taken prints `part.take().unwrap()`, because the receiver is absent on every way that ends its fields one by one. For an indexed or mixed replacement use the same adjacent Install exchange rule in §4 when the old value cannot be moved out.

At each selected completion assemble only when the receiver is absent. Take the field occupants in declaration order into Some of the constructed value. A later assignment, call or end sees the same intact receiver. A successful return takes that whole value. Keep the assembly at the shared event even when the store has two native arms. A completion never rebuilds an existing receiver or ends a moved field. The native tree has no Joined or Separated expression. A late call cannot choose the assembly point or take a whole value apart. Test a constructor with a call on the completed arm and a subsequent common write on both paths. Include a completion repeated inside a loop.

### Conditional storage of named owners

A projected nullable field that has its own release duty already has an
empty Rust representation. Moving the entire field takes its Option,
just as moving a selected arm does. Leave the enclosing owner in place.
The selected guard alone decides whether the field must end later.

An owned input replaced during the call may carry references with a
different lifetime after replacement. Keep the signature lifetimes at
the boundary. For such a binding, move the input once into a local with
inferred content lifetimes, using its occupied slot when one is required.
Do not tie otherwise unrelated input lifetimes together.

Every waiting return belongs to the finalizer entered by its protected
statement. Resolve a displaced return by its payload binding in the
whole waiting context, including when a nested finalizer fails. The
payload left its original local on entry to the owning finalizer.

For a named owned binding with an explicit end and Storage.conditional, use an Option slot from declaration to its final end. An input arrives in its normal ABI and enters occupied storage at routine entry. A declaration starts empty and each completed whole installation fills it. At an ordinary whole read use a shared or mutable reference into the slot. At a whole move or an enabled end take its one owner. A projection keeps its enclosing storage in place. A selection of a whole store names the slot itself. Keep the authored name on both the argument and its local storage. A change to physical storage must never become a second authored write. The same rule covers mutually exclusive moves that reach different contexts of one finalizer. Storage.conditional alone grants the extra slot. Preserve the existing saved operand and pending payload conventions for temporaries.

A read-only function parameter borrows the supplied value for the call.
Do not lengthen the content lifetime to static just because the supplier
at this call carries no loan. An earlier value of the caller's binding
can contain a local loan. Owned or writable inputs continue to use the
independent storage proof.

### Lifetimes of Rust fields

Keep the shared loan facts for all source obligations. For the Rust type parameter use the selected field representation. A mutable reference, slice, read trait object, borrowed closure environment or stored address needs a lifetime. A scalar read or a plain function pointer stored by value has no Rust reference. Read variants use their selected arm representations. Propagate lifetime use to containers through the published TypeContents.named graph, omitting signature-only parts. The aggregate declaration, nested type, inherent implementation and any release implementation use that single layout answer. A record of two read parts that are represented as a number and a function pointer has no lifetime parameter.

The routine and the callable type use the same Result.origins. The receiver occupies native input zero when present. Bind the result lifetime only when the native representation contains a loan. Bind only the inputs named by that result, including the inputs of a constructor that stores a reference. A returned reference is already the address of its referent. A subsequent loan of it preserves that address. An owned constructor result can require a native lifetime even when its actual fields have no incoming loans. For example, a callable field initially holds a plain function but the selected enum can also hold a reference. In this case emit an independent result lifetime, as in fn new<'a>() -> Holder<'a>. No input receives that lifetime without a selected origin.

For each contributing input distinguish a direct origin from a carried origin by Result.origins.at(i).carried. InputLoan.bound names a contributor. InputLoan.carriedOnly means every origin from this input names storage inside it. At an outer native reference in that case leave the address lifetime elided and bind the inner storage to the result lifetime. For example, a cursor's next takes &mut Walk<'a> and returns Option<&'a A>. Its exclusive borrow ends with the request. A result loan from the receiver itself keeps &'a mut. Preserve the outer lifetime when both forms occur. Use the same rule for routine inputs, the callable type and typed adapter inputs. This is a property of the type occurrence, never a mutation of the cached record type.

### Native type names

Select storage and end obligations before any child. Request the Rust type spelling at a typed declaration, field, signature, variant, conversion or public export. A local whose type Rust infers needs no explicit alias. Keep name demand separate for the owner and read representation of a tagged union, even in a library. A type alias for a plain function pointer needs an actual reference or public export. Register uses while writing each consumer, before choosing its declarations. Never scan or edit the printed program.

Calling an inferred function pointer uses only the local. Calling a stored closure uses the call method of its named Rust representation. Where a signature or conversion names a pointer alias, retain that alias independently of invocation. Register public entry signature types before writing the type module.

### Direct and converted callables

A captured read of a union stores the same native view as a read parameter. Use the selected capture type and mode at initialization. Apply deliverUnion once to an owning source and forward a matching stored view unchanged. The environment and callable enum both need a lifetime for a read union with any address-bearing arm, including Option<&T>. Ask viewAddress about the selected representation during environment layout. A read union of scalar values needs no lifetime.

A stored callback can hold a borrowed supplier through a function conversion even when the wrapper captures only owned inputs. Propagate the Rust lifetime along supplier-to-view edges and from a captured value to each stored environment in the same storage graph as aggregate fields. Give the capturing struct its own lifetime whenever one of those fields needs it. Keep a direct-only environment out of the stored enum. An independent field retains its proved static instantiation.

Use Selection.environment(id) in field order for the capture count, types, passing modes, lifetime and ownership of the environment, including a closure without a host invocation. The selected host body supplies the mutation of its bindings where that body is emitted. Read the current body's signature for the binding of each capture inside a routine.

Read Storage.movesOutOfCapture on the closure body's corresponding signature capture. The environment type and construction use the same capture index. For a whole owner that can leave a still live closure, declare the field as Option of its native type and initialize it with Some. Reuse the ordinary vacant owner operations for its binding. Read or update a field through the occupied contents, take the whole value once on a move, and restore Some on a whole installation. The existing Option release implementations and recursive queue visit only a present owner. Capturing by move alone, moving a field or consuming a once environment keeps the direct representation.

Storage.interfaceLoan requires stable object identity for the selected interface view. The native reference already passed for an object input supplies that location even for an immediate call. Forward it to the trait view. This fact alone changes neither the lifetime nor the ownership of a capture.

The declaration selects native storage once. A local with Storage.directCallOnly initialized by a capturing FunctionValue binds its concrete record. Use the same record in a Rust async local across a wait or a yield. Select this representation only from the callee binding’s directCallOnly permission. Callable.known and Callable.exclusive cannot grant it. A selected end releases the concrete capture record in its own home. A call of a `once` function takes the function by value, as `fn call(self)` or as the record itself, and the body ends what the function holds. Shared cleanup retains the saved function on an exit before the invocation and transfers it at the invocation. The enum of a `once` function has no variant for a spent value. Record both the producing expression and its destination binding in the current Frame. Keep all capture evaluations, observation and handoff in their published order. A call through that binding uses the declared closure item with the record as the first argument. Use the same receiver mode as the item's declaration. The invocation still owns executor passing and failure handling. A value forwarded to another function, returned or put into a collection keeps its selected callable representation.

Keep a direct closure receiver at the declared Rust mode. A selected loan of the environment is the receiver itself. Apply the declaration's mutability to that one address. A direct item takes the executor of its selected body. A stored value uses the uniform entry and only forwards accepted arguments to each supplier. The uniform callable representation may cross in either direction. Include the native owner and call pair (Bound) only for an exposed callable that Outside.gives permits the program to receive. Internal driver and foreign callback adapters construct Stored with their concrete native closure. They need no additional public constructor. Keep Outside.crosses for the choice of public representation.

A DispatchSlot uses the requirement at the receiver type and position. Its declaration and its caller both use Layout.plainMethod. A plain signature yields its result directly. Only a Result signature can unwrap a call proved infallible at that site. Apply the same distinction to function values.

Register a stored capture variant at construction. Finish arrow declarations after the module writers have registered their constructors. Do not emit a case just because a capturing body exists. Keep global constant registration before any body can read a lazy constant.

Dispatch.callableCount, supplierType and seenType give the complete list of direct callable conversions. The seen type needs a Rust enum if it must carry a distinct supplier. One case wraps that supplier's representation. Widen constructs the corresponding case, the call forwards the supplier's prefix of the arguments and the end releases the same value. Only native layout properties such as a contained reference lifetime and a mutable receiver travel through these fields. Do not add transitive cases, infer suppliers from signatures or discover conversions from emitted expressions.

## 3. Children and effects

For a nonmanual declaration with an initializer emit one Rust let. Use Hold.annotation for a native type required at a coercion or inference site. A record literal with phantom parameters carries the selected receiver arguments on its path. Its fields cannot determine those arguments for method lookup. A declaration and a saved operand both use the actual binding type. An optional absence, an empty list or array, a filled array, a boxed interface and a function item coerced to a pointer need that type before subsequent uses. A saved closure record that has a concrete direct target keeps its own type. Do not assign a type to a mutable variant projection. A read binding whose initializer is a name with a changing loan reads through that loan (`let a = &*d;`). Rust would move the changing loan, and a later use of d would fail. A place replacement accepts the destination element type at its incoming operand. Convert a union there before calling std::mem::replace. Defer the binding only for an uninitialized declaration or a home whose occupied state must be represented. For a terminal return through an uninterrupted chain of NoWork entries with no changes or samples ending in Arrive, the Rust return consumes its operand directly. Materialize the pending payload before a cleanup action or a transfer through a finalizer.

Choose a fixed array pattern from the source type. A field number on an array identifies a position, never a struct field. Write one underscore per omitted position and bind the fixed suffix with `tail @ ..`. Move that suffix into the owned list via `Vec::from`. Dynamic lists use Destructure.count, Destructure.skipped and element acquisition points. A fixed array with a skipped owner also needs the iterator form so omitted elements remain available for the selected end. In either iterator form declare all destination homes in the consuming block before assigning inside the iterator block. Only a native binding pattern declares destinations within the pattern. A whole spread (AppendRange.whole) uses the selected list operand directly. A subrange keeps its evaluated bounds and view. Choose a native match only when every arm supplies plain equality constants representable as Rust patterns and has no guard. Each arm owns one run of alternative keys. Otherwise evaluate the supplied keys and guards in source order.

The [statement dispatcher](../lld/src/emit/statements/statement.ts) and [expression dispatcher](../lld/src/emit/expressions/expression.ts) give one named implementation per kind, in the common outline. They visit named children in their specified order once. The Rust tree can share a resulting block. Reusing a block never means evaluating an expression twice.

- Sequence owns its lexical block including entry and fallthrough. Declare publishes its duty at completion. Evaluate consumes a discarded owner at its given end. Destructure binds the subject once, then handles fields, holes, defaults, PatternCheck and acquisitions in order. A rest is a new owned list. Split issues the two supplied disjoint views together.
- writeUse handles observation, save, selectors, support, access, activation, decision and handoff. selectPlace computes the address components without activating an early exclusive borrow. A delay saves a value or selector at its given point. An elided comparison still evaluates both required operands. Proven, AlwaysCheck and TestOnly govern the comparison. On a failed check use the indicated fault site and disposition.
- Projection enters the base before a selector. Scalar and Compare evaluate left before right. Prefix keeps each effect in the child. Conditional, ShortCircuit and Coalesce evaluate only the taken child. Each explicit arm includes its selected conversion. Emit it once. A bare Coalesce whose output type equals its left keeps the original option on success, using value @ Some(_). Otherwise its success binds the payload using Some(value). An explicitly widened present arm is a Conditional with its own cast. Construct installs each completed part at its own point. AppendRange respects remaining capacity and uses giveTo solely for its named store. Interpolate converts each part before entering the next.
- A call visits callee, receiver and inputs in order. Complete every failing native conversion while the caller still owns the prepared values. Pass the precise supplier for each callback argument, excluding the receiver. Apply deferred or simultaneous rights at their selected cuts. Handoff commits the prepared values once. Invoke is the first callee operation. Never clean a handed-off operand in the caller. Distinguish admission failure from failure delivered by a task.
- Store and Update select the destination once. Evaluate a conditional store's right side only on the writing edge. An update observes old before right. When Update.saved is present, put the observed value there before entering right, including across await. Compute at the selected width. Failure up to replacement leaves the destination in place. Replace consumes old once. Install the prepared value even on old-end failure where required. The new duty begins at install. Fallible replacement uses safe take or independently held storage. A Rust assignment cannot express a failing old end.
- Branch and Choose keep guards and dynamic keys in test order. Use match only for compatible tests. Retain a single shared body for repeated labels. A Loop assigns labels to the selected continue and exit positions. A continue can enter a step or a post-test. Traversal visits source, request, deliver, body, exhaustion and close. Use native for only with compatible acquisition, access, source stability, completion and close. Use a Rust for loop when ItemDelivery.sourceUnchanged is true and the index is absent. With a changing list, reread its length at each request and bind the element before the body. Label a loop only for jumps that must name it. Prefer one Vec::with_capacity using the first supplied range length and the fixed elements. Evaluate preceding initializers before observing the range. Never hoist a later spread across earlier effects. No second producer entry.
- Protected owns the handler and the one finalizer. Route every exit from the protected scope through its selected entries, including a failed end reaching a catch. An inner catch cannot displace an enclosing saved transfer. ReturnValue, ThrowValue, BreakLoop, ContinueLoop and CloseBody all enter depart. Offer uses the active request context.

For a switch with constant patterns, evaluate the subject at the match and do not save it for subsequent comparisons. The miss body is the default, even when also listed among the arms. Without a native match, evaluate the checked boolean test of each key directly. Never add another comparison around a shared test. For a store whose sole action is an unconditional installation with no earlier change, consume the prepared value at that action directly. Preserve a separate value when there is an intervening end. Catch, close, return and suspension all compute a payload before any end that could consume its inputs.

For a constant text switch, match the subject’s as_str() against the given string literals. For dynamic keys consume the subject use once, including its save. Give a saved read of a union the loan representation declared by that binding. Keep its original tag for predicates even when a key reads the same binding with a narrower type. An individual value key projects its named member from that storage before comparison. Use the read’s declared binding type for the stored enum and the read expression’s type for the projected member. Do not infer a new arm from the earlier tests.

Discarding a value preserves its computation. Do not emit an isolated None literal after its effects have already been written. An unused borrow is explicitly discarded. Evaluate a discarded global as let _ = followed by its expression so a bare static path never appears as a statement. For an evaluated local whose value must be consumed, move it into a scoped discard binding so its lifetime ends at the statement. A record pattern uses Rust shorthand when the field and binding spellings coincide, retaining any required mutability.

A Sequence directly nested as a child of another Sequence keeps braces exactly when some selected Binding with a non-null declaration has Binding.scope equal to that Sequence.scope. Frame indexes these declaration scopes once per body. Compiler temporaries do not establish lexical shadowing. A grouping for destructuring with all bindings in the parent stays flat so that subsequent uses see the acquired values. A later statement in the parent must see the parent's bindings even if an inner declaration used the same spelling. Emit the inner block as a scoped Group. Bodies of branches and loops already have braces. Groups used only to splice a protected body or a continuation into its enclosing block stay flat.

### Read delivery and predicates

Use.access selects the source operation. Use.mode describes the receiving representation. A CopyValue with read mode and an address representation can pass an already selected reference directly if no saved observation is required. For a through-loan projection keep the pointer. For an owned place take its address. A saved observation across a potentially invalidating evaluation must still take its own copy before handing out the address. The same rule applies to a copied scalar, except that its read representation is by value.

An empty tested set never matches. For a non-union input use membership of the input type in TypeTest.types. For a union, compare only the selected members that can inhabit the tested type. A constant predicate still evaluates its input. StoreCondition.presence tests the occupied state of the original place with is_some before applying the required polarity. Its right side remains inside the selected branch.

Resolve the Rust representation of a read once in places.readAddress. For a declared generic call,
use its checked result binding just as for a call through a value. A generated copy yields an owned
value. Keep a reference inside an optional payload at its own level. A variable can already have a native reference. A field reads the selected field content mode. A call reads its closed result mode. MachineTarget.projection is an actual native loan even for a scalar such as inspect(cell) returning &i32. Ordinary scalar reads use the layout's by-value representation. Copying a native loan into a value dereferences it once. Copy a non-bitwise referent with its ordinary clone. Equality and ordering borrow the dereferenced places directly, including a result loan and a loan in a field. Keep a delivered reference for a reference consumer. A saved operand uses the representation of the save.

An immutable scalar read or scalar literal with a redundant value save needs no Rust local. Substitute only for an implicit copy with no conversion, of the same scalar type, where the source retains the same value. Exclude mutable inputs, references, captures, values with a required address, and saves with their own storage obligations. Preserve observation, handoff and every signal at their original points. Leave every other snapshot in its selected position.

### Named operations and successful delivery

Use the point of the operation that is being emitted. Literal.install and FunctionValue.complete follow the value. Scalar.compute and the handoff of the operand of a Cast own the arithmetic and conversion check respectively. A call checks Call.bounds where present, hands off its arguments, then consumes failures and replacement at Call.invoke. The successful result crosses Use.observe only when that event is reachable. An abrupt prefix still evaluates the effects before its diverging result. It has no address, save, conversion or transfer on a path that cannot observe the result. Print a discarded unary operation with an explicit wildcard binding. A diverging call already has an empty match and requires no second unreachable instruction or lint exemption.

Use.convert belongs to this input between observation and handoff. Finish the conversion once at this point, before a later input can fail. Retain the input's backing, support and mode. If two roles share a point, execute its completion once. For native cursor delivery attribute both the declaration and installation of the item to its own source name. At traversal exhaustion use Traversal.exhausted. Each explicit departure uses its own leave. Only ReturnValue has a separate optional install. Fused returns admit only transparent staging, replace both operations and record both points. The combined terminal await has a successful native delivery at the request as well as its failed and closed alternatives. Keep the supplied resume case distinct from the request.

For a declaration or a choice arm the caller passes the exact installation point to writeUse. If the consumer owns Use.handoff, that consumer alone performs the completion, after binding the value or placing it in the arm. In particular a declaration of `maybe() ?? fallback()` consumes the selected arm before the declaration ends its optional source. A distinct handoff with cleanup needs its unsaved value evaluated first. Materialize that result once before proceeding, as for a conversion with work. A saved result is already available. Use a published save when present. When save is absent under 134, preserve inline evaluation except for such a native order or lifetime requirement.

### Selected and excluded children

Use Statement.reachable and Expression.reachable at entry. Omit an unreachable statement, including a handler with no selected incoming error. Preserve each evaluated test and its effects. When Rust needs a value for an excluded expression arm, emit the diverging expression unreachable!() without visiting the excluded subtree. Do not recover reachability from literal tests, events or presence of a selected callable.

Loop.exhausted is the Leave of a false repeated test. Evaluate a reachable predicate at the head or after the step as specified. A pre-test with a single direct empty break can use while. For a pre-test that needs other work emit a loop with the preparation and false branch at its head. For a post-test emit the false branch after the body and step, including on continue. On that branch consume exhausted.left through the selected departure and its pending groups. An impossible false edge keeps the predicate's computation and has no break. An unreachable post-test has no computation. Explicit breaks have their own Leave. Only the common destination runs at onBreak.

For a missing else or switch default, consult the no outcome at the supplied decision of the test or final arm. Emit a diverging fallback for Impossible. Preserve an ordinary empty fallback for a possible miss. Keep every evaluated test, including its conversions and errors. The completion of a statement block comes from its selected fallthrough in statements/exits.

Each cast converts from its input expression type to the cast expression's own type. In a union remap, include only members also present in that destination, with absence represented separately. Emit a diverging remainder if the source included excluded arms. Construct Some only for the actual payload of an optional. A later conversion belongs to the later consumer. Use the stored binding mode for a read of a local, the result use for the cast and the selected signature for each argument at handoff. A read view already holds the selected payload representation, so matching the view must not introduce a second layer of references. Moving a narrowed place chooses the owning source and target tags. Borrowing an owned union matches its address and copies only read scalar payloads. Type tests and projections inspect the same stored representation. Where a narrowed argument is a single arm, wrap it once in the union named by the receiving parameter.

A SharedField member without a field index is excluded by the shared check. Emit patterns only for indexed members. A partial match needs a diverging default. An absent ArmPath names no payload. Lend the containing optional place when the right requests change there. Keep the absence value for a read of the arm.

Use the binding type as the consumer of its initial value, just as for subsequent stores. An untyped None, an empty array or list and an array filled with absence require the declared native type when the initializer supplies none. Supply the consumer type at the first binding of a boxed interface so coercion happens before later uses. The same demand that prints an enum owns its published variant metadata. Never describe a representation the crate lacks.

### Native places, inputs and checks

ThroughLoan reads the representation of the selected base. A read loan of an integer, boolean or character is a Rust scalar. Use that value directly. Dereference a native reference, including a mutable reference to a scalar. The corresponding place projection uses the same rule. The language loan alone cannot introduce a Rust pointer.

The outer Use owns the requested access. The intermediate base of a Projection can have Read mode even when the final payload has Mut mode. Evaluate the base and all selectors in order, then use the granted Location and its saved selectors for the writable place. Select a writable arm through a mutable match on the original owner. A consuming projection may move the payload. The representation of a stored field comes from the field declaration, independent of its current use.

At a Deferred grant the child named by Deferred.child must have been observed before Rust forms the earlier borrow. Keep the earlier place and its saved selectors intact. Evaluate the intervening value arguments up to and including that child in order into locals if they have no saved observation. A later deferred place still waits for its grant. A native call such as std::mem::replace must receive the prepared right value, even when it only reads the destination. Use the same preparation as for a later failing argument after an owned input.

For Simultaneous.children record the common grant at handoff on the native arguments. Only granted loans into the same Rust root can share get_disjoint_mut. Its argument order follows those operands. Keep equal outer indices together until their first differing index. The fixed shape of an element comes from the type of its containing array, independently of whether a bounds check was necessary.

For a reference class compare live references with core::ptr::eq. Materialize a fresh object in a distinct local before borrowing it so that Rust cannot promote identical literals to the same static address. Both inputs retain source order and ownership. For a loan to a trait object preserve the concrete reference for coercion and record it as a reference at its next consumer.

Store.previous names an earlier observation for an operator call. At previous.old put the prior contents or their required address in previous.saved, according to that binding's mode. Do this on the writing arm, before evaluating the right side. Supply the installed value in the destination type. Use the declared type and passing mode of each formal parameter at handoff, including a literal or temporary that has no source place. Preserve already supplied references and distinguish them from values saved before a delayed loan.

For a direct selected projection with a loan and no Use.place, a single supporting right for the entire result can identify its backing. Use the checked right and its saved selectors. In particular a fixed constant index can be the complete backing of a deferred argument. Preserve the selected place until activation, even if Use.save names a home for it. A copy saved before a change still owns the copied value. Record mutation on the local that owns the projected backing. Never select one of several possible origins.

Each value-producing arm of a conditional and the fallback of a coalescing expression uses the expression’s declared result type as its consumer. Perform any union conversion inside that branch. Preserve diverging arms and all observation effects. For a constant type predicate over a literal absence there is no operand work. Rust can use the boolean directly. A predicate over an evaluated expression must retain its evaluation even for a constant answer.

At a projection or split, emit the supplied BoundCheck at its own event before forming a native subscript or either slice. Take index and length from their selected locations or constants. For MeasuredLength use the selected base once and save its count in the specified binding. Use the event site for the fault. Omit only the comparison under Proven or disabled TestOnly. A failing check uses the same departure rules as a failing call and returns unit on success. The resulting access uses safe native indexing.

For a machine list operation the selected MachineTarget.type names the list. At handoff use its element type for the inserted value of push and insert. Apply the same union delivery as at a typed constructor element. Receiver, indices and source ranges keep their own types. A null-producing call runs once at observation. Use None of the destination type when publishing its absence instead of giving the later consumer an Option<Infallible>.

A choice of a decided coalescence keeps the stored view of its left operand, because no arm was built. A binding whose value never arrives has no declaration. The parts of an object that never becomes complete keep their effects and get no name where they have none.

### Native coercion sites

The native interface object has one representation chosen in typing.ts. An unsliced owned value uses Box<dyn View>. A read uses &dyn View. When Layout.lifetime names storage that can contain a loan, bound the trait object too. The box owns the implementation, which can still refer to its input. A return from make(row) that may hold a borrowed row is Box<dyn View + 'a> with row: &'a Row. An independent local uses Box<dyn View + '_>. The release implementation accepts the same object with any such lifetime. A borrowed object uses &(dyn View + '_) or the corresponding named lifetime. Keep the static bound where there is no carried address.

Use the same object row for the result, input, local, field, list element, array element and variant payload. Carry the named lifetime through containers and preserve the object path as a type reference for public renaming. An owned object and a borrowed object use the same lifetime decision. Only the wrapper differs. Do not infer loan storage from the current implementing class, a call site or the spelling of a printed name.

At the point that creates the loan, use `&*owner` for a box, including a saved owner. Forward an existing read reference unchanged. A mutable interface loan addresses the box itself so that replacement can install a different implementor. Keep the selected slice representation and concrete-to-interface cast separate. Apply this rule once for immediate observations and at the grant for deferred observations.

A collection of different implementors, or of distinct free function items with the same function pointer type, needs its Rust element type at a coercion site. Type the initial staged elements of a list literal from the receiver's element type when that type is an interface or function. A fixed array or vector initialized as one binding uses that binding's type for the same cases. Preserve a callable's selected environment representation. A value of the absence type may itself carry evaluation effects. At widening, evaluate that source exactly once, then construct `None` at the destination type. A literal `None` already admits this inference. A saved absence, a call that returns absence, and a selected place must not be reinterpreted as an optional payload of a different Rust type.

A loan projected from an already borrowed union contains a reference to its payload. Reborrow that reference directly. Only a native owned interface box needs a dereference to reach its trait object. For Rust comparisons normalize saved and direct read operands to places of the same value type. Rust borrows both places. A module static is never moved into a temporary. Borrow its location when a read needs staging and copy its value only for a selected independent copy. For a module constant with a bitwise, non-lazy representation, use a Rust const if Selection.constantLoanEscapes is false. Preserve stable static storage for escaping loans, address-bearing owners and lazy values.

### Stored and delivered union representations

An IfValue at a native union binding uses the declared representation for its type annotation. A choice can have no type-bearing arm if one branch diverges and the other is None. A coalescing Lend of a stored optional still borrows the owner when the result is a value. If the payload is implicitly copyable but lacks a bitwise Rust copy, obtain its owned copy from that loan. For a stored view clone the selected reference payload. For a borrowed place holding the native owned optional, clone the optional once before matching. An owned transfer and an already saved owner need neither copy. This applies equally to a static and a selected list element. If the present arm of a coalescing read lends a member of a stored union and the fallback owns its value, name the fallback in its arm and lend that name. Both arms are then loans of one type, and the present value is not copied.

Widening absence preserves evaluation of its producer. A literal None needs no evaluation. For a computed absence bind the evaluated source once with its declared native absence type before producing None in the destination type. This also constrains an earlier unspecialized None through an intervening native temporary. An independent saved absence already has a type at its binding.

A use describes the requested delivery. A binding, field or invocation result supplies the stored representation. Consult the result passing convention on the selected direct signature or the callable result binding for a call. An owned producer passed to a read parameter still produces an owner. Keep that owner through handoff and convert its arms to the loan form once. In the opposite direction, copy scalar payloads directly and materialize a borrowed payload only for an authorized value copy. Preserve the outer Option independently of the arm. Do not create a new owner for a noncopyable value merely to fit a signature. Publishing a public loan enum alias also marks its declaration as used.

For Lend into an owned Use.save, keep the produced owner at observation. Apply a required conversion to the save type before storage. When a Rust reference is required for the loan, address the saved owner at delivery and mark its home writable for a mutable grant. An end acts on the owner. A materialized union save supplies both Binding.type and Binding.mode at its consumer. An unsaved child or a deferred place still supplies its expression type. For example, passing a saved 3 to a parameter of type int32 | null constructs Some(3) exactly once.

When CopyValue observes a borrowed call result, use the selected result mode and its native representation. A returned reference points at the value to copy. Copy or clone the referent, never the reference. The source remains available for a following mutation. A plain value result still transfers directly.

A saved CopyValue holds the owned snapshot until the call takes its address. The receiving read mode does not turn that snapshot into a stored reference. For a saved read loan materialize its declared enum view before saving. Convert a known absence at the typed boundary so no unconstrained None temporary remains. A lifted call and its argument can have the same union type and still require different Rust representations.

At a saved union observation, materialize the representation of the save binding before Hold. Read the unsaved expression's representation at that point. On a later use of the saved local its binding mode is authoritative. In particular, assigning a Copy union parameter into a local through a saved operand must copy its payload into the owner exactly once. Reuse values/union.convertUnion for the conversion into the save as well as at handoff. When the source is a read view, perform that conversion instead of cloning the view itself. The selected access still governs whether the payload may be copied.

A native collection iterator yields the element representation stored in the collection. A read of an owned union element supplies a reference to the stored enum. Bind that reference as a temporary and remap its arms into the item binding's read representation at delivery. Keep scalar payloads by value and lend addressable payloads directly. Do this before visiting the body and without copying the enum out of the collection. Move and mutable traversals keep their selected access. This rule also applies to the indexed form. Match a reference directly when the input place is an explicit safe dereference.

### Selected arm installations

Enter the test once. Conditional, ShortCircuit and Coalesce take installs.yes on the true or present path and installs.no on the false or absent path. Write the chosen operand or decisive boolean in that arm. Stage the native result before a nonempty installation, then apply its selected changes before giving the result to the join. A present acquisition runs before the installation. Keep an unchanged result inline. The decision completion belongs after the chosen result, never in both arms. A materialized literal uses its install, a function value its complete, and a staged return its install before leave.

For an immediate borrow of a conditional owned save, a Rust block cannot return a reference to its own local. Put the uninitialized native declaration outside the outermost enclosing choice expression in the consuming block. Assign the owner at its original save inside the selected arm and then borrow it. Nested choices share that declaration boundary. A new loop evaluation has fresh storage. For an immediate conditional save requiring an explicit end, reserve a Storage slot at this same outer declaration boundary. It starts empty. The selected arm installs Some, and ownerValue borrows the occupied value. The projected end takes that value only where the supplied guard allows it. Frame.guardedSave records which anonymous save actually received a native slot. A plain saved temporary outside a choice remains a direct binding. The slot never changes the shared guard or the selected cleanup. No constructor, write, cleanup or evaluation moves across a test.

### Present arm acquisition

For Coalesce use the selected left observation once. When Coalesce.acquire is present, open a block inside the present match arm. Execute that point once before returning the bound payload or retained option. Preserve the selected fallback and evaluate it only on absence. When an optional reference supplies a copied owned result, clone only the present referent. When the payload remains a loan keep the reference. No later read of the original left operand may repeat the transfer. Exercise a Mark with an end log returned from either arm of Mark | null ?? Mark. Both paths must close one Mark.

If the left is already the selected present payload, use it once without matching another Option. If acquire transfers an optional saved owner which still has a conditional end, consume the saved Option with take(). This leaves valid empty storage behind the guard even on Rust paths where the compiler cannot prove the guard false. Do not take from a borrowed option or introduce a second owner.

### Native expression shapes

Read.acquire and Projection.acquire give the exact acquisition after successful place selection. Run its completion at that point. Observe and hand off separately at the published use points. A Prefix whose result diverges still evaluates all preceding effects and the result once, even when the parent ReturnValue has no reachable transfer. At a store whose replacement cannot execute, keep only the right hand side’s effect after evaluating the place. Keep the old value of a compound store in previous.saved before the right operand. Borrow when the saved mode requires an address. For a value snapshot copy a Copy type and clone a non-Copy implicit value such as Text. Leave the old occupant in place until installation.

Split uses the one checked runtime split or split_mut with its original site. An existing Rust slice result passes directly to the split, even when produced by a fallible call. For a mutable loan from a direct Read with no Use.place, the published wholeBacking supplies the native owner to mark mutable. Preserve the exact selected value of the Read. Evaluate the backing and index once. Handle a failed begin through its selected departure before either part exists. Only success may bind the pair. Preserve the backing for the handler.

A FieldGroup evaluates its input once. For each output in FieldGroup.parts create its home by the source layout position, even if the destination later overrides it. Follow fields for the actual installations. An empty parts list retains the single spread binding. InstallValue.source null uses the operation's already prepared result, also on the residual path of a failing end.

A never operand emits the diverging expression at its position. It has no subsequent loan, saved value or conversion. A tail block preserves the reference shape of its last operand. A conditional has reference shape when all producing arms yield references. A selected excluded arm that prints unreachable!() contributes no value. Group a match or conditional used as an infix operand, and a fallible cursor advance that prints a match on the right of let Some(item) = ... else. This keeps the closing brace inside the expression. Preserve such a result through observation. Keep an explicit binding type when an array initializer repeats an empty array or an absent value, including nested repetitions. In a native traversal that reads no item, use the wildcard pattern in the item position. Keep the spelling of every named binding that appears in the Rust body.

## 4. Scope and transfer

Use this exhaustive classification **after** projection, separately for every scope activation. A local replacement always has its own entry even when the surrounding region is absent.

| Projection                      | Form        | Required output                                                                                                                                                                     |
| ------------------------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| regions[scope.position] is null | No end code | No region, flags or artificial transfer object. Keep all specified control destinations and local operations.                                                                       |
| Region.form is Ordered          | Simple      | Initialize Region.initial on entry. Emit writeOrdered once with each OrderedStart.index entering the correct suffix. An empty order with state still performs the selected changes. |
| Region.form is GeneralRef       | General     | Initialize the selected flags. writeStep enters at the supplied StepRef and emits the Guarded and Action branches once.                                                           |

An entry starts at NoWork, OrderedStart or StepRef. NoWork still observes its entry changes and successor. At depart hold the pending reason and payload, active context, arrival and continuation. Read Entry.sample before changing any duty. Apply the projected first Entry.changes exactly once, including at a continuation, NoWork or a failed end. Events and departures do not own guard changes. Apply each unless condition as supplied. A disabled end skips its before changes too. Consume an enabled duty before invoking its end. No repeated clear on arrival.

Declare the projected region's flags at Region.enter, the owning Sequence entry. Emit an assignment of InitialFlag.value only when InitialFlag.initialRead is true. When it is false the declaration stays and the next selected change supplies the value. Request mut exactly when InitialFlag.initialRead or InitialFlag.rewritten holds. The first bit accounts for the initializer before a retained change. The second counts only successive selected changes. The flag declaration records this fact once and the native assignment counter skips guard writes. In particular two mutually exclusive first writes need no mut, while a common finalizer can require an initial value for a path that bypasses the assignment. The writer has no guard liveness calculation. If Region.enter is null, initialize them once in the fresh routine before the unopened close and the root body. Never reinitialize on resume. Use Cleanup.first(key) for the first effective entry of a transfer. Entry.success already names the effective successor or Arrive. Both preserve a guard-only change or installation. Rust performs no search for empty entries.

At Guarded use its supplied join as the exclusive end of both ordinary arms. Either arm can be empty. After the branch continue there once, stopping before any enclosing join. A null join supplies no common suffix. Follow each failed departure independently. An end combined with a following installation may consume only an installation inside the current arm. Never look through its stop, duplicate a join or search the plan for convergence.

For Ordered, preserve the last escaping error while running every remaining enabled end. With no end failure use Entry.success, another entry or Arrive. Otherwise take Entry.onFailure. Use lexical destruction only if the end cannot fail, Rust owns the same occupied parts, order and timing coincide on **every** path, no explicit guard update or payload transfer is lost, and no closer must receive a result. A Rust Drop implementation also forbids moving individual fields out of its type. Use explicit consuming ends when partial movement is required. Do not hide failure in Drop, panic, unwrap or an ignored Result.

For GeneralRef each StepRef names its own plan and position. Guarded uses the entry snapshot. Action applies before then executes EndValue, EndRange, EndOffer, ReleaseStorage or Install. Shorten an ended range before consuming elements high to low. A successful action takes its named successor. A failing action enters exactly its residual Departure, including remaining installations and ends. Install references the original Entry.install and runs at the designated point once. Read the named installation without entering its owner again. An entry holds the operands for its actions. Only an Install action performs the store, including on a residual failure path. Null local successor completes that entry. The arrival does no extra installation.

Emit a common Rust block for each shared suffix. A branch to a later join is a break with the pending typed value to an enclosing labelled block. Nest these blocks in the order of the supplied successor dependencies, with an outer block for a later shared destination. Inline a single fallthrough. Use a local enum for heterogeneous pending payloads only where a shared join requires it. No loop interpreting a list of actions and no cloning a live payload into divergent paths.

For a failure use Path.transfer.entry and the projected Entry.failure. EnterCleanup enters exactly the indicated entry and scope. Handler binds the failure at the named catch. Preserve the original site. An absent outcome denotes no such signal, Impossible has no executable edge, ContinueHere enters next, and Path takes its departure.

At arrive deliver to the designated Point, CatchAt, FinalizeAt or Finish. Preserve Waiting.pending, resume and enclosing close points during a finalizer. If it completes normally, restore the surviving continuation. When the finalizer transfers by an error, follow the supplied displaced-payload end and new destination. A return, break or continue cannot leave the finalizer. An await suspends in the saved context under CLOSE01. A yield in a finalizer is refused by FINALLY02 unless it belongs to another function. Yields in a protected body and handler keep their ordinary suspension. Use return, break or continue directly only when they cross exactly this work from a protected body or a local loop.

Bind the incoming error at the catch block itself with `let e = 'catchN: { … };`. Use the source declaration origin there. With no authored catch parameter use the labelled block as a statement and discard its value. Do not predeclare a local and generate a separate assignment. A later source assignment keeps its own origin.

Use the handler body key to associate a catch label with its error home before writing the protected block. CatchAt and the enclosing handler select that same label even when a source catch omits its parameter and the arriving failure has a hidden binding. At a call returning never, route errors normally and eliminate the successful Infallible value by an empty Rust match. There is no unit fallthrough to a following child or handler.

A handler needs a normal branch past the catch only when its protected sequence has a completed fallthrough in the current context. An empty completed outcome gives no such branch even at a reachable event. Follow only the public fallthrough. A protected body with no waiting route needs no dispatch. A pending return cannot remain local to the branch that enters a finalizer. At FinalizeAt break from the labelled body with the route and a Rust `Result<Option<T>, Failure>`. A return moves its prepared home into `Ok(Some(value))`, other control transfers carry `Ok(None)`, and failure carries `Err(error)`. Infer T from the return arms or use unit when none carries a value. Run the finalizer once. Match the route and payload together to bind the original pending home within its continuation. Forward it to the next supplied arrival in order. An error in the finalizer supersedes that continuation through its own selected path. A return, break or continue cannot leave the finalizer. A local return in a nested function or a local loop jump stays inside the finalizer.

For a call with a prepared owner still held by the caller, evaluate later required input observations before moving that owner into the argument list. A later failure can then consume the owner in the indicated cleanup. Mutable selections record a write to the supplied owned root, including a mutable loan. A write through an incoming Rust reference targets its pointee. Compare an unsaved copy by borrowing at the comparison. A save still snapshots the specified value.

### Publication and sampling

The completed outcome of Call.invoke publishes its result. Where that outcome has work, evaluate the invocation and bind its successful result before applying the completion and only then pass it on to observation. A failing invocation bypasses the publication. An already consumed shortening operation needs no second invocation. A projected occupancy guard has one plain local boolean. Initialize it from Region.initial, read it at the named sample and assign each supplied change. Shared omits changes that have no subsequent observation. No last-use search, discarded reads or diagnostic suppression is necessary.

When Use.discarded is true, Use.save is present and samePoint(Use.observe, Call.invoke) holds, the produced value is already the observed value of a discarded call. Evaluate the call once, take the selected failure path on failure, otherwise initialize that exact saved home. Complete Call.invoke once, including any end of the saved home. No value remains for Evaluate or the discarded effect of Prefix. Do not observe, address, save or complete that call again. A different observation keeps the ordinary consumer path. In `list.pop(); note(9);` with two tokens, release token 2 before recording 9 and token 1 when the list ends. In `const last = list.pop();` the consumer still receives the result.

### Replacing an occupied place

Rust forbids moving a vector element by index or moving through a borrowed destination. Apply the same exchange to a dereferenced mutable loan when the occupied place is being replaced. Do not exchange an uninitialized place. When the end has one immediate unconditional Install on success and the same Install on failure if fallible, use std::mem::replace on the selected element with the already evaluated right operand. The exclusive place stays occupied. Pass the displaced value to the named end. Run the shared installation completion once and retain the exact failure suffix of the end. Preserve sample, changes and before actions. This form requires a single installation with no intervening operation. Do not shorten the vector, create a hole or copy the element.

For a user call of the replacement intrinsic the displaced value is also the expression result. In statement position explicitly discard that result with Rust's let _ = form. A used result remains available to its observation. This is independent of a projected replacement that must end the displaced value.

### Ends of removed contents

Follow [the common call rule](../../../shared/design/hld/writers.md) in checkedValue. At each reachable phase read the selected Outcomes. An operation failure follows failed. At a replacement enter the named entry even when failed is absent. Supply the native invocation with its evaluated operands to this entry. Its EndRange.bounds names the same point. The invocation itself shortens and consumes the removed range in reverse order. Use its one Result as the end result and route the last error through the action’s failure, preserving the handler, enclosing ends and pending transfer. Emit the raw operation once without an implicit question mark inside this arm. Never release the remaining collection here. With no projected work keep the ordinary invocation. A handed-out item, including pop, remains the responsibility of its receiving use. Ordinary stores still supply their prepared destination and source to Install.

At a range operation whose projected replacement has no work in every native group, the one native operation supplies that replacement in all those groups. Register each group there. Otherwise use the pending route selector. A group with Arrive performs the native operation directly and a group with work enters its selected range. Never select the destination by examining a different signal.

A resizing invocation can own both a direct growth failure and an end on shrinkage. When a projected range executes the invocation, attach the selected failed departure to Growth at the clone operation. Its error exits immediately from the clone branch, keeping earlier insertions. A shrinking range still drains in reverse order and gives its last failure to the projected end. The two failure blocks have independent destinations. MachinePrinter receives the ordinary block printer for the growth arm. With an empty projected replacement the ordinary direct failure path applies to the invocation. No second evaluation of the receiver, count or seed is permitted.

### Rust form of a failing interval

An interval here is the native code leading to one selected failure destination. Use the entry and context already supplied at each site. Never group sites by comparing reconstructed paths. In `emit/statements/exits` choose the first applicable form below, once for the interval. The expression handlers and printer have no independent choice.

1. **Tail result or `?`.** For PassOn return the final Result directly in tail position. Otherwise use `?` when the enclosing Rust Result receives the unchanged error. A task execution boundary delivers Failed instead. Never cross explicit work or a local handler this way.
2. **Short-circuiting chain.** Use `and_then` as in [reading 3](body-readings.md#3-one-file-and-three-uses) only for consecutive calls that all return unit, with no intervening statement. Each error must stop the chain at the same entry. The calls must retain their own observation points and end their temporary loans at each call. Run the common suffix once on the saved Result.

   In an ordinary fallible unit function, compare the projected terminal entries of the lexical fallthrough and the call failures. Skip NoWork links only when they carry no samples, changes or installation. Equal work means the same region and the same OrderedStart index with arrival at Finish, one unguarded active EndValue, no intervening action and a direct Raise for a failing end. The action's activeFrom must already hold at each invocation as published by the ordered start. Entry numbers may differ. A conditional end, pending finalizer, different action index or materialized operand prevents this form. For a consecutive suffix with these facts, save the first Result, continue with one and_then per remaining invocation, release the owner with ? and yield the saved Result. A failing release takes priority over an earlier error. Preserve separate evaluation of the arguments inside each continuation.

   When a unit call still needs a failure block, match Ok(()) directly. Print arms and control transfers on their own lines, with the body at the next indentation level. Measure the complete printed form.
3. **Labelled result.** `match` keeps the Result of its call alive through every arm. A result that carries a loan and has something to end, such as the guard of a mutex, then refuses a release of the lent place in the failure arm. For such a result the failure leaves the match first and is handled behind it.

       let next = 'attempt31: {
           let ts0_error = match lock(&gate) { Ok(value) => break 'attempt31 value, Err(ts0_error) => ts0_error };
           release(gate);
           return Err(ts0_error);
       };

   checkedValue selects it when Layout.outlivesArm says so for the type of the call: the type carries a loan, and it ends or holds an interface or a stored function. The label counts as a block for jumps out of a loop. Every other call keeps the match with both arms.
4. **One labelled block.** Break to one enclosing block with the selected error. Prefer this when failures occur at statement boundaries and the same block can carry the success value. Also use it whenever the interval must preserve an outward return, break, continue, suspension or a borrow that cannot cross a closure. Preserve embedded effects in place with a local match in that case. The locked region in [reading 4](body-readings.md#4-retiring-the-broker) uses this form.
5. **Local Result closure.** For remaining embedded failures such as the post-lock tests, loop requests and arguments in reading 4, use one immediately invoked closure so `?` exits just that interval. No return, break, continue or await may leave the interval. The closure must preserve capture rights, evaluation order and end timing. Consume its Result at the existing destination.

Use Cleanup.first for direct returns, replacement failure, common ends and child close. Only Arrive counts as an empty suffix.

### Native continuations

Each route retains the supplied FinalizeAt and the native continuation. During a finalizer restore that entry for its statements, including nested awaits under CLOSE01, then restore the enclosing context. Raise and Closing with a failure payload both carry the error through every pause and resumption. A successful close carries none. Preserve the distinction at the final return so a failed close goes to the closer.

Write one lexical finalizer. Its active entries are the FinalizeAt destinations registered by this protected region. At each event Cleanup.nativeGroups identifies the local work that can be written once. One group requires no selection. For distinct work use the pending route's checked entry at this event, keeping the original continuation and payload. A native selector uses the existing route number and cannot consume the saved result. Do not construct a second table of native destinations.

An error in a finalizer may replace every return. Its pending value can then have a different type on each entrance, even when the function returns unit. Use the selected return binding type and passing mode on each registered FinalizeAt route for this label. The route number still selects the continuation. With no carried return use unit, with one payload type use the inferred value directly. Declare the payload home like any binding, so an interface, a function value or an empty list has its declared type before the finalizer reads it. Only for distinct payload types declare a local Rust enum with one inferred type parameter and tuple variant per distinct representation. Record the variant by finalizer label and native payload binding. Construct it at Pause, match it in Resume and unwrap that same variant when ending a displaced value in the finalizer. Type parameters permit local borrowed payloads without naming a new lifetime. No boxing, cloning or conversion to the routine result is needed. A failure, a receiver in place and an empty return keep their existing representations.

Use the same splitSignal in statements/exits at a projected replacement, a waiting failure or a close with distinct groups. This replaces the store-specific splitReplacement. Only the chosen arm executes. The node supplying the failed or closed result stays outside the choice. Use the exact outstanding binding of the selected suspension case at a close. Ordinary local continuation is still native. No selector is needed at a single-group site.

At the lexical fallthrough of a finalizer, local end work may leave resumesWaiting false. In that case use the completed departure of each native group, including its actual arrival, inside the scope of the local bindings. With one group write the ordinary completed edge there. With several groups whose departures all arrive at the end of the finalizer, the ends of a group stand in the arms of its routes, in front of the saved continuation. So one match ends the values of a way and leaves on it:

```rust
match _ts0_pending20 {
    (0, Err(ts0_error)) => { release(a9)?; release(a4)?; break 'catch162 ts0_error; }
    (1, Ok(Some(value))) => { release(a9)?; release(a4)?; release(a2)?; return Ok(value); }
    (2, Ok(None)) => { release(a9)?; }
    _ => unreachable!(),
}
```

A first match over the number with the ends and a second one with the departures would make rustc treat `a4` as moved behind both, since it does not connect the two. Use splitSignal only where a group leaves the finalizer on a way of its own. Keep that split for an error or an end. An abandoned return, break or continue cannot leave a finalizer, so it needs no split. This holds for every body, also for a sequence and a task.

Departures that wait in the same context of a finalizer have the same continuation. They share one route and so one arm. The number alone selects nothing that the context does not. A true resumesWaiting keeps only the residual cleanup and uses the saved continuation. Neither form may run both the representative end and another group's end.

A throw from inside a finalizer can replace several saved transfers. A return, break or continue cannot leave the finalizer. At Leave for that throw use the same splitSignal selector as for other departures. Keep the already bound error of the throw. In each arm follow that group's left departure, including the distinction between a normal handler and an outstanding close. Do not register a different route's transfer as written.

For a replacement inside a finalizer keep the selected place, saved indices and staged right value outside the choice. Match only the pending tuple’s route number. Each arm covers the registered routes named by the innermost Waiting.entry of its NativeGroup.indices. Write that group’s replacement entry once with its representative context. A displaced result end consumes the corresponding Ok(Some(value)) from the still saved tuple only on the selected departure. Do not bind the earlier return variable across lexical scopes. After the finalizer, Resume binds the payload itself and ordinary payload reads apply again. A selector needed inside a finalizer prevents shortening its tuple to a bare Result.

Event.resumesWaiting on a finalizer fallthrough authorizes resumption of the exact incoming transfer. It does not empty the cleanup entry. Run the completed entry through its effective successors and then deliver the saved transfer once. At a shared fallthrough write common residual cleanup once. Where residual cleanup differs put it in the corresponding resume arm, after binding the carried value and before its continuation. A failure in that cleanup displaces the saved transfer. Use direct forwarding or the paired return shortcut only if no selection of a residual is needed. Never execute an arbitrary context from that event. Before entering the finalizer, register the destinations at the transfer sites. If the only alternatives are Normal at the protected statement's after point and a direct Raise to Finish, carry Result<(), Failure> through a labelled block. A normal exit breaks with Ok(()) and a raise with Err(error). Run the finalizer once and apply ? to the pending result. Keep distinct routes when the arrival, remaining work, or payload differs.

For a try and catch that both consist solely of returning a value, use a Rust match when the first return is a fallible invocation whose sole failure goes directly to this catch. Require identical result types, no explicit intervening work, direct returns through this finalizer to Finish and a handler result without a further departure. Require each call operand to be an unsaved literal or read without changes, as in the unit interval. Bind the failure in the Err arm. Evaluate the handler there only. Save the one match result, run the finalizer and return the value once. An error in the finalizer replaces the saved value.

For a terminal awaited binding followed by its return, use one native delivery match if the selected child close, any failure and the delivered return share one terminal ordered end. Compare the closed suffix after consuming the outstanding child with the terminal return's effective region and action. Require no other selected changes or local handler, and preserve the child's own close outcome. Compute the returned value only on delivery. Match the saved delivery and the single end result. Successful cleanup preserves the delivery. Failing cleanup replaces an ordinary result with Failed and a close with Closed(Err). A different suffix, guard, nested transfer or extra suspended work keeps the separate selected routes.

## 5. Runtime activation

The declared Rust return type distinguishes a task producer from a function returning a task. A direct selected Task body, including a direct capture record call, creates a native future. Pass it straight to its enclosing unretained Wait. Every other use of this future starts it once at the Call, with the release policy of the selected result payload. The uniform callable adapter performs that conversion itself for a Task supplier. Its plain form returns Task and its fallible form returns Result of Task. Ordinary routines, external adapters, dispatch and indirect calls already return their declared result. Leave a Task from any of those entries intact. Apply retention to the started or forwarded handle. Preserve the invocation's failure edge only for failure to produce a handle. A background Start hands its existing task to the driver for detachment.

Invocation.retainsTask selects the private driver entry retain(Task<T>, &Executor) -> Task<T>. For a fallible synchronous producer keep its native Result until its ordinary failure point. In a native match, map retention over Ok. For direct propagation apply ? to the producer. A direct Task body or infallible producer already supplies a handle after starting. No ? follows retain.

The public independent(Task<T>, &Executor) -> Result<Task<T>, Failure> returns a registration error to the client. Both operations use Installed.admit. For retained work on refused admission finish the pending frame exactly once and leave its slot inactive with the final failure as its ready delivery. An error from close replaces refusal. This leaves subsequent statements reachable. Forwarding the task does not repeat admission. A wait observes the stored error, and an ordinary discard uses the existing unobserved delivery rule. Background handoff owns its separate report path. See [tasks and threads](05-tasks-and-threads.md) and [shared writers](../../../shared/design/hld/writers.md).

The executor parameter of a selected Task is owned by the native future. Use that same ABI at a direct call even when the task does not escape. A synchronous invocation that only borrows the executor keeps the borrowed ABI. Invocation.retainsTask selects retention separately.

`needsFrame` uses this closed list. It answers whether a resumable Rust activation is needed. A pin does not imply a new heap root or a second scheduler.

| Selected form               | Activation                                                                                           |
| --------------------------- | ---------------------------------------------------------------------------------------------------- |
| Ordinary or ConstructorBody | Plain native stack.                                                                                  |
| Task with canSuspend false  | Execute eagerly and return the ready delivery. Preserve a failed execution as a task result.         |
| Task with canSuspend true   | Poll a native pinned future eagerly. Let the owning executor hold it across actual waits.            |
| SequenceBody                | Named iterator with unopened, suspended and completed states. Advance and close in place. |
| AsyncSequence               | Keep the producer gate and resumable request future under the selected executor.                     |

Use the driver, signature and Invocation.requiresExecutor for admission. Storage.suspended describes placement of a home, never a frame decision. For a selected immediate child use its exact producer and requiresInlineResume. Keep a child in the parent when the approved containment permits this. A recursive future requires finite indirection. Only the selected retained or background task needs an independent root. Keep the same executor for every later poll and close.

### Ending a loan at task creation

A Rust `async fn` captures its borrowed arguments even if its first instruction is their last use. A task outstanding after its call must let the caller change a borrowed argument as soon as the synchronous part ends. This applies to a borrowed receiver and a closure environment too.

Read Task.prefix (shared 141 and 148) exactly once from the selected form. A StatementRef cuts before the statement, including its test. A Point cuts immediately before the stated suspension or expression decision, after its earlier operands. Null supplies no cut. With canSuspend false the task is ready. With canSuspend true and no cut keep the whole future and its selected input contract. Do not retain a caller loan in a static future. For a borrowed input whose loan ends in the synchronous part, emit an ordinary function with a native future as its result. The last straight boundary supplied by shared separates two blocks of the **same** routine. Close the outer block at that boundary during ordinary emission and start the block of the future. Keep names, executor ownership, cleanup and outcome accounting in the same Frame. No other activation or task handle is introduced. The ordinary caller still starts or immediately awaits the result exactly once.

At entry, inspect only the native signature for a borrowed input, receiver or closure environment. When one needs the synchronous boundary, record the supplied point or statement on Frame. For Signature.homes an independent owned copy takes its value from the input before the first body statement. A Rust reference to a copyable object must yield the referent, with a value copy only if its representation requires it. Passing a pointer into the continuation would extend the loan. The executor is already owned.

At a matching statement, seal the prefix before opening any control construct. At a decision or wait, stage the supplied expression before sealing unless the value already has a native home. Both wait forms use the same operation. Keep an entire preceding statement in the prefix, including an early return, handler, loop or decision that the shared cut has passed. At the split, hand over all pending straight-line statements at once. An enclosing lexical block still collects its continuation from offset zero. Close each source scope at its original selected exit. No event, declaration, operand or cleanup is emitted twice.

Frame records whether an emitted Finish occurs in the prefix. Routine carries the sealed prefix and this bit next to the continuation block. The printer uses the prefix only when supplied. If it contains an exit, use a labelled block and change only the prefix Finish spelling from return to break with a ready delivery. The continuation still returns its ordinary Delivery. The outer future captures just the completed value or the independent continuation, including its owned inputs.

```rust
fn read(p: &Pair, executor: Executor) -> impl Future<Output = Delivery<i32>> + 'static + use<> {
    let saved = p.x + p.y;
    let first = later(executor);
    async move {
        receive!(first, error => { return Delivery::Failed(error); },
                        closed => { return Delivery::Closed(closed); });
        Delivery::Delivered(saved)
    }
}
```

Here `later` supplies an independent native future. The cut follows evaluation order, including operands already evaluated within the current expression. For `a.x + await f(a.y)`, keep the left value and the selected argument of f before crossing the boundary. Give a previously inline value one native name if its consumer follows the boundary. Construct an independent child where its call is selected. When the child must borrow a future-local home or needs its address pinned there, construct that child in place at its call on the eager first poll. Keep the earlier evaluations outside. Never move a self-borrowing child across the boundary. If the boundary precedes a choice, keep the entire choice in the continuation, including its conditional operand evaluations. A branch, loop or handler containing the first wait does not by itself rule out a straight cut before it.

When the prefix has an early exit, the labelled prefix block yields `ControlFlow::Break(delivery)` on that exit and `ControlFlow::Continue(async move { … })` on continuation. One returned async block matches that value, yielding the ready delivery or awaiting the continuation. End work on the early path precedes its break. A failed index check while reading `xs[0]` therefore produces the original failed task, with no child invocation on that path. No error is propagated to the caller of the task producer. Without early exits return the continuation directly. With no continuation execute the synchronous work once and return the ready delivery as a future.

A by-value input needed after suspension belongs to the task from entry. Use the selected input convention to establish that independent value before the caller can mutate its source. Moving an owner or copying an ordinary Rust Copy value needs no clone. An independent text value uses its selected value-copy operation exactly once. An outer loan may never supply the captured storage of a retained task. A read view of a union can carry a caller address inside a variant even when its outer type is passed by value. When the signature gives that input an owned home, convert the present arm to its owned representation in the prefix. Preserve absence. Keep the ordinary async form for inputs already safe to capture. Never search the body for a first wait, infer a lifetime from statement order, or invent a cut from Storage.suspended.

For Producer traversal the source observation and the current continuation have one live owner. Transfer the observed value into a mutable Option slot once before the first request. From then on the binding named by source.save designates this slot. Each request takes its occupant. Only Advance::Item puts the returned rest back, before delivering the item. The item is the value of the match, so its name is declared with that value and never assigned. Exhaustion, failure and an outstanding request leave it empty. A selected end in the body or on an exit consumes the slot through the existing Option release protocol. Do not issue an extra close or refer to the moved initial value. Cursor.advance has its own request and never uses this producer slot.

For a synchronous or asynchronous producer use the ordinary request protocol, including a direct producer call used as the source of a single loop. ItemDelivery.sourceUnchanged addresses mutation during traversal. It grants no permission to keep a producer local to the loop. Do not follow holders or inspect callers to decide containment.

At a suspension use the exact case for the active context. Suspension.point owns the outgoing error or exhausted path of the operation. Suspension.pending owns close. Suspension.resume is the continuation of successful delivery, including ready delivery when the two points coincide. Test terminal sharing against the actual failure path. A received unit in a discarded wait needs no following path statement. A result of type never eliminates its Infallible binding with an empty match. In both cases evaluate the receive once. A failed wait can enter a catch before the close path reaches its finalizer. A ready poll resumes immediately. Use cancellable only for close eligibility. A ready edge goes to ready. A pending edge goes to pending, keeps live bindings, support, outstanding child, held offer and waiting context, and resumes only at resume. Receive ValueDelivery, ErrorDelivery, RequestDelivery or ExhaustedDelivery once and enter its indicated outcome. Never repeat a selector, loop test or argument prefix.

closeUnopened uses initial and ends the inputs without executing a producer statement. closePaused invalidates the outstanding notification, closes its child in the supplied order and enters the stored closed outcome. An offer remains owned until accepted. Only an unclaimed offer can take EndOffer. Drive selected closure to completion before releasing storage. Preserve Delivered, Failed and Closed independently, including a failing close. A dropped future cannot deliver this result.

A direct child and its definition use the same callerLoan decision on the selected child signature. Read the child Task.prefix in the invocation domain. A child whose prefix runs synchronously returns an independent future even when its arguments include addresses. Run that call in the parent prefix before the boundary, then move the resulting future. The same applies to a child with no native caller loan. Only an unsplit child whose future borrows the parent needs construction in place in the pinned continuation. Its arguments still run in their specified order. Never infer that the child borrows the parent merely from a borrowed argument at the call.

The ordinary wait and the terminal delivery form use the same directFuture operation. It consumes a child only for a direct unretained task producer. If it returns null the terminal form declines before emitting any prefix. The ordinary form then uses its task operand once. The terminal form never awaits a materialized Task as a Rust future.

A Wait over a direct call to a selected Task with retainsTask false consumes the native future directly, even when Suspension.immediate is absent. An immediate proof permits the ready form but never decides the executor ABI. Use the receiver's wait method only for a Rust task handle, including a provider adapter that returns that handle. A forwarding return or background submission introduces no wait. For a selected immediate task, pass the native future directly to a local pinned wait. The existing `task::local` polls eagerly and owns the child until its wait. Use native polling and resume immediately on a ready delivery. A previously admitted Task uses its own wait. Keep a single `receive!` match in runtime/async/task.rs for Delivered, Failed and Closed. The expression supplies the wait and its two lexical exit blocks, so they can return or break from the caller. On Closed, the release of Resumption.outstanding consumes the delivered close Result at its selected end. Never attempt a second release of the consumed task. An offer also uses its supplied closed path, independently of whether an executor may cancel the wait.

## 6. Output boundary

### Counted list patterns

A required dynamic component may be absent until the PatternCheck. At extraction, compare the selected component slot type with the list element. Store next() itself for an optional staging slot and collapse the extra Option when the element already permits absence. Extract a required value only after its bound succeeds or is proved. PatternDelivery.staged and binding determine whether that transfer removes the outer Option. The authored declaration belongs to that delivery. Do not unwrap a missing element before the selected error path. Save the count before consuming any element, and make the source mutable only for a drain of a retained suffix. Fixed patterns preserve their ordinary representation.

### Native bindings

Preserve the executor input and its exact passing convention whenever selected. Its name is needed only if the body writes a reference to the incoming executor. At that last parameter start a text fragment. While writing the body once, record direct loans, ownership copies and callback captures of that executor. Close the fragment by prefixing the binding `ts0_executor` if referenced or the wildcard `_` otherwise. The fragment starts immediately after the name, so no line number changes. Never search the generated text or walk the body to find uses. An executor parameter belonging to a nested callback has its own binding.

Count a direct assignment where the native Store is formed. The SelectOnly access that locates the destination does not write it. Retain the mutable root requirement for a projected update or loan of owned storage, stopping at an intervening reference that already supplies mutable access. A write through a mutable reference does not rebind that reference. A direct initialization outside a loop does not by itself require mut. A loop test consisting of the native literal true with no preparation uses Rust loop. Keep any preparation or post-test in its original phase.

Use one expression printer for loads in a return, assignment, argument, test or match. A dereference is a prefix expression. A field selection on a Rust reference or box already dereferences its receiver. Print f.n for (*f).n, including environment fields. Keep explicit loads for raw pointers, overloaded operations and methods whose dispatch could change. The postfix printer owns grouping for method receivers, fields and indexing. Group prefix, negative literal, cast and non-method binary operands where required, and leave primary expressions such as a in a.len() ungrouped. Keep binding and index evaluation unchanged. A generated loop item that carries a record pattern has a native identifier even though it has no authored spelling. Use the anonymous pattern only for an unused authored item when the writer already knows there is no read. Print the declared lifetime parameter on both normal and recursive union release impl headers.

Use the existing Usage table for native struct names as for enums. Register paths at emitted types, constructions, record patterns, associated impl owners, the executor, selected closure environments and public exports. Merge each module's uses into the types writer before printing declarations. A private struct mentioned only by a source type edge with no native use has no declaration in the output. Preserve public types and the native types of fields and parameters. The printer makes no second reachability pass and adds no dead-code allowance.

A machine instruction with a native safety premise requires the shared invocation's explicit acknowledgement. Refuse it when the acknowledgement is absent. When writing that instruction, record the local boundary on its module tree. Propagate the same requirement to ancestors that would otherwise forbid this child. Other modules retain `#![forbid(unsafe_code)]`. A checked ordinary instruction, alone, never changes the boundary.

### Routine results

An ordinary synchronous function returning unit prints no result clause. Its outer block omits only a final empty successful return with no wrapper. The selected transfer remains recorded. Never drop a return in a nested block, a return with an operand or a return carrying an error, a Result or a delivery. Keep unit where a type is required inside another type. Use the field shorthand of Rust when a record initializer is a plain unmodified binding with the exact field spelling.

A direct return of the same native Result can pass the call through when both trajectories finish without intervening work. The native value must itself be the fallible invocation. A clone, dereference, conversion, selected catch, alternate return convention or stored result keeps the ordinary success wrapper and propagates failure at the invocation. In a function returning owned text, return Ok(Clone::clone(first(&words)?)) when first returns a loan, even though both source types are string.

### Source warnings

The native writer preserves authored initializers and writes, including their effects. It does not compute liveness or emit allowances for unused variables or assignments. Each authored declaration and write carries its own origin in the native tree. An authored spelling is necessary and insufficient on its own. The declaration of a parameter, iteration input, pattern, split or catch belongs to its corresponding source binding. A parameter is written by its caller, and a catch value by each exit to its handler. Both record that write, at the parameter and at the exit. An initialized destructuring pattern records both the declaration and first write at each named destination. A typed Declare supplies a declaration and, only with an actual initializer, a write. For a typed Store or Update pass the root from its selected destination through replacement to installation. A compiler-generated initial value, staging assignment, live flag or cleanup write has no source write origin. Emit a wildcard for an iteration input only when the selected use and ownership facts already make the name unnecessary.

When printing such a declaration or write, save the generated line, binding spelling and operation in RustFile.authored. Keep these records outside Rust source, alongside variant and static metadata. Generated client arguments print an f64 directly, or a single cast to f32 in the argument position. Group an expression only where a containing operation requires it. The test driver uses them only to classify diagnostics as specified in [tests](08-tests.md). Removing a warning cannot remove a required value or its end.


Print a payload projection as a dereferenced match. Parentheses around the dereference belong to the enclosing operation when Rust requires them for a postfix field, method or index. A return, condition or reference operand uses the expression directly.

Print each Rust file and its manifest observations together. At the enumeration declaration the printer records every published variant payload. At a lazy static declaration it records its qualified name. RustFile receives the completed lists with its text. Nothing revisits the finished tree to reconstruct file metadata.

Print native rows only. Preserve authored spellings and case, qualify collisions and escape Rust keywords where possible. Use fresh names only for compiler storage or an unavoidable Rust encoding. Emit `#![forbid(unsafe_code)]` in each safe root. The [safety boundary](08-tests.md#safety-boundary) applies to every native exception. A user premise never authorizes unsafe machinery in a generated body.

Hold each closed source function to the [shared charge](../../../shared/design/hld/body-examples.md#4-size-tests) including all its generated continuations and helpers. Four times the source is the maximum. If a fact required for direct output is missing, report its source example, missing answer and field to shared before proceeding on that form.

### Interpolation

Evaluate each part once in order. Convert a floating point part with the runtime number_text::show for its selected width. This preserves signed zero and the specified shortest decimal representation. Reserve UTF-8 bytes from the length of the resulting text and the original text parts, or the fixed bound for a character, integer or boolean. Use checked addition. A raw numeric value never supplies a string slice.

### Executor forwarding

The outer sequence factory forwards its executor input to the producer. Record that use while printing the argument and finish naming the outer parameter before the worker header. The worker makes its own choice of a name or underscore from its own printed uses. Both signatures keep the selected executor position. Only the one ordinary sequence and request interface is emitted.

The synchronous factory input is a borrowed executor. A producer escapes the factory and cannot hold this borrow. Copy the selected executor handle once at factory creation, move it through the closure into the producer coroutine and lend it inside that body. Do this only for a selected executor parameter. Keep the surface signature unchanged.

### Native test client

The native client consumes an exported Owned task with its safe transfer method before waiting. Keep the same unsafe-code prohibition in the client as in the generated crate.

The boundary client owns its provider declarations. Use the actual selected callable types of the external signatures, including nested and returned functions. The fixture can refer to those types by name in the client module. Invoke the generated safe call method and consume owned arguments with TryRelease. Do not keep an erased code pointer table or a second representation for callbacks. A provider is present only when its declaration is linked. The Rust compilation check uses the complete emitted crate and its declared client modules, without changing any generated function.

Compile each of the fourteen original reading outputs with the native test client and the required provider and executor modules. Exercise returned values, failed acquisitions, failed end actions, replacement, mutation and resumption in native assertions. Keep the size comparison over the untouched writer output. Supplement the original fixtures with both outcomes of the caught call and success of the finalizer. Exercise completion with a provider that yields once. Eager admission and wait may both poll during a single parent poll. For the two close clients supply a separate pending future, verify that the parent really suspended after acquiring the owner, and close it under an infallible and a failing end. The real broker check uses the installed common and platform packages in addition to the isolated reading.

## 7. Ownership of native operations

An end receives its failure arm directly. Within a combined ordered run, remember the last failure until every remaining end has executed. A general step passes its own residual departure. Keep a prepared replacement pair together across the selected path to Install. An awaited child already consumed by the executor supplies its delivered close outcome. Each departure receives its own result. Save a carried result in the selected payload before entering a finalizer, keeping the Rust label, continuation and payload convention in one route.

Open each loop in the current routine before emitting the repeated region. Register writes and transfers there as they occur. Close the loop with the labels it needs. A traversal carries its own cursor, iterator and exhaustion destination. A suspension returns its own optional close arm. No completed block is searched to revise write counts.

Use the selected body of an adapter for its failure and execution convention. Only the selected supplier relation can introduce a supplier of a different callable type. Keep provider callback signatures in the boundary description, including callable results of callable results. A native provider receives exactly the emitted Rust types.

### Mutable owners, native cursor and close result

A mutable input keeps its ordinary type, `&mut T`, also when Storage.replacesInput holds. No caller reserves an optional slot, and the signature does not depend on what the body does with the place. The place behind a loan stays occupied at every moment. Where the selected cleanup ends the old value of such a place and an Install of the same EntryKey follows, exchange first: `std::mem::replace` puts the evaluated new value into the place and hands over the old one, and the selected end takes the old value. This holds for a dereferenced input, an element, a field reached through a loan and a payload reached through a loan. The Install steps that follow on the successful and on the failing path then only complete their event. The argument stays occupied and unchanged if acquiring the replacement fails. For a local owner that no loan reaches, keep the end followed by the store. An old value whose type has no end of its own, such as unfilled storage of plain values, needs no exchange: write the ordinary store, `self.links = links`, and Rust frees the old storage there.

For both Elements and Scalars use the supplied index only when present. Enumerate chars for a scalar index, so multibyte text counts characters. Preserve the supplied source save across waits. Writing the delivery event does not read the item. Use a wildcard for an unreferenced item in a native loop unless the binding has an ownership duty. A selected explicit end itself refers to the item.

For an associated routine use the selected instance's application.owner to choose the lifetime of the impl type, the same owner used to name the item. This includes static and generated routines without a receiver. Signature inputs and result origins independently determine the method's own lifetime parameters.

A direct origin lends the address of the input, a carried origin lends what the input refers to. Tie only the address for a direct origin: `fn derefMut<'a>(this: &'a mut Guard<'_>) -> &'a mut T`. Tie only the lifetimes inside the input for a carried origin. Naming both with one lifetime would hold an exclusively borrowed owner for its whole life, and its own end could no longer take it. Tie both when both origins contribute, and when a direct exclusive result itself carries a lifetime, because an exclusive reference is invariant in it. The trait method, its implementations, function types and adapters use the same decision in layout/origins.ts.

A `break` or `continue` without a label may stand only directly in its loop. Where a labelled block of a handler or finalizer lies between, name the loop. The frame counts the open labelled blocks and compares the count with the one at the head of the loop.

For a Cursor use the named source once. Evaluate advance once per request. Destructure Some into the item and transfer None to the supplied exhausted exit. A carried field loan requires the lifetime of its containing type, including the impl header. A read-only native function pointer can be copied. A deferred loan keeps the selected place and saved selectors until handoff. Never move the owner into a temporary to stage its address.

A directly returned native close result is possible when the selected close consumes just the outstanding child, optionally followed by one unguarded final release. Both success and failure of the last action must finish closing directly. Preserve every prior change, sample, failure edge and guard by using the ordinary plan whenever these conditions fail. This choice concerns only the native expression for the given departure.

Record lazy construction at the producing constant, including a boxed payload, callable adaptation or dynamic list in a nested constant. Publish named constants with their layout. Intern anonymous constants where they are emitted. Never walk a completed module or expression interval to rediscover initialization requirements.

### Observing, saving and delivering one operand

Shared chooses the observation, activation, storage and handoff. Rust must
respect the native representation at each of those points. A saved
operand has the type and passing mode of its storage. An unsaved operand
retains the representation of its source until conversion. A selection
deferred to handoff is still a place, with its selectors already evaluated.

- Give a changing input a fresh reborrow when binding its address as
  another loan. A Rust assignment of a bare mutable reference transfers
  the original permission. This is only correct when the source transfers
  it too. Keep direct calls eligible for Rust's implicit reborrow.
- Convert to the saved type once. When delivering that value, inspect the
  saved form before selecting a payload, adapting a union or supplying a
  Rust address. An already widened read enum contains the loans of its
  payloads. Never borrow the enum as a substitute for one of its arms.
  An owned snapshot going to a reading parameter is lent from its home.
- At an optional choice each reachable arm must supply the actual result
  form. A value read through a returned loan stays borrowed until the
  selected use acquires its own copy. Taking a payload from an owned
  option requires the permission to consume its storage. Test a borrowed
  option without moving its owner or extending its mutable access.
- Keep the full scalar code conversion grouped. A following comparison
  or shift must consume the cast result and cannot open a Rust generic
  argument list.

Exercise these rules with saved mutable inputs used again in a loop,
a converted nullable argument and a tagged argument each evaluated before
a later effect, optional calls returning loans, and comparisons on scalar
codes. Require the generated client to compile and preserve evaluation order.

A native address belongs to the produced Rust expression. Carry the
actual reference form of a call result through an arm and a block tail.
A saved copy used by a reading parameter remains an owned snapshot
until handoff. Record that representation at its binding even when the
parameter uses a reference. Use the original loan at a widening only
when the source expression actually produces that loan. A reading
parameter or a type that can be lent is insufficient evidence.
Group scalar code casts at native operator boundaries that require it.
A plain assignment or argument needs no enclosing parentheses.

When a read input has Use.sourceUnchanged, the selected source can
supply that read through invocation. Apply this evidence to both an
implicit copy and a transferable final read. An intermediate binding
for receiver activation keeps a reference to the place, or its read
view. The frame allocates that home according to the actual argument
representation, including an address held through a deferred input. Moving a final occurrence into that binding can invalidate an
earlier loan of the same place. Keep scalar arguments by value. This
permission covers no saved snapshot, owned argument or later mutation.

A choice used as a read of a non-scalar payload has a single native
representation. A member storing a reference supplies that reference
directly. For a nullable owner, form its read view before selecting the
present payload. A present payload already in a read view needs no
second conversion. When an absent arm supplies an owned temporary,
declare its storage outside the choice and initialize it only on the
absent edge. The address must survive through the consuming use.
Neither arm changes the other's evaluation or cleanup.

## File imports

Choose a private Rust spelling once per file. A typed path stays separate
from literal text until the file's routines and appended definitions are
known. A name from this module can stand alone. Import an external item
once in first-use order when its name is free. If another path or binding
also claims that spelling, retain the qualification. Select the owner of
an associated item, leaving its member on that owner. Put imports after
the crate attributes and adjust reported declaration lines accordingly.

This choice affects references in the file only. Keep export paths,
provider keys, manifest spellings, usage and native embedding identities
unchanged. Never search completed Rust for identifiers. See the
[file planner](../lld/src/printer/modules/imports.ts) and [module writer](../lld/src/printer/modules/module.ts).

For strict reads across a choice, test both a comparison and a text
join. A loan of an existing field must not move it, even when the
other operand chooses between two values. The same rule applies to a
local used again after the join. Where an arm can change the field,
keep the snapshot taken before evaluating the test. Observe only the
selected arm. An owner produced for a loan retains its own end.
