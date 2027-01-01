# Interface for the four writers

[Typed bodies](bodies.md) · [Internal Program rows](../lld/program/rows/program.ts) · [Queries and selection](../lld/program/targets/publication/select.ts) · [Source contracts](../../test/cases/public-contracts.test.mjs)

## Boundary between shared and a writer

Shared states what follows from the program, including who can change a value, how long it lives and
which instances have equivalent selected operations. These are permissions. A writer decides whether
and how to use a permission. Keeping the checked concrete operation is always valid. Shared makes no
cost or speed decision. Representation, bounds and expressibility enter as data supplied by the writer.

Under [rule 62](output.md), Definitions.groups reports equivalent instances from the selection alone.
A writer may use one, several or all definitions in each group. To express its own splits, call refine
with opaque keys per type and per instance, indexed by program id. Different keys split members.
A split propagates to callers and enclosing layouts. Equal keys never join different groups. The writer
owns the result. The original groups, program, closed arguments and application sites remain intact.
Use the original slot, expression, call, result and field types to identify binders at each occurrence.
A variable in an original type identifies its declaring scope and parameter position. Read both. A
question left by inference is not a declared parameter and supplies no such correspondence.

Use this interface for JavaScript, C#, Rust and Mojo. Program owns closed
meaning and all possible routes. Selection owns the reachable subset and
its precise failure and storage answers. The writer owns layout, native
instruction selection, linkage and rendering. Each id below belongs to
one Program. Keep its original site through specialization and selection.
A null optional field means the stated absence. A missing required answer
is a publication failure. No writer retries by checking syntax or by
matching the name of a type.

Storage flags alone never require an end, a wrapper or a field, and a
plain value without an end stays a plain local.

## Source comments

The [scanner](../lld/syntax/tokens/scan.ts) distinguishes comments from
literal text. [Program](../lld/program/rows/program.ts) attaches authored
comments once, in source order, to declarations, fields, parameters and
statements. Query `program.comments(siteOf(program, origin))` for a
declaration or its name and `program.comments(statement.site)` for a
statement. The borrowed group has ordered `items` and `blankBefore`. Missing
sites share one empty group. Keep a site only for comments or an authored
gap. Inside a block preserve one blank before a surviving statement and
its leading comments when a blank line precedes the first leading comment
or, in its absence, the statement. Treat CRLF as one break. A gap alone is
enough even in a file without comments. Never take blank lines from the
interior of comments or literals. Emit the gap only when another statement
precedes it in this block. Attach the group once, leading on the first
emitted statement and trailing on the last. Omit erased sites. Member and
function separation is independent of these gaps.

[Comments](../lld/program/rows/comments.ts) carry lines of text, whether
they document the declaration and whether they follow the construct.
The writer chooses safe native delimiters and indentation at the matching
construct. Keep documentation with its declaration through selection.
Tool directives do not transfer. No writer scans source or generated text
to decide where a comment belongs.

## Native export identity

A reader may describe the shape of a native export with `declareBinding`. Give a class or function its public name and a unique id. Give each constructor, method or static method its own id, the exported owner name and the number of formal slots in the native implementation. Count defaults and rest as one slot each. Exclude an implicit receiver. Count explicit receiver parameters and hidden formals. A class row has count zero. A function has no owner. Pass these rows in the defining module, owner first.

With `nativeSlots(project, slots)` the target supplies data describing which loans need a separate location key in its calling convention. Select ordinary mutable loans, mutable slices and shared loans of interior storage (UnsafeCell or Word) independently. A target can also require a method of a plain value to bind a static member with an explicit first input for the receiver. Count that input and any key it needs. This does not change constructors, declared static functions or packed values. The default needs no key or explicit receiver. Use the same choices to write calls. For a checked signature count each explicit input once and add one slot per selected input or result key. Shared adds one trailing slot when the contract requires the caller's executor. Compare exactly before publishing a binding, even for a declaration with no callers. Do not call the reader during the check.

An export can have both a shape and a typed description. A reader supplies the descriptions it can prove without searching the importing source for uses of `binds`. Shared selects the description at the use.

* For an authored `native({ binds: X })`, use the shape if present. Check the kind, member and parameter count before publishing its id. The authored signature and effects are the contract. If only a typed description is present, compare the two contracts in full.
* For an ordinary type or value import, require the typed description. A shape alone never makes an ordinary name available.

A native type argument with `storage: "exposed"` is visible through the
contract but contributes no held value, loan, pending result or cleanup
edge. Preserve type exposure and the declared transfer requirements.
Both Reservation and ProcessReservation expose H and T. A reservation
holds the slot identity and can roll back a vacant entry. It never owns
the allocation's header or payload. A pending result still owns its
undelivered value.

A copy of a native handle does not own the payload. Keep hidden stored arguments in the escape, finish, suspension and thread checks. Ending a copy runs no release, loan read or cleanup hook on its payload. A call that takes a stored owner out transfers its ordinary cleanup duty to the result.

A closed class publishes the Send and Sync capabilities it explicitly
declares and proves, including unconditional trusted promises. A class
with the same fields and no declaration needs a separate demand.
Publish the closed proofs for explicit Send and Sync bounds of native
applications and for every checked capture in a transferred or shared
callable. Publish precisely the capability required at the capture.
A read loan requires Sync. An owned capture follows the callable's
requirement. Follow nested callables to their own environments and
structural values through their fields and elements. At an author's promise,
follow only its stated premises, each with its own capability. For example,
a Sync promise on Mutex<T> requiring Send<T> does not grant Sync to its
interior cell. A writer can use a conditional promise only for a closed
type and capability reached by this proof. The mere presence of the type
or the promise is insufficient.

## Reusing native inspection documents

The [shared command](../../../../cli/command/design/21-command.md#5-what-a-target-gives)
owns one store of successful native inspection documents. It stands
beside the installed packages.
Apply the same rule to every reader, installation and package, including
the standard libraries. A target determines what its tool reads and how
to interpret its document. Shared owns the key, reuse decision, storage
and publication. Both command hosts use the same implementation and
format. The frontend performs no I/O. A reader that has no expensive
document to reuse needs no cache entry.

**Unit of reuse.** At the normal point of demand, resolve the selected
module and package instance for the current request. Ask the reader for
the inputs to one tool result. Reuse only that result. Keep it in the form
that the reader works with, without the fields that it never reads. A hit
then neither starts the tool nor reads, parses and indexes what the tool
printed. Bind it afresh
under the current request, including qualification, version and format
checks, input registration, diagnostics and original source sites.
Never persist a Program id, a checked binding, a selection or a release
decision. A hit cannot make an absent installation available, avoid a
required tool or restore check, authorize an invocation, or start a tool
for an unused module.

**Identity.** An entry has a question and inputs. The question is everything
that is known before the tool runs. The inputs are the files and variables
that the tool used, each with its contents. An entry applies if the question
is the same text and every input has the same contents. Use a versioned, unambiguous encoding of the following
inputs and a content digest. Preserve ordered lists. Sort sets and graph
rows by their complete identities. Visit each resolved node once and
record the directed edges, including cycles.

- Include the target and ABI, host and target systems, actual tools and
  builds, reader and document formats, effective arguments, features,
  conditional settings, configuration and relevant environment.
- Include the requested module, resolved package and module identities,
  ordered search roots and every selected dependency through the standard
  library. Identify each file by its logical role and exact contents.
  Include paths when they affect the result. A version string, timestamp
  or filename alone never establishes identity.
- Resolve again on lookup and before publication. Account for absent
  candidates that could change the choice. If `a` imports `b` and an
  earlier root gains its own `b`, the old document for `a` is stale even
  when neither original file changed. A complete conservative input set
  is sufficient. If the reader cannot account for the inputs, do the
  ordinary inspection without reading or publishing a reusable entry.
- An entry keeps the digest of each input file, and its state: device, file
  number, size, modification time and change time. A file in the recorded
  state has the recorded contents and is not read again, because a write sets
  the change time and no program can choose it. A file in another state is
  read and its digest compared. Record no state whose change time is less
  than two seconds old. For a folder compare the names in it. A file that
  was absent is an input too. An entry stops to apply when it appears.

| Reader | Inputs that must be accounted for |
| --- | --- |
| Mojo | The selected `mojo doc` input, package contents, imports and their resolution beside the source and through the actual include paths, toolchain and standard modules. The same operation serves a single file, an installed package and std. |
| Rust | Inspect core and std under the actual toolchain, sysroot and target. For crates preserve the part of the locked offline graph below the crate, package instances, features, Cargo configuration and native or generated inputs of [Rust part 6](../../../rust/design/hld/06-libraries.md). Inputs of the sources, of a build script and of a procedural macro are those that Cargo itself uses to decide whether it compiles a crate again. A build script that names none counts with every file of its package. |
| C# | The reader reads the metadata of the assemblies itself. The store has the report of the source inspector: its inputs are the properties and the `Using` items of the evaluated projects, the C# sources of these projects and of the program, the compile references, the inspector, and the compiler and the version of the SDK. The evaluation of a project by MSBuild is never stored. Its answer can depend on every file, folder and variable of the computer. Keep missing and stale assembly diagnostics. |
| JavaScript | Apply the same rule to any reusable reader document. Keep dependency resolution and source locations specific to this installation. |

**Place.** The store is `node_modules/.cache/tsonic` in the nearest
`node_modules` at or above the folder of `tsonic.json`. Take the real folder of that `node_modules`. The packages of
one workspace share it, and a project below uses that of its parent. Tsonic
makes no other folder for it and writes nothing to the home folder of the
user. The store is outside project inputs, generated output and published
packages. It goes when `node_modules` goes. Any part of it can be deleted at
any time. There is no command and no setting for it. Without such a
`node_modules`, inspect without a store.

An entry has the place `<target>/<package>/<version>/<digest>`. The digest is
that of the package source, features and platform. A changed input or
toolchain thereby replaces the entry in its place. On publication remove the
versions of the same package that the current project does not use, so that
the folder does not grow with each update.

**Read and publication.** A lookup checks
the complete identity, schema, length and content digest and validates
the document through the normal reader. A missing, partial, incompatible
or corrupt entry is a miss. Do not replay cached paths or diagnostics
from another invocation. Reuse across working folders requires identical
effective inputs and a document independent of the old location.

On a miss use the ordinary reader and its existing trust, execution and
workspace limits. Rust probes and build products remain under
`target/tsonic/read`, which holds work in progress only. The shared store is the sole persistent reuse
decision for the document. Do not maintain a second target index that
can accept it independently. Cache no failure, incomplete output or
answer with unreproducible diagnostics. Preserve the original tool failure
once. If inputs change during inspection, discard that answer and resolve
again before accepting it. Never fall back to a previous successful answer.

Publish a complete validated entry atomically from private temporary
storage on the same filesystem. Concurrent writers can produce the same
answer. A reader sees a complete entry or a miss, including after a
crash. An inaccessible optional store leaves the ordinary uncached path
available. Failures of required inspection work still follow the normal
diagnostic route.

**Evidence.** Compare cold, warm and uncached checks and builds on both
hosts. Count actual tool runs and compare selected declarations, registered
inputs, findings with locations and output bytes. Include a fresh project
using the same installation, two versions, an import cycle, a changed
transitive file with preserved timestamps, a nearer import, removal,
toolchain and std changes, a deleted store, changed flags, incomplete dependency knowledge,
a failing tool, corrupt and interrupted writes and concurrent readers.
An unchanged complete hit skips the expensive inspection. A changed
dependency invalidates every affected document. An independent document
remains reusable when its full key still matches.

## Delivery

1. Supply the target, ABI, supported systems and native reader to the
   project. Resolve the active source edges under [module resolution](../../../../docs/language/LANGUAGE.md#project-and-names)
   before native discovery. Bind once. The same selected declarations feed
   verification, constant evaluation, emission and linking.
2. Obtain the assembly and its immutable program from the [frontend](../../../../docs/guide/frontend.md).
   The command passes that same assembly to `Target.emit` as `mut<Assembly>`
   in every target. Only shared selection advances its stamp source. Keep the
   program read-only and take any lasting program loan after selection.
   A writer can read selected declarations and layouts. For a body it
   uses only the [typed interface](bodies.md#2-interface), including for
   generated code, kernels, waits and producers. The shared compiler alone
   indexes proof operations and reads verification pools. No open instance,
   slash factory or inferred foreign effect crosses this boundary.
3. Call `select(assembly, choices)` once per output. Selection closes
   [Facts](../lld/program/targets/selection/facts.ts) before publishing
   any body. Use `selection.body(number, domain)` for executable meaning.
   Use `selection.frameCircle(body)` for the group of host frames that
   would contain one another. Acyclic bodies have no group. A directly
   awaited local task call contributes an edge even inside a loop and
   even when the task cannot use local storage. Only compare group
   numbers from the same selection.
   Read the following fields on `selection.facts`. Use `bodies` only for
   body numbers, `index` for
   membership, `demand` for home, reason and first site, `dispatch` for
   indirect suppliers, `outside` for crossing direction, `contents` for
   exposure, `loans` for backing, `ends` and `failures` for the chosen
   cleanup and call graph, `names` for public aliases, `kernels` for device
   code and `attributes` for emitted annotations. Never combine answers
   from different selections. Unsupported selected requirements identify
   the first use and the missing target facility. No partial output.
4. Visit each reached id and domain once. Emit the selected layouts,
   constants, external links and closed code. For each body start at its
   root block and follow typed children. Use the attached transfers and
   [scoped cleanup](bodies.md#5-one-cleanup-per-scope) for handlers,
   replacements, failed ends, close and residual work. Preserve the first
   failing operation and the same exits through native representation choices.

Keep all locations in the compiler. Each writer makes one decision about
emitting source locations, off by default. With it off, emit no source
directives, location comments, site numbers, paths or location tables for
runtime faults. Pass no placeholder location. Keep each required check at
the operation it protects, in the same expression when the target permits
it. A native check suffices only with the same failure and translation.
Preserve error identity, message, handler and cleanup. Neither authored data
nor the compiler's own diagnostics depend on this decision.

Shared dispatch supplies every selected function and interface delivery that can reach each type, following reached conversions in their forward direction. Keep the original supplier identity across any number of conversions. Visit each supplier and destination pair once, including on converging paths and cycles. Use `facts.dispatch.callable(i)` for each link below `count()` to obtain the callable type and its selected body number or external identity. Skip other destinations. Use `deliveryId(i)` and `deliveryType(i)` below `deliveryCount()` for each original delivery and the interface view that can receive it. This includes views without methods. For every method shared links its implementation to the corresponding requirement of each view.

The conversion itself has a separate identity. Use `callableCount()`, `supplierType(i)` and `seenType(i)` for the distinct direct callable widening pairs. Use `interfaceCount()`, `interfaceSupplier(i)` and `interfaceSeen(i)` for the corresponding pairs of interface views. A change of view introduces no new concrete supplier. Shared owns dispatch node numbers. Use `facts.kernels.additionalHosts()` for the extra host numbers, `facts.contents.owned()` to propagate native storage requirements through ownership, and `Supply.at` and `Supply.repeated` to match selected external demands to supplied links.

## Common writer outline

Use this outline below each compiler's `src/emit`. The [five reads](bodies.md#2-interface) are the complete body interface. Names in the right column are functions. A row with several functions groups closely related operations. The names apply to JavaScript, Mojo, Rust and C# wherever the work is the same. Native tree building, type layout, ABI, adapters, runtime, names and printing remain local to the target.

| File | Functions |
| --- | --- |
| body.ts | writeBody |
| frame/source.ts | selectedBody |
| frame/bindings.ts | binding, retained |
| frame/events.ts | eventAt, outcomesAt |
| frame/frame.ts | Frame holds the native output under construction |
| expressions/expression.ts | writeExpression, writeUse, writeLiteral, writeRead, writeProjection, writeTypeTest, writeCast, writeScalar, writeNegate, writeCompare, writePrefix, writeConditional, writeShortCircuit, writeCoalesce, writeConstruct, writeFill, writeInterpolate, writeFunctionValue, writeCall, writeStart, writeWait |
| expressions/construction.ts | installField, appendRange, installGroup |
| expressions/calls.ts | handoff, invoke |
| expressions/places.ts | selectPlace, observe, save |
| statements/statement.ts | writeStatement, writeSequence, writeEvaluate, writeDeclare, writeDestructure, writePatternCheck, writeStore, writeUpdate, writeSplit, writeBranch, writeChoose, writeLoop, writeTraversal, writeProtected, writeReturnValue, writeThrowValue, writeBreakLoop, writeContinueLoop, writeCloseBody, writeOffer |
| statements/iteration.ts | request, deliver, exhaust, close |
| statements/stores.ts | replace, install |
| statements/exits.ts | depart, arrive |
| cleanup/entries.ts | projectCleanup, enterCleanup |
| cleanup/ordered.ts | writeOrdered |
| cleanup/general.ts | writeGeneral |
| cleanup/ends.ts | writeEnd, applyChanges |
| suspension/resume.ts | suspend, resume |
| suspension/close.ts | closeUnopened, closePaused |

### Direction of calls

1. `writeBody` obtains the closed instance or closure through `selectedBody`, which calls `selection.body(number, domain)`. Use the selected host number for each distinct binding and the dense selected device number in the device domain. Name parameters, captures, implicit inputs and result from the selected signature. `binding` reads `body.binding(id)` in the order of `SelectedBody.bindings`, choosing each native home once. `projectCleanup` calls `body.cleanup(retained, through)` once for that representation. For a garbage-collected target without physical release obligations the set is empty. Observable ends and guard changes remain.
2. `writeStatement` starts at the root. It reads `body.statement(id)` and dispatches by kind. `writeUse` handles an operand edge. `writeExpression` reads `body.expression(id)` and dispatches by kind. Keep each mutually recursive family in its dispatch file. For `writeOrdered`, `writeGeneral` and `installGroup`, this rule takes precedence over the file table above when they belong to a mutually recursive family. The remaining files take the corresponding selected facts and native fragments without importing a dispatcher. Statements call expressions. Expressions never call statements. A function value refers to a separately selected body.
3. Keep source order, including the location of each prefix inside its parent. Emit `writePatternCheck` at its own sequence position, after any preceding defaults. Select a store's destination once. Only the writing arm of `Store.condition` evaluates the right side, replaces and installs. Grow in place only with the supplied permission for that matching store. Visit a call's callee, receiver and inputs in that order before its handoff. Enter each decision arm, loop phase, handler and finalizer only at the specified edge. `eventAt` uses the point's node family and phase for a direct read. `outcomesAt` selects the supplied waiting and closing context.
4. At `depart`, and at every other start, sample the guards of the projected first entry before its changes. Apply each change once there, also when no work follows. An enabled end applies its own changes immediately before the end. `writeOrdered` follows the supplied suffix. `writeGeneral` follows supplied actions and guard edges. A failing end takes the residual departure. When the old end fails, the required installation still runs once. Arrival never installs again. `arrive` transfers the surviving result or failure. Prefer native scope and transfer when they express the whole answer. Suspension uses the same entries for cancellation and close.
5. Only the private native representation and its spelling vary. Additional native operations live below these functions. There is no parallel visitor over verification instructions and no writer pass to rediscover a construct, an effect or a lifetime.

Follow every supplied `Outcomes.replacement` once at its phase, including ends of contents removed by a call or assignment, and take its own failure path if an end fails even when the operation has no direct `failed` outcome. A `pop` hands the item to its consumer without ending it.

Every row of a finalizer's `Sequence.enter` continues locally without transfer work, so a native `finally` that preserves the pending transfer runs `Region.initial` once on entry and follows the body's events in their active context.
When an event inside that finalizer has several native groups, select the group by the innermost active `Waiting.entry` in each original row's context, which is present and unique to one group at that event.

### Checking emitted outcomes

Start one `body.emission(cleanup)` record in the writer frame with the cleanup projection used to emit this body. The record tracks every non-null signal of each reachable event in each selected context, including `Impossible`. Selection determines reachability separately for each phase. An unreachable event has no obligations and recording a signal for it is an error.

Shared credits native order for a sequential `completed` outcome. This covers `ContinueHere` and an ordinary completion to the verified structured successor when this projection has no work on the way there. Faults, payloads, continuations, resumption of a pending transfer and receiver or item delivery require explicit handling. So do all other signals, even a jump with empty cleanup. Use the point named on the operation or its operand. Never infer a successor from phase numbers or mark outstanding events in a final pass.

At the operation handling a signal call `handle(event, row, signal, how)` for that one signal. Record explicit work with `writtenSignal`, a transfer or fallthrough supplied by the target with `nativeSignal`, and a checked impossible outcome with `impossibleSignal`. Use the checked index or the actual native group for that event. A read, preflight pass or group comparison discharges nothing. In particular a direct failure decision never covers replacement.

When native switch labels implement the equalities of one arm from `Arm.constants`, call `labels(body, cleanup, id, index)` at that operation. It covers just the arm's key evaluations and decision, including the joint test for grouped keys. Evaluate the subject once and handle the guard and body separately. A writer emitting comparisons handles their signals individually.

Call `check()` before accepting every emitted body, including suspended bodies and device code. Any unmet obligation is a compiler error. Keep the negative test that reads all signals and skips just the replacement of a clearing call, and compare actual ordered cleanup independently.

## Types and instructions

For a [named scalar](generics.md#named-scalar-types) use
`program.types.representation(id)` when spelling the payload and choosing
its native storage. Select the arm, binding, semantic signature and
instance with the original id. The result and input of a successful
conversion share their representation. An ordinary call, branch, return
and throw in the selected body express the dynamic check. There is no
target operation for a predicate and no wrapper allocation.

For JavaScript, C#, Rust and Mojo the same rule applies at each value
position, including constants, captures, argument transfers, equality,
text and generic storage. A backend that already obtains its carrier
from shared needs no extra case. A direct primitive lookup for physical
storage must first use the shared projection. Name an instance or
overload by its semantic identity even if two physical signatures
coincide. The [index implementation](../../../../libs/common/design/LLD.md#ordered-map-index-and-row-storage)
is a library choice on all four targets.

The type row `Carrier(kind, element)` has one of three kinds. A Block owns
the allocation of typed storage. Include the element in storage, exposure and
thread analysis, with any live slots managed by the checked caller of the
raw operations. An UnsafeCell owns the contained element and excludes
immutable-memory assumptions about that element. A Word requires the
atomic width of the element, including the address space for a pointer.
None is an erased user class. Use `program.types` at the closed id and `program.cleanup(id)`
for the closed type and its end. A class holding a carrier is an ordinary
class with ordinary field paths. No target recognizes a wrapper.

```text
MachineTarget = (operation: MachineOp, type: TypeId)
MachineOp     = Storage(action) | Interior(action) | Atomic(action)
              | ListAction(action) | SliceAction(action)
              | ScalarUnit(action) | ErrorAction(action) | ReplaceValue(view: TypeId?)
Order         = Relaxed | Acquire | Release | AcqRel | SeqCst
```

Read the target on the selected call expression. A machine call carries its
closed action. Use `program.driverRoots` for the checked inputs and
`selection.facts.driver` for the reached subset. The call owns its result and
ordered input uses. The type is the closed carrier for the first
three families, the storage or scalar operand type for list, slice and
scalar, the constructed Error for error conversion and the declared place
type for exchange of a value. Only ReplaceValue may have `view`, the
known old type. Compare data-free choices with their named constants, for example
`carrier.kind.same(carrierBlock)` and `storage.action.same(storageRead)`.
Narrow a data-bearing action before reading its fields. Checked input modes are those of the
linked declaration. Carrier arguments are runtime operands. Type arguments
and order arguments are absent from the operand run.

| Family | Complete action set and writer obligations |
| --- | --- |
| Storage | Allocate, Capacity, Put, Read, Edit, Take, End, Transfer, Slide, Free. Use [the storage contract](../../../../libs/packages/memory/design/LLD.md) for slot order and initialized ranges. A Read or Edit lends the real slot. Only End can run a user release. End selects the element end even without another use of T. |
| Interior | Enclose, Open, Exclusive, Access, Inspect. Enclose takes T. Open transfers it out and consumes the empty cell. All three projections have cell backing. Inspect lends for reading and requires exclusion of writers. Access permits interior writes and grants no thread permission. |
| Atomic | Init, Load, Store, Exchange, CompareExchange, FetchAdd. Read `action.order` on every case except Init and `action.failure` only on CompareExchange. Validate the [matrix](../../../../docs/language/LANGUAGE.md#atomic-access) against the closed width. Return the value before the update. |
| ListAction | Len, Push, Insert, Append, AppendOwned, Pop, Remove, Swap, Clear, Reserve, Resize. Only Resize has `action.clone`, the optional selected instance. Compare the other methods with constants such as `listPush`. Len includes arrays and slices. Swap also accepts their writable views. Reserve consumes an additional count. |
| SliceAction | Part, PartToChange. The two Halves obligations use the existing two-destination Split operation, with its actual read or change rights. Never return a hidden pair. |
| ScalarUnit | CharCode, Code8, Code16, FromCode. Preserve early range refusal for a known scalar and the checked conversion edge for a variable. |
| ErrorAction | Error, NativeError, Message. Build a normal error from the message or preserve the selected native identity and payload through conversion, including a single claim. Keep the original site in the compiler. Message reads the error of the target and gives a new owned string. Its type is Error, the error is its one read input, and it cannot fail. |
| ReplaceValue | Swap whole values and their carried origins without intermediate cleanup or failure. No overlapping read of the replacement after transfer. |

The [machine operations](../lld/core/operations/machine.ts) define
the exact list, slice, scalar and transfer behavior. Validate action,
operand count, types, modes, hidden origins, result, direct effects and
absent fields before delivery. Runtime checks follow input evaluation.
Each successful element operation transfers responsibility immediately.
For resize with nontrivial duplication the selected clone id identifies
one closed function including structural field calls. Include that edge in
dispatch, demand, execution failure and cleanup. On failure keep the
successfully grown prefix live, retire the uncommitted temporary and
follow the checked failure route. A null clone on growth requires a
representation copy. Other actions have no clone. A writer never spells
a call to a method called clone.

## What is ordinary code

| Former special case | Delivered rows |
| --- | --- |
| Explicit clone | A direct or interface call for a hook or a checked structural body. Plain representation duplication alone uses Copy. Follow the ordinary failure edge and prefix cleanup. |
| Imported receiver and order overloads | One selected instance, slot call or external, with receiver first. No extension lookup, tag decoding or overload choice during emission. |
| `x.value`, `x[k]` on a user class | Call the chosen read or change method once. The typed place names its loan and referent. Reuse that loan for the entire update. No payload step, repeated call or projected move. |
| User iteration, including Map and Set | Traversal over the source and cursor with one ordinary advance call per request, absence test, fresh item binding, substituted backing and ordered departures. No entry type, key/value step or special Advance variant. |
| Map lookup, membership, replacement, ordering | Ordinary search body, branches, addresses and results. No Find, presence query or target hash contract. |
| Checked arithmetic and extent wrappers | Reachable library body using scalar operations and explicit checks or an acknowledged bound with its test check. No lexical policy propagation or privileged index type. |
| Text methods, positions, regex, reflection records and unknown values | Ordinary classes, records, constants, calls and selected native boundaries. Slash produces constant data. An AST request is discharged before executable publication. No pattern constant, position walk, table generator or dynamic-value switch in a writer. |
| Rc, Arc, Weak, Mutex, MutexGuard, Condvar and Cell | Ordinary constructor, field, call, transfer and cleanup rows. The chosen library body determines synchronization. No guard slot, special grant, lock rule, count upgrade or choice of Rc versus Arc by exposure. |
| MustNotSuspend | The verifier discharges the prohibition before delivery. Frame and close queries already account for live backing. No runtime branch. |

These rules retire the former built-in families, special runtime-list
entries, `SharedOwners`, `Nesting.presence`, `textWalks`, `ExclusiveGuard`
and operation-specific provider plans. Keep the general union `SharedStep`
for fields common to several arms. It has no relation to reference counts.
A user-defined try, loop or callback in one of these bodies retains all
ordinary verification. Never reinterpret a call sequence as a library
operation to recover a lost guarantee.

## Selected boundaries

Read the `ExternalId` of a selected ordinary native call and the existing
`program.external(id).rules`. The linker consumes one resolved implementation
for its declaration, closed arguments, delivery and selected system.
Parameter and result origins, writes on each exit, transfer acceptance,
retention, callback multiplicity, thread, caller executor, requirements
and failure phases are obligations. Preserve a nonreturning operation as
terminal. `Fresh` and `Receiver` are the only special bounded input forms.
For a region handoff use the selected Suppliers and the exact loan ends
under [bounded inputs](../../../../docs/guide/frontend.md#limits).

Keep each checked `RuntimeRole` on the operation or class. Compare it with a named role using `same`, for example `roleTaskSuspend.same(effects.runtime)`. Read its `key` only when producing external text.

The following exhaustive list accounts for the old 48 role responsibilities.
Keep a checked discriminant only where the writer must implement the
operation on a language representation. Read that discriminant through
the existing description and checked type or external row. Preserve the
existing numeric, layout, effect and device rules of the cited chapters.

| Old request | Disposition |
| --- | --- |
| `gpu.at`, `gpu.launch` | Device coordinate or checked launch in the kernel plan. |
| `simd.Packed`, `simd.pack`, `simd.lanes`, `simd.load`, `simd.store`, `simd.gather` | Native vector layout or instruction with known vector width and element type. |
| `memory.list`, `memory.array` | Unfilled storage and fill proof. |
| `pointer.Pointer`, `pointer.address`, `pointer.copyPrefix`, `pointer.cast`, `pointer.read`, `pointer.write`, `pointer.offset` | Raw address layout and exact native operations. No raw address on JS. |
| `task.background` | Hand a prepared task to the same frame as a background statement and return its stop right. |
| `task.suspend` | Register a revocable continuation on the calling executor under the task rules. |
| `failure.host`, `failure.claim` | Preserve native identity and exclusive offer state under the failure rules. |
| `target.linux` | Target system selection. A fixed build gets a constant. Multi-system output gets the selected system test at the checked branch. |
| `thread.handle`, `thread.spawn`, `thread.join` | Ordinary job APIs. The external contract carries ownership, including pending results. |
| `io.endpoint`, `io.lease`, `io.adopt`, `io.acquire`, `io.file`, `io.descriptor`, `io.standard`, `io.close` | Ordinary registration, owner and native calls. No descriptor lifetime logic in selection. |
| `task.spawn`, `task.microtask`, `loop.idle`, `timer.start`, `diagnostics.stack` | Execution services in their package. A background statement still transfers its task through the language Background operation. |
| `pointer.view`, `pointer.edit`, `pointer.heapAllocate`, `pointer.freeBlock` | Ordinary contracted slice projections with pointer-rooted grants and ordinary allocator calls. |
| `failure.damaged`, `failure.detail` | Terminal provider failure and ordinary payload accessor. Neither is a selection role. |

## Entry and executor

The project supplies typed driver roots by declaration id, using the
same ordinary import graph as a user root. They have no user export
or ambient visibility merely by being roots. Select a driver only where
the reached execution needs it. Use a single checked record.

Before binding the driver roots, `DriverBindings.resolve` records the
current layout count. After binding them and before requesting a wrapper
or checking the first body, it asks `Demand.settle` to compute the loan
facts for all layouts introduced by the driver types and external
signatures. A failed settlement stops construction. The next demand
starts after these layouts and may rely on their facts.

```text
Driver = (start: InstanceId?, install: InstanceId?, frame: InstanceId?, report: InstanceId?,
          host: ExternalId?, claim: ExternalId?, executor: TypeId?)
Selection.facts.driver = Driver
```

`executor` names the described class whose method has the `receiver`
callback input. Use this closed type for the hidden executor argument.
It is absent when no selected call needs an executor.

`start` is a checked synchronous closed wrapper taking no source arguments
and returning void. Its body invokes the selected application and drives
its outstanding work on the caller executor. For a library, enter through
the actual exported signature with the caller executor, without a second
application start. A purely synchronous program without background work
enters main directly. Both `task.suspend` overloads use their own
checked external id and `executor: "caller"` effect. Both use the
[same installation function](#suspension-on-the-owner).
Use [frame](#pending-frames) for runnable work and notifications of readiness.
`host` preserves the host payload in the
language error. `claim` changes the offered state once through exclusive
access. The task contract owns completion, revocation and late delivery. The failure contract
owns conversion, first-failure identity and final reporting. Every present
entry is a checked target of the corresponding operation. A missing
required entry fails selection. There is no list of package method names
or separate driver discovery by a writer.

Build the checked `start` as a call to the profile's selected `launch`
overload with `main`. Exactly when a `launch` input exists, the compiler
admits a private source module with no path from a user import or ambient
list. Import the registered launch export and the separately registered worker export when supplied. Both belong to the same driver module. Import application main for
`start`. Check, lower and verify these functions once with the rest of the
sources. Attribute the generated module to the registration of `launch`.
The order of descriptions never changes a path or a finding. Without
`launch` there is no such module and no executor to enter: at a fresh
callback `Targets.job` gives null, and the writer passes the job itself.
For example, a package whose fresh jobs are all synchronous needs no
`launch`.

At an executor receiver callback pass the receiver as its hidden executor.
With a `launch` input, emit for a fresh callback an ordinary private call at the evaluation of
that input. Its two possible bodies take and return the same owned
once-only Send job. `plain(job)` returns `move(job)`. `fresh(job)` returns
the closure `() => worker(job)` with the job moved into it. Generate this alternative only for a registered worker. A worker enters, drains and closes its own executor without applying program status. Both consume
the same input once and have the same immediate effects. Neither may
fail, suspend, invoke the job or leave an additional completion duty.
If a later argument fails, retire the returned value in its normal place.

A receiver-bound job starts on a different thread under its original
region. Apply the same worker choice at that submission, using the job
after the receiver. Keep the original callable visible to the transfer
proof and the region owner. A plain submission calls it directly. For a
submission needing an executor, the selected invocation names a private
entry with the bounded input type. On the worker thread the entry moves
that input into the registered worker. It never returns a callable or
borrows the submitting executor. Keep rejection and its cleanup on the
submitting side. An immediate fresh-region body still runs on its caller.

For a fresh or receiver-bound worker input, inspect the possible suppliers at
the selected call and input through its attached supplier answer. Keep each
supplier's source, its invoked body and the executor demands of invoking
it and of ending the owned captures without invocation. An unresolved
path establishes no proof. Two actions with the same type can have
different requirements. Keep the ordinary calling convention of the
type for indirect calls.

Before demanding either body, close the suppliers of the original input
at that call site. The proof follows values through construction, direct
calls and returns, captures, moves and destructuring. For a record follow
the selected field through each such transfer. On a return, match each
forwarded parameter to the argument of that call. A submission inside
the callee still sees all callers that can reach it. Follow the writes
that reach the read on verified continuations. A replacement cuts off
the previous supply of that path, including when ending the old value
fails after installation. Keep that end at the replacement. Preserve
other fields and real alternatives at joins and loops. Combine the
possible suppliers of that field alone. Two fields with the same once-only Send
type can have different executor requirements. An outside or mutably
aliased source still prevents a closed proof. Include the calls and
releases of the suppliers. Select `fresh` if
any supplier needs an executor, otherwise `plain`. Reject unresolved
suppliers. If a selected job needs a fresh executor without a registered worker, report `Missing driver worker` at that submission. A plain job needs no worker registration. Reject an `executor` or `worker` input without `launch` at admission.
Store the choice by body and call occurrence in the shared selection.
Publish the selected target on that call. All discovery, effect,
release and writer reads use that same decision. The unused alternative
contributes no demand or edges at this site. Keep verified rows immutable.
The writer passes the supplied value on unchanged. Rejection must retire
it once. Close only the executor made by the selected entry. End thread slots at
thread exit.

For retained one-shot local actions the declaration distinguishes two
contracts. Both consume an owned once-only action with no arguments
and no result, keep it and invoke it once later on this thread. Neither
uses a worker wrapper, borrows the submitting stack or supplies a reason
to give the publication call an executor. Check the actual suppliers at
the selected call, including the independent end of each environment.
Refuse an unresolved set. Never decide from the function type alone.

* With `executor: "owner"` and `accepts: "native"`, the native owner
  supplies its live executor at retirement exactly when
  `Invocation.ownerExecutor(i)` holds. The index counts written inputs,
  excluding the receiver. An ordinary action runs without that argument.
  The reservation itself is not the executor.
* With `executor: "none"` and `accepts: "no"`, the owner has no executor
  and cannot accept a failure. Refuse a supplier whose invocation or
  captured end needs an executor or can fail. The finding identifies
  the call and directs the author to an executor scope.

On every platform, distinguish executor and thread publication by these
declarations. Stop initialization before removing entries in reverse
publication order. Remove each before running its job outside the lock.
A lookup during close may fail. Continue on failure and preserve normal
cleanup precedence. Destroy the executor only after its actions. Drain
thread slots at actual thread exit. No process action is scheduled.

Supply the calling executor as a hidden argument exactly on selected
calls with `needsExecutor`. Read that Boolean on the closed external
effects, `selection.facts.needsExecutor(body)` on BodyList indices,
`selection.facts.needsExecutorValue(type)` on closed callable types for indirect
calls and forwarded values, `selection.facts.needsExecutorRequirement(id)` on
interface requirements and `selection.facts.needsExecutorRelease(type)` on
closed ends. Each query reads the same invocation graph. Seed it
from suspension, background and described caller-executor work,
even a zero-input call. Propagate over direct calls, all possible indirect
suppliers, callbacks, adapters and reached ends to a fixed point. Preserve
the same executor at callbacks and across returns. A worker starts with
its own executor. Keep this distinct from `startsTask` and thread affinity.
The driver package owns waiting, ports, timers, idle accounting, shutdown
and listeners. Its ordinary call edges select only the implementation
actually used. No hidden second event loop.

### Native callbacks that keep the calling executor

An ordinary native callback has the same declared arguments for every
supplier of its closed type. The native trait's `invoke(self, …)` takes
only the source arguments after the receiver. Its consuming `end(self)`
takes no other input. The wrapper supplies the original executor to
the selected dispatch or end only when that operation needs it. Keep
the separate contracts for Entry and Transfer.

Borrow the executor for a confined call. For an owned callback that
can outlive the call, retain the state only if its invocation or end
needs that executor. One acquisition on handoff and one release on
end suffice. Each dispatch borrows the held view. Other callbacks and
ordinary driver calls acquire no handle. A handle survives a move of
the driver and keeps its state alive, including the fact of closure.
Only the driver closes that state.

The provider withdraws registration before cleanup and admits no new
call after detach or shutdown. On the owning thread, end once after
the last active call, even on cancellation or when never invoked. Run
an end needing live resources before retiring those resources. Keep
the platform's refusal at a closed slot or reservation. A late call in
violation of the provider contract creates no new source failure effect.
Never choose a replacement executor or reopen a closed one.

Exercise a moved driver, an attempt after close, end without invocation
and one close with outstanding handles. Use shared cases for operations
expressible by a program and native runtime tests for driver internals.

### Installed driver inputs

The JavaScript, C#, Rust and Mojo wrappers each install `@tsonic/common`
as a direct dependency. It installs `@tsonic/platform-js`,
`@tsonic/platform-csharp`, `@tsonic/platform-rust` and
`@tsonic/platform-mojo`. Only the package for the selected target supplies
`platform:` in that installation. Keep the same instance through ordinary
imports and re-exports.

| Slot | Import from the wrapper | Export | Declaration and check |
| --- | --- | --- | --- |
| `launch` | `common:executor/driver` | `launch` | Two common overloads accept the synchronous and asynchronous entry respectively. |
| `worker` | `common:executor/driver` | `worker` | One ordinary synchronous function consumes a zero-argument once-only job returning void. |
| `install` | `common:tasks/install` | `install` | One common function owns the [suspension handoff](#suspension-on-the-owner). |
| `frame` | `common:tasks/frame` | `frame` | One common function admits a [pending frame](#pending-frames) on its owner. |
| `report` | `common:executor/loop` | `reportUncaught` | The common executor receives a failed background statement after cleanup. |
| `host` | `common:host-failure` | `raise` | Re-export of `platform:diagnostics` with role `failure.host`. |
| `claim` | `common:host-failure` | `claim` | Re-export of `platform:diagnostics` with role `failure.claim`. |
| `executor` | `common:executor/driver` | `Executor` | Re-export of the `platform:loop` class with a receiver callback. |

These names describe the distributed installation. A replacement can
supply other modules and export names with the same contracts. The
command resolves each wrapper import and registers its slot, instance,
module and export with `addDriver` before the first discovery round.
Two slots may use the same module. An ordinary native binding alone
cannot supply a required runtime role. Shared checks the resolved
declarations and writers consume only the selected identities.

### Suspension on the owner

The project registers the slot `install` by module identity and exported
declaration. It names one ordinary synchronous function with a body,
no receiver, no type or quoted inputs and this closed signature.

```ts
type Deliver = (error: owned<Error | null>) => void;
type Register = (resume: owned<Deliver>) => void;
type Action = () => void;
type Question = () => boolean;

export function install(
    register: owned<Register>,
    detach: owned<Action>,
    question: owned<Question | null>,
    deliver: owned<Deliver>,
): origins<Action, never>
```

Validate every supplied registration. Demand `install` at the first
selected `task.suspend` external, including a callable constant. Report a
missing binding there. Include its body, dependencies, stop closure and
ends in the same selection. Account for the native delivery callback
entering the package and the returned stop crossing back to its caller.
A normal call to the package function alone does not select the driver
slot. No package name, method search or second scheduler is involved.

Use `selection.facts.driver.install` as an instance id. Pass the caller executor
when its body requires it. Supply null for a missing question. Invoke
once and keep the returned stop action on the waiting frame. The adapter
keeps the typed result and continuation. The package owns registration,
turns, the live question and detachment. A signal can arrive during registration,
but delivery runs on a later owner turn. A throwing registration retires
even a staged signal and drops the other callbacks without invoking them.
On the first outcome detach once before delivery. A failed detach replaces
the outcome. End duplicate and late payloads. On close invalidate the
continuation before invoking stop, including after a queued signal.
During detach a reentrant close cannot detach twice or resume the
invalidated continuation. End stop without invoking it after delivery.
Each installation has its own stop right.

### Pending frames

Register `frame` like `install`. Check even an unused registration. It
must name one ordinary synchronous function with a body, no receiver,
no type or quoted inputs and this closed signature.

```ts
type PollRoot = () => boolean | null;
type Action = () => void;
type Rights = { stop: Action; wake: Action & Send };

export function frame(
    poll: owned<PollRoot>,
    end: owned<Action>,
    independent: boolean,
): origins<Rights, never>
```

Register one frame per independently driven root, once in its lifetime.
The main task, a background task and work independently awaited by an
outside caller have roots. The launch package can transfer its main
completion task through Background. Use the same root in that case. Do not allocate a frame for each child
await, item request, forwarding call or change of waiting point. For
example, a main loop awaiting mid which awaits a timer has one frame
for the whole loop. Each new timer still owns its own subscription.

A started task retained beyond the expression that starts it, without
an immediate await, needs its own root at its first pending wait. For
example, after `const a = signalAfterTimer(event)`, `await waitFor(event)`
must progress before `await move(a)`. Register once with no independent
liveness claim. Keep its value or failure for the owner after registration
ends. A later await transfers the pending work to the waiting chain, or
takes the stored outcome. Retire the old wake before transfer or close.
Never poll from an installer or run two drivers for the same task.

Use the selected call’s task retention answer
with an owned task result. Register after success only if the result is
pending and has no root. A local binding, a stored field or passing the
task on as data can keep it. Temporary moves into an immediate await,
a background transfer or a direct forwarding return require no extra
root. A proved synchronous completion also needs none. The same checked
sites select the frame and require the caller's executor.

Select the instance for such a retained task, a reached Background, an asynchronous main
with its launch, or a task or asynchronous sequence passed out to an
independent caller. Follow the directions of the checked boundary,
including results inside records. An ordinary call to the function or
an immediate Await or Advance inside another task does not by itself select the slot.
Report a missing entry when needed. Close its body, dependencies
and both result ends in the same selection. Poll
and end cross into the package. The two rights cross back. Reject an
executor requirement on invoking or ending the wake right. Use the
checked result fields. There is no writer lookup of package names.

The writer supplies two callable values to the selected frame. Include
their invocation in the shared executor graph. A retained task or a
background transfer requires the owner for both poll and end. For
selected asynchronous bodies include the executor demands of running
and closing them, including the release of an unread result. Propagate
these demands through the checked input types and their ordinary
callers. Read `needsExecutorValue` for each callback. Pass the owner at
invocation without keeping a loan from admission. This adds no demand
to the Send wake or to the release of the callbacks themselves.

Read an already ready await or advance inline. For a pending operation
publish the waiting state before enabling notification. Pass the caller
executor to the selected body when it requires one. Poll and end run
only on that owner, never during admission. The package schedules an
initial poll and later polls on notification. Recheck readiness on
each poll. Report the current state on every return.

| Poll result | Meaning | Owner action |
| --- | --- | --- |
| `true` | Complete | Retire and end. |
| `false` | Pending on the owner | Keep the root until wake or close. |
| `null` | Pending with a foreign producer | Account for the producer until wake or close. |

Coalesce wakes without losing one that races a poll. A root can change
between local and foreign waits. Never infer a permanent producer from
a previous poll. Do not recursively resume a chain of pending parents.

Use independent for an independent liveness claim. Launch already holds
the main claim. Background transfers the prepared task without such a
claim. A producer alone cannot keep a background task alive.
The checked `task.background` declaration takes one retained,
owned `Task<void>` on the caller executor, on the program thread. It
can fail on admission and cannot reenter. It returns exactly the frame's
ordinary `() => void` stop right. Select the frame for any reached use,
including a function value. Keep one handoff for both forms. A statement
leaves the stop right unused. Passing the fresh task straight to this
operation needs no retained child root. When a task already has one,
retire its wake before the handoff. Discarding the right does not stop
the work. A call to it cancels at most once. Route unobserved failure
through the same frame even if the task completed on entry.

All four writers may use native child storage, polling, continuation
chaining and synchronous delivery of already ready results. For example,
a Rust future can poll its child and a C# awaiter can retain a managed
continuation. These choices preserve the checked ownership, order,
owner affinity, bounded stack, close paths and single result transfer.
Keep root admission, wake, liveness and retirement with the package.
Each pending leaf retains its own invalidation state and signals the
root. Discard stale outcomes at the leaf before they can touch a later
waiting point. Keep typed results, loans and continuations on the owner. Publish a foreign result before invoking wake. Only that
Send right goes to the notifying thread. It contains no frame, result
or executor loan. Submission of a job still uses the ordinary selected
call and its plain or fresh job choice.

On completion or stop, retire the registration before end. A stop during
poll takes effect on return. Call end once to close a pending frame or
release an unread outcome owned by that registration. The common frame catches an unobserved
failure from poll or end on the owner and offers the original error
through the common executor. A throwing poll completes the root.
Retire it and still call end once. An observed child failure remains a
result for its parent. A writer must neither consume a root failure
inside the callback nor install a second reporting path.
An abandoned stop right does not cancel background work. A late wake
cannot reach a retired or later frame. Reject admission without leaving
a live registration. After cleanup, store an admission failure as the
retained task's failed outcome, report it through the common unhandled
task failure path for a background statement, or propagate it to the
caller of `task.background`.

Register `report` as a private synchronous function with a body, no
receiver, no type or quoted inputs and the signature
`(error: owned<Error>, task: boolean) => void`. Check the registration
even when unused. Only a reached core `Background` requests
`selection.facts.driver.report`. A missing binding fails selection at that
statement. A retained call, an explicit `task.background` or an
ordinary call to the same package function alone leaves the slot empty.
On failed admission, finish cleanup and pass the final error, including
any replacement from a failing release, and `true` to the selected
body once. Follow its ordinary executor requirement. After successful
admission the frame alone reports poll and end failures.

Test immediate and delayed completion, a wake during
poll, repeated wake, stop during poll, stale wake after close, an
unreferenced background task and foreign publication during shutdown.

## Representation obligations

| Writer | Implementation and refusal |
| --- | --- |
| JavaScript | Use cells or typed buffers, explicit occupied state where holes are observable and actual owner references for loans. Release and weak expiry are deterministic. A single-thread proof permits local atomics. Otherwise require a supported shared typed array and Atomics. Reject unsupported addresses and cross-agent payloads. A declaration file contributes no executable provider. |
| C# | Keep managed references rooted, including owners of projected refs across frames. Clear vacated references. Use width-correct Interlocked or synchronized storage with ordering at least as strong. No byref escapes a native lifetime. |
| Rust | Use typed aligned allocation and MaybeUninit where initialization is partial. Move out without implicit Drop on the emptied slot. Use UnsafeCell for interior state and the appropriate atomic width and order. Explicit ends run on the checked routes, including failures. |
| Mojo | Use native typed storage and moves with explicit initialization state. Suppress automatic ends of moved slots. Use target-width atomic operations or equivalent synchronized storage. Reject unsupported address, alignment or domain before emission. |

For every writer, keep observable release order and exact width, including
subword updates, pointer provenance and integer wrapping. If an instruction
returns the new integer, derive the old one modulo the same width without
a second read. No fallback may mix atomic and plain access. Keep live
interior and projected references stable or reconstruct only from retained
backing and already evaluated coordinates. Never re-run a projection.

## Output files and names

Shared supplies the logical package and source path without the final TypeScript extension. The package component uses the declared name without installation paths or version details. Number copies of a package only when distinct instances occur together and reserve the original names first. A target adds its project root, required escaping and file extension. Each emitted source module keeps its own file. Place authored types and their closed applications at the declaration, including when another module exports them. A shape without a declaring module can use native support storage.

Keep the words of authored names. Shared splits and formats those words once for each name in the target's name plan. Keep leading underscores, split on ASCII punctuation and spaces, and keep digits with the preceding word. Split at a capital after a lowercase letter or digit and before the last capital in a run followed by lowercase letters. In snake case keep a single initial capital together with the following word. Thus `HTTPServer`, `userID`, `utf8Text` and `BTreeMap` become `HttpServer`, `UserId`, `Utf8Text` and `BTreeMap` in Pascal case and `http_server`, `user_id`, `utf8_text` and `btree_map` in snake case. Use ASCII case rules on every platform. Preserve other scalars without normalization.

Each writer chooses the style for each role, including a local import alias. Style is on by default. The target setting can keep authored spelling instead. Both modes must ensure legal names and resolve collisions. Never restyle an external binding, a serialized key or other data.

Apply [output rule 25](output.md) to references to closed nominal applications. Count distinct alias declarations, including private ones, once each across re-exports. For other closed class types and anonymous shapes prefer a selected public alias, then a local alias with no type parameters. Within either group choose the earliest logical package, module and declaration offset. Keep the alias in its defining module. Never append the arguments to a closed alias. Without an alias use the class name or the record fields. An alias changes no type identity, native binding, constructor or reachability. Only applications that meet in one native scope need their closed arguments to distinguish them. For a saved call result try its authored destination (local, field or parameter), a noun from the operation, the result type, then the operation followed by the word result. An element can take the singular of its collection. Shared supplies the ordered choices. Keep an authored name as one choice. Join generated words in the native style of the target. An added input starts with its role, for example `executor`. A spelling never justifies an extra copy or alters when an expression runs.

Use the name given at a named import in its own file. The binder resolves the declaration through any re-exports. Shared publishes the spelling for the importing module and that declaration, including each overload and closed application. For several imports prefer an explicit rename, then the first in source order. A named import of a closed alias supplies that type's local spelling. A namespace import gives no individual member a local name. The spelling never selects a declaration or changes exports, access, reachability or runtime identity.

A retained external adapter uses the written parameter names of its selected overload. Read `External.parameterName` in signature input order. A receiver or an input without a single identifier has no parameter spelling. Choose its native name by role. An internal alias for an omitted input in a described module has no name in the module and cannot supply a type spelling. Identify it from the declaration, never from a prefix.

Follow the [generated code rules](output.md#names-and-files). A writer knows which names meet after native spelling. Reserve authored names already in native form first. For generated names try each distinguishing word before adding a number. A lone name stays plain. Two generated counters become `counter_1` and `counter_2`. Beside an authored `count` the next is `count_2`. Skip reserved and occupied spellings, using declaration and closed argument order within that scope. Neither physical paths nor traversal order contribute to names.

## Loop labels

Keep the author's label on its loop through syntax, typing, lowering and
publication. Both an ordinary loop and a traversal carry the name or null.
A generated loop has no authored label. The parser resolves each break and
continue once. Writers use the selected destination to identify the loop
and use its label only for spelling. Reserve the authored spelling before
choosing generated labels in the same native scope. Preserve an unused
label where the target accepts it without a warning. A label never adds
a branch, a scope to the checked body or a cleanup path.

## Counted loops

Selection may mark an ascending half-open integer loop on Statement.counted.
The binding is private to the loop. Evaluate the initial value and the
unchanged bound once in that order. Advance by one after each iteration
and on continue. The strict test guarantees that even the last increment
fits. A writer can spell this as a native range when that range has the
same semantics. Otherwise preserve the original test, step and edges.
