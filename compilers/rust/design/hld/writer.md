# Rust writer from closed typed bodies

Use the [common writer outline](../../../shared/design/hld/writers.md#common-writer-outline) and the [five reads](../../../shared/design/hld/bodies.md#2-interface). The [signature tree](../lld/src/emit), [native decisions](body-answers.md), [fourteen readings](body-readings.md) and [file changes](files.md) describe one implementation. [Output](01-output.md) lists its complete inventory.

## 1. Entry

`Rust.emit` receives the same mutable assembly as the other targets. The API enters `emitRust`, then `emitProject` and `selectExports`. Invoke shared `select` once. Preserve the first SelectionIssue with its site and related site. After selection borrow assembly.program. Never retain a mutable assembly in Layout. The returned Selection owns facts and all published bodies.

Use facts.entries for roots, facts.bodies for numbering, index for membership and demand for order, home and reason. Preserve each package identity. Use distinct output items for distinct closed numbers even where the source declaration is identical. Apply [Rust provider admission](09-kernels.md) before resolving native supply. An unavailable requirement stops the output before any generated file is committed.

`emitSelected` prepares the Rust layouts from program declarations and the selected facts. `emitModule` calls `routine` once per selected number and domain in that module. `routine` supplies a Link with the module tree, layout and program. `writeBody` obtains its SelectedBody from `selectedBody`, selects the calling convention from form and signature, calls `homes`, `retained` and `projectCleanup` once, builds Frame, enters `writeStatement(body.root)` and calls `sealRoutine`. Only a completed Rust routine is added to the module. A refusal propagates to the owner of the output.

| Entry or reference | Writer | Output |
| --- | --- | --- |
| Free function, static function, instance method, accessor or operator | routine → writeBody → writeSequence | Ordinary Rust function. Bind the supplied receiver separately from parameters. |
| Selected generic instance, generated forwarding body, initializer, copy or end hook with a body | routine → writeBody | Same path under the closed identity. A reference to a hook in writeEnd calls that item. |
| Closure or generated callable with a body | routine → writeBody | Use Signature.captures and implicit environment. writeFunctionValue only binds the environment and references this item. A confined closure can be placed at its sole selected construction site without writing the body twice. |
| ConstructorBody | routine → writeBody, ConstructionPlan, sealRoutine | Bind form.receiver and expose the value only at completion. Use safe initialized storage. |
| Task | routine → writeBody, needsFrame, sealRoutine | Eager admission and the selected ready delivery or native future. writeStart and writeWait handle uses. |
| SequenceBody and AsyncSequence | routine → writeBody, closeUnopened, writeOffer | One producer with the selected request protocol. The synchronous interface never starts an asynchronous job. |
| Program entry or exported item | entryPoint | Supply public ABI and selected driver inputs and call the selected item. No separate body traversal. |
| Constant or type without an executable body | globals, constant, emitTypes, environment, arrow | Use the selected stored value or layout. Any executable initializer has its own routine. |
| Native import, callback trampoline or machine instruction | prepareCall, foreign, invokeCallback, machineCall | Bind the already selected target. An adapter with a selected body uses routine like any other function. |
| Device or launch | selectExports | The current Rust provider refuses the selected demand. No kernel source is emitted. |

Every numbered item starts at the same root regardless of the kind of callable that references it. There are no special visitors for closure creation, background launch, library bodies or stored producers.

## 2. Body and binding access

| Read | Entry in src/emit | Consumer |
| --- | --- | --- |
| selection.body(number, domain) | frame/source.selectedBody | Bind the definition, form, signature, number and root. |
| body.binding(id) | frame/bindings.binding | Resolve a stamped reference into the same declarations used by homes. |
| body.statement(id) | statements/statement.writeStatement | Dispatch a single named statement. |
| body.expression(id) | expressions/expression.writeExpression | Dispatch a single named expression at writeUse. |
| body.cleanup(retained) | cleanup/entries.projectCleanup | Project once into the frame, indexed by scope, entry and general plan. |

Frame is output state for one routine. Link holds module resources. The frame's child blocks hold Rust rows only. `eventAt` uses Point.node to choose the statement or expression read, then indexes events by phase. `outcomesAt` selects the unique answer or the supplied context position. Owner stamps never cross selected bodies. Never compare numeric ids to infer order, reachability, fusion, a lifetime or an exit.

Choose each native home from the declaration and Storage in binding order before visiting children. Use an ordinary binding unless the supplied obligations require more. Keep support and backing through their last specified uses, including a required end. An addressable home has a stable place. A partially present aggregate keeps its occupied fields independently until assembly. A conditionally occupied end may use Option and take. An escaping borrow carries its actual origin through the signature. Only exposed ties require named lifetimes. Preserve a shared mutable capture's identity. Prefer a direct borrow for confined access and a moved field for a sole owning capture. Use Rc only for multiple owners of one local identity, never for transfer across threads.

Use requiresBacking directly. Use the ordinary list ABI when storage.list is absent. A private list form must satisfy all six selected needs. A change of length, observable capacity or removal prevents substituting a fixed slice for an owning list. A changing projection needs writable access. A read-only projection or input alone never grants ownership or exclusive access. Use wholeBacking only at its individual observation. No caller walk and no scan for a field-only constructor.

The retained set lists every binding needing explicit physical destruction once. Omit an automatic physical end only where Rust lexical destruction has exactly the required timing, support and effects. Shared still owns all observable duties. The projection retains the required guards, entry changes, local replacement and failure destinations. Do not project twice to obtain a cheaper answer.

## 3. Children and effects

The [statement dispatcher](../lld/src/emit/statements/statement.ts) and [expression dispatcher](../lld/src/emit/expressions/expression.ts) give one named implementation per kind, in the common outline. They visit named children in their specified order once. The Rust tree can share a resulting block. Reusing a block never means evaluating an expression twice.

* Sequence owns its lexical block including entry and fallthrough. Declare publishes its duty at completion. Evaluate consumes a discarded owner at its given end. Destructure binds the subject once, then handles fields, holes, defaults, PatternCheck and acquisitions in order. A rest is a new owned list. Split issues the two supplied disjoint views together.
* writeUse handles observation, save, selectors, support, access, activation, decision and handoff. selectPlace computes the address components without activating an early exclusive borrow. A delay saves a value or selector at its given point. An elided comparison still evaluates both required operands. Proven, AlwaysCheck and TestOnly govern the comparison. On a failed check use the indicated fault site and disposition.
* Projection enters the base before a selector. Scalar and Compare evaluate left before right. Prefix keeps each effect in the child. Conditional, ShortCircuit and Coalesce evaluate only the taken child. Construct installs each completed part at its own point. AppendRange respects remaining capacity and uses giveTo solely for its named store. Interpolate converts each part before entering the next.
* A call visits callee, receiver and inputs in order. Complete every failing native conversion while the caller still owns the prepared values. Pass the precise supplier for each callback argument, excluding the receiver. Apply deferred or simultaneous rights at their selected cuts. Handoff commits the prepared values once. Invoke is the first callee operation. Never clean a handed-off operand in the caller. Distinguish admission failure from failure delivered by a task.
* Store and Update select the destination once. Evaluate a conditional store's right side only on the writing edge. An update observes old before right, then computes at the selected width. Failure up to replacement leaves the destination in place. Replace consumes old once. Install the prepared value even on old-end failure where required. The new duty begins at install. Fallible replacement uses safe take or independently held storage. A Rust assignment cannot express a failing old end.
* Branch and Choose keep guards and dynamic keys in test order. Use match only for compatible tests. Retain a single shared body for repeated labels. A Loop assigns labels to the selected continue and exit positions. A continue can enter a step or a post-test. Traversal visits source, request, deliver, body, exhaustion and close. Use native for only with compatible acquisition, access, source stability, completion and close. Otherwise write one labelled loop. No second producer entry.
* Protected owns the handler and the one finalizer. Route every exit from the protected scope through its selected entries, including a failed end reaching a catch. An inner catch cannot displace an enclosing saved transfer. ReturnValue, ThrowValue, BreakLoop, ContinueLoop and CloseBody all enter depart. Offer uses the active request context.

## 4. Scope and transfer

Use this exhaustive classification **after** projection, separately for every scope activation. A local replacement always has its own entry even when the surrounding region is absent.

| Projection | Form | Required output |
| --- | --- | --- |
| regions[scope.position] is null | No end code | No region, flags or artificial transfer object. Keep all specified control destinations and local operations. |
| Region.form is Ordered | Simple | Initialize Region.initial on entry. Emit writeOrdered once with each OrderedStart.index entering the correct suffix. An empty order with state still performs the selected changes. |
| Region.form is GeneralRef | General | Initialize the selected flags. writeGeneral resolves the named projection and emits its Guarded and Action branches once. |

An entry starts at NoWork, OrderedStart or StepRef. NoWork still observes its entry changes and successor. At depart hold the pending reason and payload, active context, arrival and continuation. Read Entry.sample before changing any duty. Apply Departure.changes and Entry.changes once in order. Apply each unless condition as supplied. A disabled end skips its before changes too. Consume an enabled duty before invoking its end. No repeated clear on arrival.

For Ordered, preserve the last escaping error while running every remaining enabled end. With no end failure use Entry.success, another entry or Arrive. Otherwise take Entry.onFailure. Use lexical destruction only if the end cannot fail, Rust owns the same occupied parts, order and timing coincide on **every** path, no explicit guard update or payload transfer is lost, and no closer must receive a result. A Rust Drop implementation also forbids moving individual fields out of its type. Use explicit consuming ends when partial movement is required. Do not hide failure in Drop, panic, unwrap or an ignored Result.

For GeneralRef each StepRef names its own plan and position. Guarded uses the entry snapshot. Action applies before then executes EndValue, EndRange, EndOffer, ReleaseStorage or Install. Shorten an ended range before consuming elements high to low. A successful action takes its named successor. A failing action enters exactly its residual Departure, including remaining installations and ends. Install references the original Entry.install and runs at the designated point once. Null local successor completes that entry. The arrival does no extra installation.

Emit a common Rust block for each shared suffix. A branch to a later join is a break with the pending typed value to an enclosing labelled block. Nest these blocks in the order of the supplied successor dependencies, with an outer block for a later shared destination. Inline a single fallthrough. Use a local enum for heterogeneous pending payloads only where a shared join requires it. No loop interpreting a list of actions and no cloning a live payload into divergent paths.

For a failure use Path.transfer.entry and the projected Entry.failure. EnterCleanup enters exactly the indicated entry and scope. Handler binds the failure at the named catch. Preserve the original site. An absent outcome denotes no such signal, Impossible has no executable edge, ContinueHere enters next, and Path takes its departure.

At arrive deliver to the designated Point, CatchAt, FinalizeAt or Finish. Preserve Waiting.pending, resume and enclosing close points during a finalizer. If it completes normally, restore the surviving continuation. When it transfers, follow the supplied displaced-payload end and new destination. Use return, break or continue directly only when they cross exactly this work.

### Rust form of a failing interval

An interval here is the native code leading to one selected failure destination. Use the entry and context already supplied at each site. Never group sites by comparing reconstructed paths. In `emit/statements/exits` choose the first applicable form below, once for the interval. The expression handlers and printer have no independent choice.

1. **Tail result or `?`.** For PassOn return the final Result directly in tail position. Otherwise use `?` when the enclosing Rust Result receives the unchanged error. A task execution boundary delivers Failed instead. Never cross explicit work or a local handler this way.
2. **Short-circuiting chain.** Use `and_then` as in [reading 3](body-readings.md#3-one-file-and-three-uses) only for consecutive calls that all return unit, with no intervening statement. Each error must stop the chain at the same entry. The calls must retain their own observation points and end their temporary loans at each call. Run the common suffix once on the saved Result.
3. **One labelled block.** Break to one enclosing block with the selected error. Prefer this when failures occur at statement boundaries and the same block can carry the success value. Also use it whenever the interval must preserve an outward return, break, continue, suspension or a borrow that cannot cross a closure. Preserve embedded effects in place with a local match in that case. The locked region in [reading 4](body-readings.md#4-retiring-the-broker) uses this form.
4. **Local Result closure.** For remaining embedded failures such as the post-lock tests, loop requests and arguments in reading 4, use one immediately invoked closure so `?` exits just that interval. No return, break, continue or await may leave the interval. The closure must preserve capture rights, evaluation order and end timing. Consume its Result at the existing destination.

## 5. Runtime activation

`needsFrame` uses this closed list. It answers whether a resumable Rust activation is needed. A pin does not imply a new heap root or a second scheduler.

| Selected form | Activation |
| --- | --- |
| Ordinary or ConstructorBody | Plain native stack. |
| Task with canSuspend false | Execute eagerly and return the ready delivery. Preserve a failed execution as a task result. |
| Task with canSuspend true | Poll a native pinned future eagerly. Let the owning executor hold it across actual waits. |
| SequenceBody | Keep the initial request gate and the resumable synchronous producer in its owner. No executor task. |
| AsyncSequence | Keep the producer gate and resumable request future under the selected executor. |

Use the driver, signature and Invocation.requiresExecutor for admission. Storage.suspended describes placement of a home, never a frame decision. For a selected immediate child use its exact producer and requiresInlineResume. Keep a child in the parent when the approved containment permits this. A recursive future requires finite indirection. Only the selected retained or background task needs an independent root. Keep the same executor for every later poll and close.

For a synchronous or asynchronous producer use the ordinary request protocol, including a direct producer call used as the source of a single loop. ItemDelivery.sourceUnchanged addresses mutation during traversal. It grants no permission to keep a producer local to the loop. Do not follow holders or inspect callers to decide containment.

At a suspension use the exact case for the active context. Even a ready answer observes turnRequired and cancellable. A ready edge goes to ready. A pending edge goes to pending, keeps live bindings, support, outstanding child, held offer and waiting context, and resumes only at resume. Receive ValueDelivery, ErrorDelivery, RequestDelivery or ExhaustedDelivery once and enter its indicated outcome. Never repeat a selector, loop test or argument prefix.

closeUnopened uses initial and ends the inputs without executing a producer statement. closePaused invalidates the outstanding notification, closes its child in the supplied order and enters the stored closed outcome. An offer remains owned until accepted. Only an unclaimed offer can take EndOffer. Drive selected closure to completion before releasing storage. Preserve Delivered, Failed and Closed independently, including a failing close. A dropped future cannot deliver this result.

## 6. Output boundary

Print native rows only. Preserve authored spellings and case, qualify collisions and escape Rust keywords where possible. Use fresh names only for compiler storage or an unavoidable Rust encoding. Emit `#![forbid(unsafe_code)]` in each safe root. The [safety boundary](08-tests.md#safety-boundary) applies to every native exception. A user premise never authorizes unsafe machinery in a generated body.

Hold each closed source function to the [shared charge](../../../shared/design/hld/body-examples.md#4-size-tests) including all its generated continuations and helpers. Four times the source is the maximum. If a fact required for direct output is missing, report its source example, missing answer and field to shared before proceeding on that form.
