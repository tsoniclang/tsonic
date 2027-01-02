# Mojo writer LLD

[Mojo design](../HLD.md) · [Typed bodies](../../../shared/design/hld/bodies.md) · [Native decisions](body-answers.md) · [Fourteen outputs and charges](body-readings.md) · [Declaration tree](../lld/src)

## Boundary and order

The declaration tree includes the generated signatures of retained files and the proposed signatures and responsibilities of changed and new units. A design call is an inert placeholder. Only the future compiler under src will produce Mojo. A folder has at most 20 immediate units. A file has at most 1,050 lines, a function at most 120 lines and a signature at most five inputs, counting the explicit receiver. Split native work at its owning operation. Keep the two recursive families intact.

Use the common outline for the [five body reads](../../../shared/design/hld/bodies.md#2-interface). The same statement and expression names apply to all targets. Differences here are the Mojo module tree, origin-qualified homes, physical release, closed task and device ABI and the spelling of native transfer. There is no translation from an older executable form.

1. [Mojo.emit](../lld/command/target.ts) passes the caller's mutable Assembly to emitMojo and emitProject. [selectExports](../lld/src/selection/exports.ts) invokes shared select once. Only shared advances the project counter. Lower a SelectionIssue to a located refusal, preserving its reason, entry position where present and related site. Withhold all files on failure.
2. Borrow assembly.program after selection. Build OutputOrder, Layout and OutputNames from selection.facts and published declarations. Facts.index.body, constant, delivery and ownsDelivery select the native alternatives. Facts.dispatch supplies their reachability. Facts.bodies supplies numbers only. No access to its code, a verified body, proof operations or storage slots. Reuse native type layouts by closed type, never by printed name.
3. [writeBody](../lld/src/emit/body.ts) reads the body of the published definition once for the selected domain. This includes arrows. Use closed applications for admission and their call supplies. A closed selection cannot replace the joined body. Choose homes from bindings in position order. Each home records its representation and whether it requires a physical end. Include the exact retained binding references once, call body.cleanup(retained, needsPlan) once and keep that projection for this layout. Enter statement(root). Reference families, positions and owner stamps stay intact. No reference from another selection is admissible.
4. [writeStatement](../lld/src/emit/statements/statement.ts) reads the statement and calls the one writer for its kind. [writeUse](../lld/src/emit/expressions/expression.ts) is the only operand entry. It opens the edge at its observation and delegates to writeExpression. Expression writers never enter statements. A function value refers to a separately selected body. A prefix remains in the chosen expression arm. The selected point identifies the event, including its phase. Context selects the applicable outcomes. A missing edge, an impossible edge, local continuation and a departure are distinct.
5. Build the native tree while visiting children once. Read-only references to already selected metadata, symbolic destinations and the projection need no traversal of child syntax. Link records imports, adapters, constructor requests and error sites at their actual use. Descriptors.collect folds those demands once per module. Seal structural initializers after all demand, then print. Module order, quotation and precedence cannot change evaluation order.

## Body entries

Every row enters [writeBody](../lld/src/emit/body.ts) through emitModule using the selected number and domain. Each invocation consumes the same five reads. References to an already emitted routine never start a second visit. The functions after writeBody below only attach the native result.

| Kind | Writer |
| --- | --- |
| Ordinary function | writeBody in Host, then sourceRoutine for the free function |
| Method | writeBody in Host, then sourceRoutine with the selected receiver |
| Constructor | writeBody in Host, then sourceRoutine for the initializer with ConstructorBody.receiver |
| Closure | writeBody, then writeClosure attaches the routine to the selected environment |
| Synchronous generator | writeBody, then activation with unopened first request and close |
| Async function | writeBody, then sourceRoutine for immediate completion or activation for a possible pause |
| Async generator | writeBody, then activation with both request and wait delivery |
| Device kernel, device helper or device closure | writeBody in Device at the selected number, then writeSubmissions refers to the emitted entry |
| Class end hook | writeBody, then sourceRoutine. The typed consuming release calls it at the selected end |
| Module constant with executable initialization | writeBody for its selected initializer, then the constant accessor calls it. A stored literal has no body |
| Generated copy | writeBody at its own selected identity, then sourceRoutine with the closed signature |
| Adapter with a program body | writeBody in its supplied domain, then the native adapter calls that routine |

Only wrappers assembled entirely from native ABI operations, data declarations, literal accessors and runtime calls lack a selected program body. They may never stand in for one. The architecture boundary forbids imports of proof identifiers (operation, slot or block), verified bodies and step readers in targets and the CLI, including through re-exports. Shared must expose no such reader to these clients. This is enforced by the common architecture inventory, including the shared export list.

## Storage and evaluation

Keep a stable value in a local. Use an origin-qualified reference for an address, a stable typed cell for shared mutation and a typed field for storage surviving suspension. A loan of a scalar becomes a value only for an unchanged observation with no address, escape, identity or backing demand. Conditional initialization gets a presence flag where a native variable cannot represent the hole. Partial initialization gets separate initialized parts. The selected storage and support facts authorize every lifetime. Mojo chooses the carrier.

Evaluate the root, selectors and checks in the supplied order. Save coordinates for a place. Save contents only at the requested read. An immediate native expression is legal only when its observation, possible failure, activation, handoff and last support stay at their named points. A late read across a modifying sibling gets a named value before that sibling. Bind complex arguments at those cuts, including a callee or receiver with effects. Exercise simultaneous rights at the joint cut. A deferred right begins after its named child. At prepareCall use Expression.kernel to bind a specialized host or submission. For a provider use prepareLibrary for the formal conversions, adapter preparation and callee binding. A failed preparation ends just the acquired owners on the caller side. Commit transfers together at handoff. Only then may invoke enter the bound routine. No launch lookup or fallible argument conversion follows handoff. The callee owns its inputs even when invocation fails.

A switch whose labels are all numbers, truth values or texts, and whose subject is a plain value of that type, is a native `match` with one `case` for each label. Labels of one arm that share a body stay an `if` with `or`, as does a union, a subject behind a loan and an arm that the plan has decided. Use native if, match and loops when the selected labels, fallthrough, test, step and continuation targets coincide. Effectful case labels run only on the still unmatched path. Evaluate a switch subject once. Share one arm for grouped labels. Keep the matched arm index for genuine fallthrough. A jump crossing loops sets the selected exit at the inner boundary and propagates it until the named containing loop. An error in an intervening finalizer may replace it. A return, break or continue cannot leave a finalizer. A loop with a step reaches that step on continue. A traversal continues to request. Save the cursor through close and distinguish exhaustion from a failed request. PatternCheck occurs between the surrounding default and acquisition events, including for a fixed position. Spread owns the installed prefix only. Use the published growth right solely for its matching destination.

## Choosing the native exit

Apply the following rules in order to each lexical scope on completion of its single visit. These choices produce syntax for the projected work. They cannot change its form, discard a change or combine different entries. A source Protected.finalizer and a replacement are separate constructs.

1. **No finally for a null region or no work.** Emit the selected departure changes, pending transfer and arrival. A null region still permits an independent local store plan. A non-null region initializes its flags on every activation, even if a particular entry starts at NoWork.
2. **No finally for a common straight tail.** For an Ordered region with one normal continuation and the same suffix on every departure reaching the tail, emit that suffix after the protected code. If failures also reach the tail, save the exception in a typed pending value. Propagate it only after all enabled ends. A suffix reached only by failure uses a local except. The second and third readings illustrate these cases. A fallible last end can raise directly only if its failure disposition and residual work coincide with that raise.
3. **One native finally.** Use it for remaining Ordered exits only when all active departures cross one lexical boundary, use the same suffix and have the same guard snapshots and changes there, the protected interval cannot pause or resume across the boundary, and every normal destination and exceptional disposition is exactly Mojo's native propagation. There must be no pending owner needing a residual end or installation on displacement. A finalizer may raise only where native propagation implements the selected replacement and subsequent work. Generate the ends once. Save an error and continue when an earlier end can fail before another end.
4. **Explicit joins in all other cases.** An Ordered region still emits one ordered list with the supplied start index, guard snapshots, failure exits and shared suffix. A GeneralRef uses writeGeneral and the supplied StepRefs. Name each used entry and step once. Structure the joins as native conditionals on the incoming start or saved destination. Carry a typed pending value only where necessary. Shared suffixes occur once after joining branches. Do not reconstruct a new order, expand paths, nest a finally for each end, emit a runtime plan table or interpret actions.

At each departure snapshot Entry.sample before departure and entry changes. Apply each change once, using its original unless value. A skipped end skips its before list too. Clear active duties before the consuming call. An ordered chain retains the latest escaping failure and takes onFailure after the list. An action in a general plan takes its own failure departure immediately. Follow success, PassOn, EnterCleanup or Handler as selected. Handler reaches the indicated lexical or resumed catch. No end can consume the same occupant twice.

A store prepares the destination, old observation if required and condition once. Only the writing arm prepares the replacement. Old storage remains untouched on preparation failure. A single unconditional installation common to both old-end outcomes can be the sole body of one finally around that end. Otherwise follow the exact projected steps, including an Install after failure. No later arrival repeats it. For source finally, emit its body once after a common join when all paths reach that join. Use native try/except/finally only under rule 3's propagation and suspension conditions. Otherwise save the selected pending transfer and use explicit joins. A locally caught error preserves that pending transfer. Where the join of a finalizer belongs to several native groups and only some of them end an owner, that owner stands in a `Keep`: Mojo does not connect the choice behind the finalizer with the end inside it. A finalizer whose end has no row for the active context is not left on that way, so nothing is written behind it. A returned literal needs no name in front of the cleanup. A replacing error follows the supplied residual plan for any displaced owner. An await suspends in the source finalizer under CLOSE01. A yield in the source finalizer is refused by FINALLY02 unless it belongs to another function. A yield in a protected body or handler remains supported. A return, break or continue cannot leave it.

## Choosing a runtime frame

[Frame](../lld/src/emit/frame/frame.ts) is compiler state for every body. [needsFrame](../lld/src/selection/frames.ts) has this exhaustive decision table for generated storage.

| Selected form | Runtime representation |
| --- | --- |
| Ordinary, ConstructorBody | Plain def or initializer. A pause would contradict the selected form. A device routine always runs synchronously. |
| Task with canSuspend false | Run eagerly to the completed or failed typed Task result, including synchronous errors. No saved activation. |
| Task with canSuspend true | Eager entry and a typed activation for a possible pending edge, including a required turn. Store state when yielding, even for a ready value requiring a turn. |
| SequenceBody, AsyncSequence | A typed producer from construction until close, even when its first request finishes without pausing. Unopened close must run without entering the body. |

Only suspended homes, required supports, outstanding child or unclaimed offer, protected transfer state and the actual resume discriminator survive a pause. Reuse a held child as the discriminator when there is just one pending edge and context. At multiple points use the selected continuation and context. No replay of a loop test, callee, selector or prefix. Read ready, pending and resume separately. Honor turnRequired and cancellable even for an immediate producer. Read closed at the suspension point in the applicable context. Revoke notification before detaching. Resume a closing finalizer to completion. Deliver an offer once or follow its EndOffer. The driver owns retained roots at the supplied transfer. A native raises inside the step is translated to the task outcome by that driver.

When every terminal exit shares its remaining ordered work, the typed driver can use the consuming close method for that common tail. It publishes the pending value or error only after close, and a failure there takes priority. Never run close on a pending step. For different residual exits, finish the specified work on the corresponding edge first. The closed case always uses its own selected entry.

## Device and host boundary

A selected number identifies the exact device binding inside Device. Invocation.device identifies a direct device helper. Generate the selected routine once, refer to it from the launch adapter and emit each environment in capture order. Use Facts.kernels.hostNumber and hostInstance for the correspondence with host bindings and deviceNumber for device bindings. These numbers index the selected bodies and native name tables directly. Read Expression.kernel on the host before handoff. Forward.number identifies a Host body at a Call or FunctionValue. For Submissions, use launches[i] for the corresponding Call.inputs[i] only. Null denotes an ordinary input. At a device capture read body.binding(body.signature.captures[i]).supplier. A present supplier.invocation is the nested Device number. A null supplier uses the captured data type. No fallback to a host instruction, proof slot, matching environment or local supplier search is allowed.

A provider binds the actual incoming, callable and result types. Use selected invocation numbers and the distinct invocation and end executor answers on each retained formal. A fresh worker takes its own executor. Keep root lifetime and cancellation separate from the native dispatch layout. The target has no second path for a bounded library call.

## Recursive value release

The scope projection chooses **when** a typed value ends. The following three files implement what happens *inside* the consuming method for a recursively shaped value. None takes a proof body or a scope projection.

- [step](../lld/src/emit/releases/step.ts) emits the iterative release driver and per-type cases that dismantle a recursive value without growing the Mojo call stack.
- [stepped](../lld/src/emit/releases/stepped.ts) holds the tree link, current type, release stack and optional executor while appending native statements to one such case.
- [pending](../lld/src/emit/releases/pending.ts) transfers owned fields into per-type value stacks and records their type order so each next field can be consumed without an erased address.

## File disposition

Every row names a folder under [src](../lld/src). Each name denotes a TypeScript file. A number in parentheses counts physical source lines. In Change, the first number estimates existing lines retained, the second estimates new lines. In New the number estimates the whole file. Stay and Go give exact current lines. A zero retained count means a complete replacement even when the common outline reuses a path.

| Folder | Stay | Change | New | Go |
| --- | --- | --- | --- | --- |
| `.` | — | index (108 + 10) | — | — |
| `emit` | — | body (0 + 105), module (135 + 68), routine (65 + 110) | — | — |
| `emit/adapters` | apply (198), archive (112), driver (21), entry (89), foreign (212), hidden (134), local (152), runtime (126), view (34), worker (204) | checks (95 + 76), combine (43 + 45), device (55 + 90), kernel (200 + 86), library (22 + 73), numeric (40 + 32), roots (245 + 118), slice (29 + 35), subscription (242 + 10) | — | — |
| `emit/cleanup` | — | — | ends (189), entries (178), general (176), ordered (157) | — |
| `emit/control` | — | — | — | control (146), finalizer (199), jump (147), part (231), resume (155), round (586), scope (783), suspend (487) |
| `emit/expressions` | — | — | calls (189), construction (206), expression (570), places (242) | — |
| `emit/frame` | expression (141) | frame (0 + 278), kernel (30 + 71), link (400 + 68), source (0 + 22) | bindings (154), events (102) | placement (110), projection (75) |
| `emit/operations` | — | list (149 + 76), machine (145 + 77), word (60 + 35) | — | build (212), call (181), closure (307), compute (149), element (26), parts (289), transfer (266) |
| `emit/releases` | pending (308), step (536), stepped (91) | ending (295 + 28) | — | flags (78), handler (18), release (128) |
| `emit/slots` | moved (45) | — | — | access (112), append (227), field (75), home (265), incoming (73), level (127), literal (58), mention (42), operand (475), plan (221), point (124), space (395), store (145), variable (629) |
| `emit/statements` | — | — | exits (240), iteration (238), statement (722), stores (141) | — |
| `emit/suspension` | — | — | close (145), resume (283) | — |
| `emit/types` | callbacks (87), carrier (25), fields (260), receiver (141), variant (390) | activation (174 + 223), arrow (0 + 55), device (216 + 56), dispatch (516 + 64), environment (118 + 113), fixed (8 + 50), frames (78 + 24), sequence (133 + 50), struct (218 + 41), traversal (45 + 93), typing (368 + 49) | — | — |
| `emit/values` | arm (173), choice (198), constant (420), fields (110), packed (134) | array (12 + 19), guard (50 + 39), number (307 + 59), text (55 + 48), union (150 + 90), view (66 + 68) | — | place (493), position (135) |
| `layout` | box (35), class (58), pending (91), shape (195), union (78) | constant (136 + 34), environment (37 + 70), layout (76 + 48), loan (68 + 29), raising (30 + 32), release (78 + 30), step (100 + 26), view (29 + 10) | — | thread (88) |
| `printer` | code (665), module (131), names (166), numbers (28), strength (88), struct (81), types (162), words (165), writer (28) | — | — | — |
| `project` | files (91), manifest (76), start (49) | emission (147 + 75), options (26 + 2) | — | — |
| `runtime` | catalog (261), files (17) | — | — | — |
| `selection` | arguments (216), links (594), native (435), qualification (64), structs (283), taken (45) | attributes (130 + 16), callables (114 + 40), closures (36 + 17), constructors (89 + 18), exports (76 + 42), frames (101 + 47), kernels (6 + 7), methods (104 + 25), modules (135 + 21), names (109 + 14), select (89 + 36) | — | elements (531), paths (342), position (157) |
| `tree` | binding (14), block (13), expression (198), intrinsic (128), item (189), literal (55), operator (75), precedence (18), routine (55), rows (43), run (12), statement (211), tree (56), type (206) | — | — | — |

Of 163 existing files, 64 stay unchanged, 59 change and 40 go. With 16 new files the writer has 139 files. The whole control folder disappears. Only the move spelling helper remains in slots. It looks at the native lvalue to distinguish a Mojo move from taking through a reference. It knows nothing about proof storage. Body, frame/frame and frame/source retain their paths for the common interface and none of their earlier implementation.

Outside src, command/target changes its input to the original mutable assembly. No other command unit changes. The reader, host and host/backend trees stay. Their signatures are in [command](../lld/command), [reader](../lld/reader) and [host](../lld/host). The single [design stub](../lld/design.ts) belongs only to the skeleton. These trees are excluded from the denominator.

## Source size

Count all lines including imports, comments and blanks under compilers/mojo/src on the combined design base. Count a changed line once as removed and once as new. The first column is measured. The other columns are implementation estimates, independent of the length of the declaration skeleton. They allocate space for a single recursive family per dispatcher, separate native helpers and no proof reader. Allow 114 lines each for the two dispatchers and their common setup, then an average of 24 lines for each of the 19 expression forms and 32 for each of the 19 statement forms. Reuse the tree constructors and typed arithmetic helpers. The 154 lines for bindings cover the home record and a linear selection from Storage plus the retained set. The 178 lines for entries cover projection, destination naming and routing. They contain no discovery of supports, effects, scopes or cleanup order. Adapter, release and type code keeps its native portions. The removed slot, control and operation walkers have zero allowance to return.

| Folder | Today | Stay | Go | Come | After |
| --- | ---: | ---: | ---: | ---: | ---: |
| `.` | 118 | 108 | 10 | 10 | 118 |
| `emit` | 1226 | 200 | 1026 | 283 | 483 |
| `emit/adapters` | 2992 | 2253 | 739 | 565 | 2818 |
| `emit/cleanup` | 0 | 0 | 0 | 700 | 700 |
| `emit/control` | 2734 | 0 | 2734 | 0 | 0 |
| `emit/expressions` | 0 | 0 | 0 | 1207 | 1207 |
| `emit/frame` | 2159 | 571 | 1588 | 695 | 1266 |
| `emit/operations` | 2036 | 354 | 1682 | 188 | 542 |
| `emit/releases` | 1487 | 1230 | 257 | 28 | 1258 |
| `emit/slots` | 3013 | 45 | 2968 | 0 | 45 |
| `emit/statements` | 0 | 0 | 0 | 1341 | 1341 |
| `emit/suspension` | 0 | 0 | 0 | 428 | 428 |
| `emit/types` | 3926 | 2777 | 1149 | 818 | 3595 |
| `emit/values` | 2677 | 1675 | 1002 | 323 | 1998 |
| `layout` | 1547 | 1011 | 536 | 279 | 1290 |
| `printer` | 1514 | 1514 | 0 | 0 | 1514 |
| `project` | 487 | 389 | 98 | 77 | 466 |
| `runtime` | 278 | 278 | 0 | 0 | 278 |
| `selection` | 4311 | 2626 | 1685 | 283 | 2909 |
| `tree` | 1273 | 1273 | 0 | 0 | 1273 |
| Total | 31778 | 16304 | 15474 | 7225 | 23529 |
| Share of current src | 100.00% | 51.31% | 48.69% | 22.74% | 74.04% |

The projection removes 8,249 lines net, 25.96% of the present writer. This estimates compiler size. The separate fourfold limit applies to each generated function, including everything emitted exclusively for that function.
