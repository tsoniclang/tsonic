# Part 24: what a native target gets

Every writer reads one checked Program. [Part 0](program/checked-program.md#the-checked-program) defines its meaning. Selection gives what the output needs. State identifies the occupied storage and its permitted uses. Structure follows the parts of a closed type. Control gives the next work and destination. The writer chooses syntax, layout, ABI and platform support.

Apply [part 0](program/checked-program.md#6-verified-bodies) throughout. Exact refers to published rows, may includes every possibility, must grants permission only with a proof. Analyses run on demand after verification. They cannot reject the language. A missing required fact, foreign id or inconsistent witness stops publication. Empty means none, Impossible requires a proof, an unavailable optimization requires the general representation. An unsupported platform operation has a Refusal.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| program/reads/construction | Prove complete first stores in block order | Grouping native arguments |
| program/reads/chain | Prove a common observation and distinct alternatives of consecutive choices | Native case labels or jumps |
| program/reads/text-walks | Prove the stable text of a connected set of local position holders | Native offset representation and access to another text |
| program/reads/presence | Prove that a search result is observed only by one presence test | Choosing a native search |
| program/reads/guard | Identify a checked loop guard at its original phase | Choosing native loop syntax |
| program/reads/pattern | Give the symbolic intervals and destinations of an UnpackList | Choosing the storage of a gap |
| program/targets/selection/selection | Resolve entry requests and construct one selection | Choosing the public platform facade |
| program/targets/selection/storage | Group whole list positions and propagate their storage needs | Choosing a native representation |
| program/targets/selection/demand | Close selected uses and keep their reasons, homes and first sites | Loading native providers |
| program/targets/selection/providers | Resolve requested support against closed contracts of this program | Inferring effects from target code |
| program/targets/selection/failure | Resolve the selected factory and its checked kind order once | Choosing a runtime installation or reaching a call |
| program/targets/selection/wait | Check the broker signatures and endpoint and wake identities in the selected installation | Performing the wait |
| program/targets/selection/executor | Check the loop entries, port and callback types for the generated driver | Running the loop or generating adapter bodies |
| program/targets/selection/cycles | Follow runtime requests through ordinary demand and return the first cycle | Forbidding ordinary recursion |
| program/rows/demand | Represent demand and index membership by checked identity | Deciding reachability |
| program/targets/selection/dispatch | Index the selected suppliers of function values and interface requirements for all caller queries | Classifying failures or task starts |
| program/targets/selection/ends | Prove environment-free function types and settle their effect on release work in the selected output | Erasing explicit native storage or changing the verified program |
| program/targets/selection/failures | Settle entry failure for one selection from the checked dependencies and deliveries | Checking source or planning cleanup |
| program/targets/callers | Propagate task starts and marked uses to callers of selected code, calls through values and ends | Selecting entries |
| program/types/outside | Propagate the directions in which callable values cross external and entry boundaries | Native calls |
| program/types/public-names | Stable names of selected public types and aliases | Native spelling |
| program/targets/supply | Match external demands with available links | Loading a package |
| program/targets/refusal | Attribute a refusal to the selected source site | Language checking |
| program/targets/releasing | Combine end facts with the storage work of a writer | Choosing the checked end |
| program/targets/shared-owners | Derive exposure and possible thread crossings for selected payloads | Choosing physical counts |
| program/targets/control/releases | Project the verified starts and their actions for a writer | Deciding control |
| program/targets/control/exits | Mark retained actions and outgoing work for each projection | Inventing additional transfers |
| program/targets/control/flags | Retain observed flags and their changes | Deciding occupancy |
| program/targets/control/regions | Group starts by the checked destinations they share | Inferring destinations from cleanups |
| program/targets/control/cases | Classify retained answers for a region | Changing the selected answer |
| program/targets/control/storage | Prove whole backing, stable union arms and joint activation at one call from checked operations | Moving a grant or promising a native address |
| program/targets/control/stays | Prove when a value stays within an activation | Selecting a native allocation |
| program/targets/control/frames | Prove when a producer frame can use local storage | Determining producer progress |
| program/targets/control/ready | Prove immediate consumption and completion of a task | Choosing the platform resumption order |

These are internal interfaces between shared and the writers. They are not a public package API. A writer receives an immutable Program and requests a selection for its chosen entries. Builders and checker state stay private. The following list is closed for reading program meaning. Private helper and platform code in a target still belongs to that target.

| Import owner | Admitted names and operations |
| --- | --- |
| `base` and `platform` | Numeric domains, text, identity, immutable runs, containers, diagnostics and the platform operations needed to write source. No route from a container to a program builder. |
| `types` and `core` | Only the identifiers, enums, operation, operand, signature, checked body, result and storage row types of part 0, the closed type forms of part 1, the tests on those forms and the operation constants of part 0. `Types.open` excludes open forms before layout and `Types.applied` guards the argument queries. `types/domains/integers.whole` spells checked integer bits in their given domain. Use `externalOfTarget` to read a known external operation. Read a row only through its body or Program. No construction of a verified row. |
| `program/rows` | Program and the return types of the queries of part 0 sections 6 and 7. A read-only projection of those fields. No mutation of the source tables. |
| `program/reads` | Operation order, block and slot enumeration, source origins, Fillers, Outline, SlotAccess, the [placement view](program/construction-and-queries.md#placement-at-one-use) and the loop guard and ordered choices of section 5. Read ordered operation and action uses. They cannot grant a loan or add a destination. |
| `program/targets/releasing`, `program/targets/shared-owners` | Construct `Releasing(program, selected, own)` and `SharedOwners(program, selected)` for the same selection. Read has, throws, hookThrows, group and reached, cross respectively. |
| `program/targets` | The read-only kernel plan of part 25 for selected launches and the selection and facts below and their projections. Only a selected program supplies checked results. The writer supplies entries, marked external uses, storage needs and its available links. |
| Shared queries for loans, names and target access | LoanFlow, LoanSources, the projection and crossing queries of part 0, selected public names, checked attributes and the operations allowed by parts 27 to 30. No target invokes verification, typing, lowering, instance creation or the evaluator to replace an answer. |
| Writing source text | Shared output buffers, escaping, Unicode data, pattern reader, manifest and source location utilities. They consume text or the rows above. They cannot inspect bodies by another route. |

The list of semantic exports consists only of the types, constants and queries named here, in the remaining sections of this chapter and in part 0, plus their read-only field types. A class name does not export a constructor. Use readers supplied by the selection. A query that takes target inputs may build its own local index. Maintain the symbol list at the shared interface. Check imports after resolving aliases, relative paths, type-only imports, re-exports, generated code and transitive project dependencies. Check member access and construction against the same list. Fail the architecture test on an unlisted name, a write to a checked row, a raw table behind a query, a second route selector or a target constructing a proof. Compile one allowed reader per group. Reject fixtures that import the checker through a re-export, call a private constructor, select a handler from matching release lists or replace a missing required answer with false. For semantic duplication also run the same selected examples through the evaluator and all writers, including `if (c) break; else continue;` with empty work. A module check alone cannot prove program behavior.

For a static relative import or re-export of a `.cs`, `.rs` or `.mojo` file, check the actual regular file under the writer root when TypeScript cannot resolve it. Its symbols belong to the reader of part 14. Keep checking resolved source dependencies, including aliases and re-exports. Refuse missing files and unresolved relative Tsonic imports.

Use immutable records and runs. No public constructors for program facts. The signatures specify readable fields or projections. A writer may index them for output. Follow `nextReached` for execution dependencies and `reached` in written order. Use `allOperations` only for structural questions such as aliasing and representation. Entry and completion differ.

## 2. Selection

**Selection for one output**

    select(program: Program, choices: List<ById(entry) | ByName(root, name)>)
      → Selection | SelectionIssue(position: uint32?, reason)
    Selection { entries: List<Entry>, demand: List<Demand>, index: DemandIndex, contents: TypeContents,
                bodies: BodyList, outside: Outside, loans: LoanFlow, names: TypeNames, kernels: part 25 plan,
                attributes: List<uint32> }
    Selection.hasDuty(type: TypeId) → boolean
    Selection.environmentFree(type: TypeId) → boolean
    Selection.indirectCaller(body: uint32) → boolean
    Selection.endWork(type: TypeId) → boolean
    Demand { subject: checked id, reason: role, origin: Origin, home: ModuleId,
             source: subject origin and position?, body: uint32?, operation: OperationId? }

Use this library throughout the four questions. Select run alone. Assume the old task may fail when ended.

    function observe(t: Task<int32>): void {}
    export function run(x: mut<Task<int32>>, y: owned<Task<int32>>): void {
        try { x = move(y); } catch (err) { observe(x); }
    }

The selected entry identifies run at its exporting root. Its signature demands the task type. The write demands End for the previous task. Its possible failure reaches observe even if no written call in the protected body can fail. Neither the type alone nor the unused result of observe selects anything else.

Read the exact entries and the may closure of their uses. Each subject keeps one row per reason with its first origin. Keep the exporting home in the key for links across modules. Include source identity where spellings, declarations or attributes matter. Body and operation name the first site if there is one. Null source denotes a synthetic use. Order by first discovery, entries in request order, direct dependencies in part 0 order, then a queue in insertion order. Revisit on additional facts, preserving the first site. Consume all uses even when they share a key.

`select(program, choices)` resolves all requests before creating the immutable selection. For an application require empty choices, otherwise ApplicationChoices. Return one entry for main with its checked module, name, instance and instance origin. For a library preserve `Entry.origin` from the exporting root. Report a refusal of that export at this origin, even when the instance is declared elsewhere. For a library require at least one choice, otherwise NoLibraryEntry. ById names an entry by its position in this program, like every other id. A position outside the entries gives InvalidId. An id carries no reference to its program, and a caller uses it only with the program that gave it. ByName requires a root of this library (InvalidRoot otherwise). Match the exported spelling there. No matching instance gives Missing and several distinct concrete instances give Ambiguous. Check duplicates by resolved root and exported spelling across both choice forms. A second request gives Repeated. Return the first issue in request order with its zero-based position, null for a whole-request issue. On success give entries in request order. In `export { f as g }` select g at its exporting root.

**Type and end.** Select types in boundary signatures, bodies, places, arguments, frames, yields, reachable constants, device calls and releases. Follow required components to closure. Separately mark End on each possible end, including an owned outward result, captures, implementations, abandoned deliveries, close and implicit element disposal. Follow remaining owned parts transitively, excluding an arm only with proof at every contributing end. Add all necessary hooks to execution demand. Missing hooks are an error. Borrowing Box for `inspect(b: Box)` alone needs layout. Returning an owned Box also needs its end. An unrelated export alone demands neither.

**Function environments.** Answer `environmentFree` only for a closed function type with at least one selected supplier. Require every supplier to be a declared program function or an arrow with no captures. Use the same deliveries as the selected call graph. Any capture, even a read or an implicit copy, excludes this proof. So do an unknown supplier, a native adapter or a value that can arrive from outside, including an executor callback. A function going out by itself introduces no incoming supplier. Combine all entries in this selection. This is independent of the call's ability to fail and of duties of values returned by the call.

**Calls through values.** `indirectCaller` uses a BodyList index. It is
true for a selected named function used as a value, the body of a
selected closure build or an implementation supplied to an interface
requirement by a selected delivery. These bodies can have callers that a
walk of direct calls misses. A direct call alone does not mark the body.
Check outside callers and public entries separately. The selection's
dispatch index owns this answer.

**Visible release.** `endWork` reports whether ending the closed type
can run source-visible work after restricting function environments to
the selection. Use the selected release calculation, including owned
parts. Do not count storage reclamation introduced by a writer. This
answer alone cannot discharge a Finish obligation. Two selections of
the same Program can have different answers to both queries.

**Duty outside.** `Selection.hasDuty(type)` says whether a value of this closed type that the selected build can deliver may own a visible end or require Finish. Start from the direct duties of the type and follow owned contents, including fields, alternatives, elements and task results. For callables follow only owned captures of selected closures of this type. For interfaces follow only selected owned implementations. Count a callable or interface of unknown outside origin as having a duty. Use the least fixed point, with one answer per type across all selected entries. Two results of the same callable type share the answer when only one closes over an owner. A plain closure alone has no such duty. End demand still includes both owned results.

**Delivery.** A reached InterfaceBuild marks the delivery id for construction and, when owned, ownership. Keep first use for each reason. In `const x:Named=new Person()` the owning use remains even if a later use lends it.

**Code.** Include called and value bodies, constants and external applications. Mark cross-module uses for linking. Discover each arrow in body order at its defining home. In `export function make(n:int32):()=>int32 { return ()=>n; }` the arrow stays with make.

**Device.** Keep host and device demand distinct. The part 25 plan covers only selected launches, including all possible guarded variants and closed device instances. Mark device placement before a kernel argument at the same call. Mark a capability separately from execution. In `if (enabled) runKernel(k)` use the first reached site. Visit host providers first, then selected launches and device calls in order. For each launch use its [checked instances and calls](25-kernels.md#published-tables), in instance order and then written operation order. The same device can contribute different calls to different launches. Keep one device identity in the selection, and include the calls of every selected launch. Give Supply one position per closed external application in first provider-use order. Device has and fail require checked descriptors only. An independent host use can still need a link. A device method with a selected [ordinary body](25-kernels.md#device-method-bodies) demands that body and any requested place. Only its native leaves require executable links on the device. Other device operations require their declared providers in an emitted domain. Apply the platform rule of part 25 before enumerating Supply. Keep checked uses in each domain, including descriptions and first sites. Restrict executable link demand, duplicate and missing checks, helper code and dependencies to emitted domains. When JS omits device code a device-only use needs no JS provider. An independent selected host use of the same application still requires the host link at its first host site. A writer cannot omit a required domain at will.

**Names and attributes.** Preserve each selected alias with root, spelling and origin in declaration order. For `export type Other=Pair` keep both selected names. Follow the actual source identities of selected exports, signatures, members, parameters, layouts, calls and external declarations before erasure. `Selection.attributes` gives the positions of their requests in [Program.attributes](target-access/27-attributes.md#publication), each once in source order. Equal types do not select an unused annotated alias. Check malformed directives everywhere, unsupported markers only on selected subjects.

For example, let `Old` and `New` both name `{ total: int32 }` and mark only `Old` and its field. Selecting `run(x: New)` alone selects neither request. Selecting `run(x: Old)` or `run(x: New, y: Old, z: Old)` selects both once. The layout is shared. A marker placed on the single native type applies to all its users. A writer must [refuse an unrepresentable distinction](target-access/27-attributes.md#publication).

**Call dependencies.** Index demand backwards from task starts or marked constants and external uses. Include all possible uses, even when the first has already been recorded. An empty mark set seeds no uses. Read body by BodyList number, release and callable value by type, requirement by declared id at a checked position. Use matching homes and origins from demand. `DemandIndex` indexes membership in the selection. `Callers` and `Outside` use that index. `Reached` answers the requested dependency question.

`body` says whether running the body can come to the thing, directly or through what it calls and releases. `release` says the same for the release of a value of the type.

An outside caller can release an owned result. Selection includes the hooks of that result and its parts from each selected export module, including a module that re-exports the function. Several exports can use one definition. This is a link dependency. The returning body transfers the result without adding a release or a failure edge.

For selection, `Callers` and the checked control view, `releasedElement` in `program/types/type-contents` answers which type a built-in call can release. Use `effect.elements.releases` and the position of the element given by `insideAt`. Clearing a collection, shrinking a list and setting a map entry can release old values. Returning an old value transfers it to the caller. Its later release belongs to the caller.

**Why.** On a native platform the loop of the thread and the constants that are made once are an object. If it is an input, only the functions that need it should have it. The one who calls and the one who is called have to agree, so the answer is given for the whole program.

| Edge, from what is reached to who reaches it | |
| --- | --- |
| a call of a known function | the function → the body with the call |
| a release in a list of the body that is not plain | the release of the type → the body |
| in a body that waits: a result that nobody received, an item that nobody took | the release of its type → the body |
| an operation of a list or a map that releases elements | the release of the element type or mapped value type → the body |
| a call of an external function | the function → the body |
| an external function that takes an owned input | the release of the type of the input → the function |
| an arrow, and a declared function that becomes a value | its body → the value of its type |
| a call of a function value | the value of its type → the body with the call |
| a class that is seen through an interface | each of its functions → the requirement at the same position |
| a call through an interface | the requirement → the body with the call |
| the release of a function value, of an interface value | the releases of what the arrows of this type own, of the classes that are seen through it → its release |
| a built-in operation that calls a function (`effect.calls`) | the value of the type of the function → the body |
| the hook of a type, and each of its parts | the hook, the release of the part → the release of the type |

**Code that is not known counts as reaching everything.** This is

- a call and the release of a value of a function type or of an interface, if a library or an outside caller can give one to the program (below),
- the release of a `Task`, a `Sequence`, an `AsyncSequence` or an opaque library value without a checked native identity, and `await`, `for…of` and `for await` of one, because they run a body, except for the proven native traversal below,
- a call of an external function with an input that contains a function or an interface value, except for the two checked deliveries below. The library can call it, now or later, with what it got from this call.

**Native release.** A native destructor cannot name a program body directly. It can call or release program code handed to the platform. For `startsTask`, connect the release of every checked native class to one common set of possible callbacks and retained releases. Keep its ordinary hook and field dependencies. For `uses` a native destructor can itself depend on native objects. Keep that dependency conservative. Do not infer a thread capability from either answer. See [thread checks](09-concurrency.md#6-threads).

**Synchronous thread factory.** Apply the same call and release rule
to [thread storage](16-our-libraries.md#thread-storage). A synchronous
factory does not by itself require an executor. A task started by the
factory, by its supplier or by releasing its captures still counts.

**Synchronous process factory.** The checked [process slot](16-our-libraries.md#process-storage) calls its factory synchronously or discards it. Connect the external to both the ordinary function-value call and the release of that owned input. Follow the selected suppliers and the cleanup of their captures. No independent unknown call follows from the presence of that input. An incoming factory of unknown origin still has unknown call and release. An actual task start in either path still counts.

**Single foreign transfer.** For an owned input whose type is itself callable and whose [foreign call](14-descriptions.md#foreign-calls) was admitted for a single transfer, connect the external to the function-value call and release of that input. Follow the selected suppliers, including captured values on release. An unknown supplier or an actual start on either path still counts for `startsTask`. Keep the conservative rule for any other callable or interface input. A task in the result counts independently.

**Synchronous native traversal.** Apply the native release rule to both the step and the end of a directly produced native sequence with the single [traversal grant](#6-tasks-and-sequences). Use the ordinary round, independent of a running consumer. For example, reading a directory through a synchronous native iterator needs no task loop by itself. A retained program callback may still require one.

Use the same unique maker and complete set of local holders as the grant. Connect the reached request and every nonplain whole-slot end of those holders to the common native dependencies. Preserve the maker call, item releases, all failure paths and the order of cleanup. Keep the general release question for the type conservative. A different sequence of that type, a projection, an unknown or competing maker, a second traversal or a round requiring suspension gets no such proof. No target or reader annotation changes this decision.

Use the same directed edges as `Outside`. Mark the inputs a selected external operation may keep, the results handed out through entries and callbacks, and values that can flow back out through received values, including shared mutable storage. A callback borrowed just for a call can still hand over its result. Include release of retained types, calls of retained function types and every declared slot of retained interfaces. Follow the existing type-wide sets of possible implementations, including unknowns and captured owners. Without a path back, releasing a native error alone cannot start a task. A callback that starts a task and can be retained makes that release count even if the error came from another module.

The program is closed, and a function type never becomes another one, so all function values of a type and all classes behind an interface are known. The one who calls a value does not know which of them it is. So the answer that both sides use is that of the type: `value` for all functions of this type, and `requirement` for all functions at this position. A function whose own answer is no gets a small function of the backend in front where the answer of the type is yes.

**What comes from outside** (`program/types/outside`). A library gets the types of the inputs of its functions, and an outside caller the results of the entries. The program gets the results of the first and the inputs of the second. From there it goes on: what is inside of a type goes the same way. The inputs of a function value go the other way and its result the same way as a call would take them, and so do those of an interface. For an interface given to outside code, follow every declared slot. For an interface received from outside, follow a slot when the program reaches a call to it. In both cases use the closed requirement signature, skipping the receiver. A slot needs no local implementation to carry a value. What both sides can change goes both ways: behind a loan for change, in a `Mutex` and in an object of a `@reference` class. A function type or an interface that reaches the program on such a way can stand for code that nobody knows.

The received and supplied sets of `Outside` also answer whether a function type crosses in either direction. [The loans of a program](program/construction-and-queries.md) use both sets for this question. A call that can reach an unknown body still depends only on what the program can receive.

| Question | Begins at |
| --- | --- |
| `startsTask` | each body with the form of an async function or of an async generator, each reached `Background` operation and each call of an external function whose result contains a `Task` or an `AsyncSequence` |
| `uses(constants, externals)` | each operation that reads a marked constant, or a constant or a constant of a module that contains one, and each call of a marked external function. The backend marks the constants that its platform makes at run time, and the functions whose link asks for the object. |

For `Releasing(program, selected, own)`, give one native storage bit per type. For `has(type)` start with that storage and the same direct visible ends as TypeContents. For `throws(type)` start with the direct failure causes. Remove the environment seed of each proved environment-free function. Spread each property through owned parts to their containers, excluding edges into those absent environments. Explicit storage of the function value still propagates out to its owners. Keep hooks, other fields, tasks and other independent causes. The presence of a cleanup plan alone does not require native work. Keep `hookThrows(type)`, `group(type)` and the original TypeContents unchanged. Use the action’s failure answer for a particular end. Two suppliers of the same task type can differ on close.

`SharedOwners(program, selected)` follows the exposure edges from selected external applications and library entries. `reached(type)` tests exposure. `cross(payload)` tests whether a Shared or Weak of the payload is exposed. Neither query grants a transfer.

Something is reached by one of two questions exactly if one of the answers says so, so a backend that has one object for both asks both.

**Example.**

    function name(p: Person): string { return p.name; }                          // no
    async function load(p: Person): Task<string> { return await fetch(name(p)); } // yes
    function each(list: Person[], f: (p: Person) => void): void { … f(p); … }     // yes, if one function of this type in the program does
    class Job { readonly task: Task<void>; … }                                    // its release: yes

Use one node for each body, each external function, each constant and each requirement, two for each type (its release and a call of a value) and one for native release dependencies. One pass answers each question.

Answer Outside.gives by receipt and crosses by either direction. Compute `Selection.outside` once for the selection. Loans, delivered duties, Callers and targets read that same answer. Targets cannot construct Outside. Use the part 0 loan graph directly for accesses, crossings, supports and last uses. A stopped edge limits storage propagation only. The earlier `const n=list.count` cannot be delayed across `change(list)` when `use(n)` follows. Always keep the original temporary if the part 0 nesting proof fails.

### Failure of selected calls

`Selection.failures` supplies the shared entry contract. Query `body(number)` with a BodyList number, `value(type)` for a function table, `requirement(id)` for one interface slot and `operation(program, number, id)` for the invocation at a checked operation. Use these answers consistently for emitted calls, tables, ordinary bodies and selected entry descriptions. Keep the verified body contract for delayed execution and closing. A known direct call keeps its exact target. Keep every independently possible release or failure route, including a failed action at that operation.

Index the same deliveries as Callers. Include reached arrows, selected callable constants (including external functions) and the matching slot of each selected interface delivery. An empty set, an open or unaccounted target, or a type that crosses the outside boundary in either direction keeps the conservative answer. A known external contributes its declared entry effect. An internal ordinary callee contributes its selected body effect. Starting a task or producer is separate from executing it.

**Task start.** Use the selected call graph answer `Callers.startsTask()` for a possible startup, including when adapting a function value or an interface requirement. It includes starts through other calls and conservative external cases. Keep a physical failure channel for starting a task on a target whose registration can fail, even with an infallible task body. This leaves the verified failure and cleanup edges of the language unchanged.

Take the least fixed point of [part 8's dependencies](08-failure.md#failure-in-a-closed-selection) and these deliveries. Seed the body entry, all independent causes and all unknown suppliers. A failed call needs a reachable source and a fallible entry. A failed end needs its source and a possible failing release from part 8. Use the selected end of each such type. A proved empty function environment can remove the last potential failure of a release without removing the invocation or an independent error. For `apply(f: owned<() => int32>) { return f() }`, a single private, infallible named supplier leaves neither failure. An incoming function from outside keeps both possibilities. A matched resume needs both endpoints. An alternative needs any one witness. Propagate each newly true fact once, including through recursion. Missing evidence must never exclude failure. Do not infer failure from a target's calling convention or from a scan of the calls in a body.

Test separate and combined roots, known functions, arrows, external boundaries, interface slots, recursion, caught failures, handlers and finalizers with different arrivals, and independent cleanup. Compare the same checked program under different selections. Check that the original proof and outside signatures stay intact.

### Runtime providers

Select one provision for each reached runtime operation at its closed arguments and delivery mode. Use checked identities. A provision is a direct native operation, a verified Tsonic instance or a mechanical adapter with typed dependencies. These are alternatives, never a retry after failure. Check signatures, modes, loan and effect contracts. External leaves use section 12. See [common source](16-our-libraries.md#5-common-source).

During construction resolve private declarations with other imports. Reserve needed specializations through the existing application demand before publication. Check their bodies and ends under the ordinary limits. When a choice depends on the output, reserve the finite candidates and select only the needed one here. No new public entry, replacement main or amendment of a published program.

For a private group of closed source functions the command supplies its installed module with [`addProvider`](11-interface.md#3-input). Follow imports, compare forms, check bodies and reserve closed exports as for a library root, in module order. Keep them apart from public entries and exported types. Open helpers within a provision specialize on ordinary checked calls. Choose the export by the resolved package instance, module, name and checked signature. Never scan unrelated declarations for a spelling. Aliases of one instance have one implementation.

For registration before selection a writer may construct the read-only index `new BodyList(program)`. Use its combined instance and closure numbering and its `code` query for candidate operation identities. It neither creates program facts nor determines reachability. Only selection activates a request. Inspect delayed failure and close effects only for a result with the relevant delayed work. No adapter request follows solely from the careful value of an inapplicable effect.

Use `selectWithProviders(program, choices, providers)` for generated requests. Use the same entry rules and ordinary demand as `select`. Register the reserved source `InstanceId` directly at `operation(body, operation, source)` for a generated operation or `adapter(external, source)` for a generated bridge. The external identifies the requesting bridge only. Direct native calls use section 12. A new kind of request requires an actual caller.

Each registration returns its request number. At a reached site require membership in the private list and an ordinary host body. Its own checked signature and effects govern the call. Use the shared check of the required role, including total construction of a failure report, before delivery. Use the checked result layout throughout the output. A writer reads the immutable `Selection.providers` by request number. A selected use gives the source, site and requesting operation or bridge. Absence grants no use. Reject a missing or incompatible source on demand. Return `ProviderIssue` with the reason and ordered uses, including the closing request for a cycle. Report this under section 13.

For the [selected installation](21-command.md#6-collecting) resolve exactly one private export identity. `failurePlan(program, instance, module, exported)` returns null if it cannot supply the contract. Require a non-device ordinary total function of three read inputs, two strings and the optional detail, returning the owned [report](16-our-libraries.md#5-common-source). Check the field order, mutability, visibility and exact closed types of the report and detail. Neither carries a reference representation, outside layout or cleanup. Every kind is a distinct empty program value type with an unambiguous name. The code alternatives are exactly int32, string and null.

`FailurePlan.factory` is the checked instance id to use at registration. The closed optional input and owned result have ids `detail` and `report`. Read `count()`, `kind(i)` for the nominal type id, and `name(i)` for the corresponding class name, starting at zero. The order is that of the checked kind union reached through the third input. Preserve it for the whole build. Writers and library generators consume this single answer. They must not infer ordinals from a source list or reconstruct the factory by spelling.

For every instantiated [failure detail read](14-descriptions.md#reading-failure-detail), require the exact result type `FailurePlan.detail` of this factory. Refuse a different nominal type even with identical fields. Lower the checked `failure.detail` role as a read of that field. No platform lookup by source or export spelling.

**Failure dispatch.** For a requested [event provider](21-command.md#6-collecting), `offerPlan(program, instance, module, owner, offer)` resolves two distinct checked free ordinary host functions from that installation. The zero-input registry accessor returns a closed nominal owner by value. The dispatcher has signature `offer(error: owned<Error>, task: boolean): void`. Reject a receiver, open function, device-only body, wrong arity, access or result. Publish `plan.events` with the two instance ids `eventOwner` and `offer` or report FILE05. A target with its own loop registers the offer when the accessor is reached. Registration alone can reach the accessor before any throw or task operation. Do not root a registry for the mere presence of the candidate. The common loop calls the same function directly. Preserve the original report and task flag. Return means accepted. A throw carries the refused or replacement report to the executor's failure path. With no registry leave the report unhandled.

**Thread promises.** Use the read-only [program query](program/checked-program.md) for each capability on an emitted class. An implementation that needs a platform declaration for a trusted promise emits it on the local type, retaining exactly the given conditions and the type's own bounds. On Rust use `Send` for `Sendable` and `Sync` for `Shareable`, independently for the trait and for each condition. Other targets need no marker. A promise supplies no transport or representation. Diagnose a missing representation at the crossing.

**Broker selection.** For a requested [executor provider](21-command.md#6-collecting), resolve the seven [broker entry points](09-concurrency.md#6-threads) by the same exact module and export lookup as the failure factory. Require distinct ordinary functions with owned results, no receiver and the specified closed signatures. Inputs are read except for the third input of `readyWhile`. Require that input to be an owned synchronous function of no inputs returning a boolean value. The result of `readyWhile` is an owned Task<void> returned by an ordinary call. Require one closed, implicitly copyable endpoint class without a finishing operation for both registration and cancellation. Match the endpoint of each checked standard or close role where present. The wake handle is a different closed copyable class without a finishing operation, returned by `handle` and taken by `wake`.

Publish `plan.broker` with `endpoint` and `handleType` (TypeIds) and `readyWhile`, `handle`, `wake`, `wait`, `cancel`, `shutdown`, `idle` (InstanceIds). Check all seven identities on a broker request. A common executor binds `loop.idle` to the checked zero-input, int64 result entry. A target with its own scheduler reads that scheduler’s idle count. The plan is null without a request. Writers use those identities, follow ordinary failure, dependency, thread and cleanup checks and leave the underlying wait operations to the broker. No operation is selected by an unqualified name.

**Loop selection.** Resolve the eleven [common loop](09-concurrency.md#6-threads) exports through the requested module, including re-exports. Require distinct ordinary host instances with no receiver, closed inputs and owned results. Check the callback parameters, modes and results. Require the modes of part 9. The four `subscribe` inputs, both callbacks of `enter`, the action of `microtask` and the report of `uncaught` are owned. Other inputs are read. Require `run(): int32` with the ordinary failure exit. The port returned and the port posted to must be the same closed copyable class without a finishing operation, distinct from the endpoint and wake handle.

Publish the instance ids `enter`, `stop`, `port`, `post`, `run`, `current`, `subscribe`, `cancel`, `microtask`, `uncaught`, `worker` and the type ids `resumeType`, `endType`, `portType`, `registerType`, `referencedType` and `deliverType` in `plan.executor`. `referencedType` is the complete optional question type. This plan is an implicitly copyable value of immutable ids of this program. Without a request it is null. Pass the checked plan to `providers.executor(plan.executor)` before selection. Admit the first five generated calls as private roots once, on the first selected host body that waits, starts background work or needs a task, or a reached task or timer operation. This includes an async main and implicit work through a selected provider. A dormant export, a mere type alias and configuration alone introduce neither driver roots nor incoming callback values. Use the selected body of `run` as the answer for generation. Follow their signatures, outside crossings, dependencies, providers and release work in ordinary selection order. Keep them out of public entries and alias selection. A timer-only main must reach the same driver as an explicit task start. A reached ordinary `microtask` or `uncaught` function also needs this driver even for a synchronous main. For a reached `task.spawn` adapter add `current` and `worker`. Use the same `port` and `post`. Require `worker(): void` with no inputs. For a reached `task.suspend` adapter add `current`, `subscribe` and `cancel`. For `task.microtask` or `task.uncaught` add only the corresponding function. Apply incoming callback and result crossing rules only to the generated calls selected here. An ordinary call alone does not give its arguments an outside supplier.

For the [conversion at a throw](08-failure.md) consume the checked `builtNativeError` operation. It takes one owned native value and returns `Error` at the written throw site. The conversion is total. The writer uses the same kind, code, message and place adapter as a failure of a described operation and demands the selected factory. Capture details before ending the native value. Ordinary `builtError` still takes text. Neither operation introduces a separate throw or a second cleanup.

For a generated failure use the selected [common report](16-our-libraries.md#5-common-source). Demand its construction where the failure originates. A host adapter captures the kind and code before formatting or releasing the native error. The writer supplies the source place there. Construction, message access and the private `hostFailure` projection must be total. Project an owned detail without consuming the error. Generated handling, pending storage, task delivery and rethrow transfer the same report. Never reconstruct it from text or depend on a separate last-error slot.

Close the selected uses and provider requests together. Include dependencies introduced by layout, conversion, generated protocol parts, failures, implicit ends of captures and elements, delivery, cancellation and abandoned results. A direct leaf needs no generated support. Bind a host summary to its exact build. An emitter uses only resolved requests. A missing, ambiguous, incompatible or late request fails the build before output.

Keep every dependency even when two requests have the same first-use row. Follow a private ordinary body once per closed provider using it, including reached indirect callees. An implementation asking for a runtime operation gives an edge with the requesting site and reason, even for a request for itself. Ordinary recursive calls alone give no such edge. A user callback starts a separate use. Its generated adapter and cleanup remain dependencies of the implementation. Recursive layout and release groups retain the rules of section 4.

Record ordinary demand edges by row number even when the destination is already in the queue. Mark a runtime edge with the resolved use. For each selected implementation, walk ordinary edges once per pair of implementation and demand row. Enter a new implementation only on a marked edge. This represents private helper sharing without copying bodies or making an ordinary call a runtime dependency in its own right.

Walk the selected graph in discovery order with an explicit stack. Mark unseen, active and complete. An edge back to an active node refuses the first closed chain with its operations, types, sites and reasons under section 13. The walk takes linear work and storage. Check a timer that needs itself through a generated timeout, a map that calls itself, a cycle through the second use of a helper and a generated bridge, two entries sharing an acyclic helper, descending closed types, user recursion, an unused alternative and an unselected export.

## 3. State

**Storage at a departure**

Read the verified action’s guard. Always means present, ByFlag tests its bit and IfReady tests the offer’s occupancy. A false guard skips the work. RunEnd names the place. EndRemaining names the live parts. Use `replaced(start)` for the previous occupant of a write. At a wait, `frame(start)` gives the exact saved places with their parts, supports and indices. Read `live(operation)` for the union over possible suspensions.

In run, Replace holds the incoming task separately from the old task in x. The Move emptied y. Install stores the incoming task even if the old end failed, so observe sees it in x. There is no second live y to end.

The producer closes exactly once from its current state. Before the first request use the closed route of Start for any unopened inputs. At a suspension use the frame’s closed start. After termination close is inert. One cleanup may receive a producer at different stages. The producer distinguishes these cases at run time. Omit a test for unopened input duties only when there are none. Inspect the current tag for a union’s active arm. The verifier remains responsible for proving ownership and progress.

Read the receiver, stores and symbolic intervals below with their producing operations. Give exact ids and endpoints. A failed construction proof permits no grouping.

Read `Instance.form.receiver` independently of grouping. The receiver is the original Begin result in the constructor result slot. In `constructor(x:int32){this.x=x;}` use that receiver. Absence of such a Begin means no construction. Reject conflicting roots.

A complete construction run consists of a Begin, contiguous first stores to distinct direct fields covering the object and its matching Complete in one block. Ask `construction(program, code, outline, begin)` in `program/reads/construction` with the body’s existing Outline. Return null unless the Begin and all those operations are reached and every possible Replace at each write has FirstStore. Require at least one such Replace per write. Use the closed field count, including zero. A successful Construction gives `complete`, `count()` and `at(i)` returning Store with `operation` and zero-based `field`. An index outside that run is a compiler error. The proof grants no change of input or exit order. Read operation ids and field positions in execution order. If the proof fails, use the separate operations. In `const p:Pair={ b:f(), a:g() }` keep f before g.

For a list pattern use `pattern(body, operation)` from `program/reads/pattern`.
The operation must be an UnpackList in that body. Read the original count before moving any element.

    Pattern.count() → uint32
    Pattern.at(i) → Interval { first: uint32, after: uint32?, destination: SlotId? }

There is one gap before each named index, then a final gap and, if requested, a tail. Include empty gaps. Index from zero in this order. An index outside the pattern is a compiler error.
A gap starts at zero or just after the preceding named index. It ends before the next named index, otherwise at width with a tail or at the original count without it. The tail runs from width to the original count. Null after means that count. Clip both ends to it. For a fixed array the count is its length.
The destination is the skipped slot for a gap, the tail slot for a tail and null for unclaimed storage. In `const [x]=move(xs)` the first gap is empty and the final gap starts at one when present.

**Storage permissions.** Read the following must facts on this body. A failed proof requires the general representation. For each operation read locality and frame containment, for each slot its unique maker and for each call its frame body. For each body read the exact recursion group. The optional unique maker and frame body are absent without proof.

Use `ClosureBuild.exclusive` at construction to choose the access the invocation needs to its own environment. Keep `ValueTarget.exclusive` at a call through a possibly joined function. Neither capture storage mode alone nor a rescan of the callee decides invocation access.

For a `ClosureBuild`, for an `InterfaceBuild` that owns its object, and for a `Call` whose result is a task or a sequence. `inside` means that one place in the storage of the running function is enough for the environment, the object or the frame:

1. **It does not outlive the function.** Its value is only in slots of this body. It gets there by the operation itself, or by a `Write`, a `Move` or a `Widen` of the whole slot. Every other operation that takes it lets it leave: a return, a capture, a field, an element, an owned input of a call. So does a `Copy`, and a loan for change of the slot that goes to somebody who could put it elsewhere. A loan for change does not count if it is only used to call the function value, or as the receiver of a function of the interface. A loan for reading does not either, because it ends before the slot does.
2. **There is no second one at the same time.** The operation can run again only in a loop. Then every slot that holds the value lies in a scope inside of the innermost loop around the operation, so each round releases it before the next one.

An `await` and the step of a loop take a task or a sequence and do not let it leave.

    const f = (n: int32) => n + base;  use(f);                     // inside
    for (const n of rows) { const g = () => n; use(g); }           // inside: `g` ends with the round
    let last = () => 0;
    for (const n of rows) last = () => n;                          // not inside: the old one lives while the new one is made
    return () => base;                                             // not inside

In a body that waits the place is in its frame. If a target moves a frame between two steps, it must not point into the frame from there. It then uses an object of its own, which is always correct.

### Storage uses across a selection

Ask `program/targets/selection/storage` once for the selected output. For an ordinary list, the question is whether any use requires its length to change or its storage to support a projection. Its type alone cannot answer this.

    storage(program, selected) → StorageUses
    StorageUses.group(node: uint32) → uint32
    StorageUses.needs(group: uint32) → StorageNeeds?
    StorageNeeds { lengthChange, capacity, removal, readProjection, changeProjection: boolean }

Use the existing [selected.loans.nodes](program/construction-and-queries.md#order-selection-and-support). Group numbers belong to this selection. Null means Unknown and requires the general representation. Only a known group excludes an unmarked need. Invalid ids remain errors. Do not create positions for paths through types.

1. Start with reached list slots of selected bodies. Join whole moves, whole assignments, immediate whole loans and all alternatives reaching the same holder. Join a direct owned or mutable argument with its selected synchronous parameter. Include receivers. A common type alone does not connect two locals.
2. A read-only parameter can use a view. Propagate its needs back to each actual without joining unrelated callers. Count even a whole range lent to a read-only parameter as a read projection when the callee reads only values. A substring lent on immediately without materializing new text also requires a read projection. Text remains Unknown here.
3. Mark lengthChange for add, insert, append, pop, remove, resize and clear. Mark removal for pop, remove, resize and clear. Reserve and append with extra room require capacity. Initial construction, count, element replacement and changing an element field alone do not resize a list. Record a read or change projection for an immediate borrowed location, including a change through an element.
4. Use Unknown for every position outside this proof. This includes fields, nested parts, captures, retained projections, saved loans, escaping results, public inputs, indirect and external flows, and operations without a rule. A list transferred to or from such a position requires Unknown too. Propagate Unknown and needs to every affected holder until stable, including across forwarding and recursive calls. Use the checked uses and links. No second call graph.

For `const xs: int32[] = [1, 2, 3]` passed to a local sum that only reads elements, the group needs neither length change nor capacity. A native array can suffice. With `let xs: int32[] = [1, 2, 3]`, the store `xs[0] = 4` still leaves the length fixed. A reachable `xs.add(4)` through a direct helper requires growth support throughout the group.

This view grants no rights or storage reuse. Preserve the selected end duties, public contracts, [growth bound](program/checked-program.md#capacity-and-cost) and [prefix links](program/checked-program.md#prefix-links). Keep general representations for maps, sets and text. No inference about traversal order, kept ranges or repeated growth follows from this view.

## 4. Structure

**Properties of closed types and their parts**

    Selection.contents: TypeContents
        each closed TypeId → ordered edges (part path, TypeId, labels),
                             read and change dependencies, duties, effects,
                             group if recursive, exposure and crossing

In run a Task<int32> can have a failing end. Its result is delivered by running the task. It is not a stored field to dispose of when x changes. A mutable loan of the slot needs support and gives no ownership of the slot. Replacing the occupant uses the separate right to change it.

`PartPath` is a closed choice. `FieldPart`, `ArmPart`, `ArgumentPart`, `WeakPart` and `DeliveryPart` give a position in the corresponding list. `InputPart` gives an input position. It and `ResultPart` identify the requirement for a method signature, absent for a callable type. `CapturePart` gives the closure and capture position. `ImplementationPart` identifies the delivery. Use the row ids for requirements, closures and deliveries. Only an implementation or a capture needs a separate demand before its type contributes to a layout.

TypeContents gives the ordered edges of each closed type. Each edge identifies the part by declaration, argument, position, type or delivery as appropriate. Preserve its part type, ownership, inline possibility and whether this is a support, signature or exposure edge. Multiple labels can apply. The same edge can propagate a duty without permitting inline storage. Read one labelled relation, with a least closure per property. For an edge from container to part propagate exposure down, part properties up. Cycles require no recursive expansion.

If the payload cannot cross, all owners of every `Shared<T>` stay on the thread that made it, and a plain count is enough. The answer is for a type, because two objects of one type have the same code. An `Atomic` or a `Mutex` whose type is never exposed is used on one thread as well: a plain field is enough, and nobody waits for the lock.

No operation of the language starts a thread. So a value can only get there through code outside of the program, and a payload may cross if the type is contained in one of these:

- an input or the result of an external function that the program uses, also as a loan, and its type arguments,
- an input or the result of a function that a library exports for callers of the platform.

"Contained" goes through everything: fields, elements, arms, arguments, the content of a `Shared`, a `Weak`, a `Mutex` or a `Guard`, what a loan refers to, the captures of every arrow with this function type, the inputs and results of every closed interface slot, and each concrete class delivered behind the interface. Code outside the program may own a value in a slot signature even when the program never calls that slot. This count gives no permission to transfer a value. An external function that keeps nothing counts too: what it does with threads is not described.

### Owned parts and release groups

A field, element, key, mapped value, union member, owned capture, possible implementing class or payload of Shared, Mutex or Atomic is owned. Stop at a loan, Weak or guard and at a task or sequence result whose close is a call. Group by strongly connected components of ownership even for plain ends. Give no group outside a cycle. A [chain of values](program/checked-program.md#5-control-releases-and-failure) must not require a call stack proportional to its length.

| Mark | Seed and propagation |
| --- | --- |
| Finish | Declared explicit finish. Follow every possible owned part including captures. A handle finalizer cannot finish an owned `Box<Ticket>`. |
| Visible | A language end with work or possible observation. Include last strong release when a Weak upgrade could distinguish its timing, including outside observers. Propagate through ownership. In `const w=x.weak(); return w.upgrade()!==null;` keep the last strong end after the upgrade. |
| Hook failure, end failure | Use checked hook effects for the first. Include all direct end failures, close effects and failing owned parts for the second. Preserve the supplier proof at an individual action. Storage cannot add failure. |
| Contains loan | Take the disjunction of the part 0 read and change marks. Follow owned parts and dependencies through loans, Weak and Guard to a fixed point for representation. Exposure can follow signatures too. These edges never transfer ownership. For a read of a View containing a loan of n, keep the backing of n through actual use. The reader owes no end of View. |
| Native storage | The writer may spread a private set of required part types to all owning containers. A private mark cannot change any language mark. |

An end of a callable or interface value can run an unknown implementation. An end of a producer can close it. These kinds seed both visible work and possible end failure. Use the same predicate in `types/domains/domains` for `signatures/relations/releases` and `program/types/type-contents`. Propagate the marks through owned parts only. For an individual action use the checked supplier proof. A particular action may exclude a type's possible failure. A failing action requires a may-failing type.

These are may properties of closed values. End demand in section 2 instead starts only from selected uses. A type can require Finish even when there is no End demand. The strong end of Shared can be visible with either an atomic or a local count. For each closed type publish its ordered part edges, all five language marks (Finish, Visible, hook failure, end failure and Contains loan), recursive group if any, exposure and payload crossing. Publish the active type of a constant, the optional payload if unique and the terminal type of each binding path if valid as projections on these edges.

The projections in `program/types/type-contents` return `TypeId | null`. Use `activeType(program, type, value: ConstantId)`, `optionalPayload(program, type)` and `bindingType(program, type, path: List<uint32>)`. A constant with a union wrapper has one component. Match that component against the declared type. The hook query reads the published cleanup plan directly. An interned type outside the program's layouts has no such plan and requires no storage decision. A missing required layout still prevents publication.

Resolve a constant against its stored component type or matching text arm. Require exactly one closed arm. For `const c:string | int32="x"` it is string.

In a two-member union with null the other member is the payload, independent of order. For `let x:string | null=null` the payload type is string. With two non-null alternatives there is no unique payload.

Possible inline edges include fixed array elements, Atomic and Mutex contents, record and union parts and owned class fields. Stop at list storage. In `class Node { children: Node[]; constructor() { this.children = []; } }` no inline cycle follows.

An empty binding path names the root. Each further index follows an in-range argument of an application or zero for the unique optional payload. Other steps have no answer. Never index a union by its arm order. For `function f(xs:string[] | null):void {}` path [0,0] selects string.
## 5. Control

**Next action and destination**

    Verified.answer(start: StartId) → Impossible(proof) | Possible(route)
    Route → reason, first ActionId if any, destination
    Action → work, changes, next ActionId if any, failure answer

In run, Replace ends the old occupant and Install stores the held task. The successful route enters Completed(write). If ending the old occupant fails, its FailedEnd suffix still performs Install and then delivers the error to the enclosing Handler. It does not also take Completed(write). Filtering native work cannot remove this distinction.

Read part 0 on the selected verified body. Start names the site with its waiting and closing contexts. A point within this departure uses the same start and the current action id. A start is possible exactly when its answer is Possible. For each possible start follow the route to its destination even when it has no work. Crossing intervals give scopes left inside out. Arrival gives the surviving context. Use replaced on Replace starts. Read deliveries and close from the selected frame. Ready and delayed use the same delivery start.

On a failed end switch to its FailedEnd start with the active context. Keep the remaining suffix, installation, lost result and new destination. Classify failures of replacement, shortening and scope ends by their corresponding possible starts and actions. Separate the body error from a failing close of its active Advance iterator. A failed next has consumed that iterator. Apply the asynchronous iteration rule in [part 0](program/checked-program.md#where-targets-may-differ) to a failing close. The close begins before the action ending an outstanding request. Its failure stays in the closing context. At ResumeWaiting continue the scope intervals of the entering start until the next start.

    project(program: Program, scope: Selection | BodyList, body: uint32,
            retained: List<TypeId | PlaceId | RemainingPartsId | ActionId>) → Projection
    Projection { work: marks by ActionId, changes: ordered by StartId or ActionId,
                 flags: by scope, regions: by scope, cases: by region }
    Region { block: BlockId, first: uint32, after: uint32, exits: IdList<Start>, cases: List<Case> }
    Case { number: uint32, starts: IdList<Start>, answer: Possible }

For a selected output pass the Selection containing this body. Use the same environment proof as Releasing for the end of a value, remaining parts or a lost result. Omit a possible failure only when its sole cause was such an environment. Omit work only when no visible end and no requested storage remain. Keep map installation, ownership changes and all independent failures. With a BodyList alone there is no selected supplier proof. Keep the original conservative projection. Test a declared function passed to an owned input, zero captures, a real capture selected separately and together, an outside input, containers, storage requests and independent hooks.

Read per-start work, per-action retention and possible failure, per-scope flags in id order, bits read, clears needed again and the ordered changes at each point. These are exact on the projection. A guard that may be read on a later path requires the clear. Use ids of this selection and body. An out-of-range action or operation is a compiler error even if another table or body follows it in storage. Union physical requirements for all values of a type or for one place, remaining set or action. Include containing storage and undelivered results. Empty requests no extra work. An action id selects that occurrence only. Never introduce a language end for an implicit copy. Physical storage remains the writer’s duty.

The work mark on an action says whether to emit the work of this action at its position. Follow the original Action ids, including then, the selected arm and a failing action’s own answer. RunEnd, EndRemaining and Lose retain observable ends or required storage work. A false answer for Lose still consumes the pending claim. Install always stores. Select is needed if its alternatives differ in retained work, changes or control. An action id marks the indicated occurrence, including a pending result or remaining parts. An omitted physical end does not omit its checked ownership transition. Apply the retained changes even when no end call remains. No new number or reconstructed list identifies the action.

A start matters when a possible route from this start requires work or retained changes before its destination. False never removes the destination. An action can fail exactly when the action’s failure answer is Possible. It uses the checked answer even for an end behind a guard. A false guard skips the work. Narrow a whole function slot only by its proved supplier. No filter can erase observable work. Account separately for physical ends of implicit copies.

**Whole end at an action.** `wholeEnd(code, action)` gives a SlotId only at an unconditional, infallible RunEnd of that complete owned slot. Use the already verified action at the actual exit. The owner step for the root can only run with the whole value present. Outstanding partial moves and incomplete construction leave steps for individual places or remaining parts. A guard, readiness test, failure edge, projected place, pending result or range gives no permission. Test each relevant occurrence, including paths through cleanup failure and closing. The answer concerns that position alone. Keep selection arms, the continuation, retained flag changes and the existing order. A writer must also establish identical physical order, timing, live parts and observed work before it can let the platform run an end implicitly. It cannot infer permission for a slot across the body from one action.

The region of a scope gives a sufficient protected interval or null when none is needed. Positions count direct operations of the named block from zero. Include first and exclude after, with first ≤ after ≤ block length. Include operations nested within that range. The exits run identifies exactly the ordinary boundary transfers included, also when first equals after. In an empty block both are zero and its Empty start can be included. Cases cover every applicable protected start in the interval and the specified exits. In `before(); const x=get(); risky();` an interval beginning after the store needs no end for x on failure of get. Expanding protection to cover get requires preserving that distinction. The target chooses native placement, catch or finally and may use other intervals only with equivalent protection on all starts.

Cases partition the possible starts of that interval by complete answer. A writer can use a smaller work selector if its native control preserves all remaining distinctions. Read late actions and lost payloads from the selected route. A missing start, wrong body id or uncovered arrival fails compilation.

For `if (c) break; else continue;` both routes can have no work. The two cases still go to different places.

### Flags for a body

Initialize retained flags on each scope entry in flag order including every loop restart. Mark every bit read by retained actions including selected arms, then all guards of changes needed for those bits to closure. A later read can depend on an earlier clear even outside the inner scope. At each point the projection lists changes guarded by presence before the unconditional changes of presence. Apply them in that order so an arrival test reads the old bit. Preserve every such clear before calling the end on success and failure alike. A native guard can substitute if it has the same effect on all later reads. IfReady reads the saved item occupancy directly. Exclude it from the flag dependency graph. On claim or disposal consume that one occupancy.

Shorten includes the FailedEnd route for every removed part including the last. In `m.clear(); const b=open();` a failed end must never release b.

Only the finalizer’s last completed operation or Empty on normal completion resumes its waiting transfer. In `try { return f(); } finally { g(); }` a failed g must not resume the return.

At one start or action read every guard on the entering bits, then apply guarded changes first in checked order followed by unconditional ones. Save old values if needed. In `if(c) a=move(b)` a change may depend on the previous presence of b.

### Guard of an ordinary loop

Use `guard(code, nesting, loop: OperationId) → LoopGuard?` in `program/reads/guard`. Supply the [placement view](program/construction-and-queries.md#placement-at-one-use) for this body and the writer's read order.

    LoopGuard { phase: Body | Step, scope: OperationId, choice: OperationId, exit: OperationId }

This **must** answer identifies one existing condition. Read the test operand at choice. True continues and false leaves. Use only a reached Loop with `request(loop) = null`. For Body take the first operation of the body. For Step take the last operation of the step. Take the first candidate that passes, trying Body first. The candidate must be a Scope ending in Choose with an empty yes arm and only a Leave breaking this loop in the no arm. The scope before the choice must be expressible by that one test using the supplied placement and omission permissions. Require one evaluation in the original order. Reject a suspension, an independent statement or a value needed beyond the test.

For every possible context check the starts including empty boundaries. Normal true completion must enter the remainder of the phase, or its ordinary successor if empty. False must reach AfterLoop of this loop. Require both normal routes to have no work or flag changes and to preserve the waiting and closing contexts. Preserve failure at each operand with its original cleanup and destination. Return null if the guard would move work across a scope, handler or finalizer.

A Body guard gives `while (a < b)` when the step is empty. A Step guard gives the test of a do-loop. A surviving continue from the body must run the step, including its test. A continue from the step goes to the body. Keep any preceding step work and all outer jumps. If the native header cannot do this, keep the explicit test and break. A null answer gives the same fallback. No writer recovers a guard from printed statements.

### Search used only for presence

Use `Nesting.presence(program, code, operation)` on a reached operation. The answer is the OperationId of the only test or null. A two-input text find or findLast may use a presence result when the only observation is a test of absence or its single position alternative. An entry Find that cannot fail on absence and does not supply an optional value may use a presence result when its only observation is the one-input found operation.

Follow the verified occurrences of each slot before pruning silent operations. Require a single whole definition, one consumer, no retained action and no use across suspension. Follow only whole copies, moves, read loans and whole installations with the same type. Count every use including selectors for entry, key and index access. A second observer, mutable loan, part, return, captured value or other use stops the proof. Do not erase a position check with an explicit start or the checks of a map access. A result with no observer also gives no grant.

Preserve the direction of the test and any Boolean negation. Keep the receiver and needle or key evaluated once in their given order at the original search, including empty-text, equality and failure behavior. Preserve every intermediate installation, guard, end and dependency that still matters. Permission to place a search at the test is a separate query.

### The text of a position walk

`textWalks(program, code).source(slot)` gives a SlotId or null. A positive answer proves that every present position held here refers to that same read input of type string, unchanged and alive throughout this synchronous body. For example, `let p: Position | null = text.start` followed by `while (p !== null) { p = p.next() }` can use an offset into the borrowed input. Preserve absence, the last boundary, code points and step direction. Preserve every evaluation and end. Null keeps the ordinary representation.

Connect whole local and temporary holders of Position or its optional form through read loans, copies, moves, optional widening, installation, and the results of next and previous. Include the checked projection of the present arm. Consider all reached writes and reads, including loop backs and branch joins. Start or end of the original input supplies the source. A test of presence and a read of code observe the value. Require one source identity throughout each connected group and account for every supplier and observer. Reject a group with a different source, a mutable loan, unknown input or call, escaping result or capture, aggregate storage or other use. Give no grant across suspension.

The source is the stable input itself, never a temporary loan to it. A replaceable local text cannot supply this proof. A position that survives its source's replacement keeps its own earlier text. The grant covers the listed local operations only. Keep [part 18](18-text-and-maps.md#2-places-in-a-text) checks when an operation uses a position with another text. Do not derive permission from matching expressions, names or text contents. Test both directions, nullable reassignment, separate walks, distinct sources at a join, replacement, return, captures and other calls.

### Ordered choices

    chain(program: Program, code: Verified, nesting: Nesting, choice: OperationId) → Chain?
    Chain.count() → uint32
    Chain.at(i) → Branch { choice: OperationId, test: OperationId, value: PlaceId,
                           key: ConstantId | TypeId, body: Block }
    Chain.otherwise: Block

Ask at a reached Choose before writing any arm. The answer permits one observation at the first test. Follow successive no arms in order. Require at least two equalities of one whole number, truth or text against distinct constants in one domain, or tests of distinct single closed tags of one union. Compare keys by value, tags by type. Require the same stable place, allowing only single-use silent copies and predicates with placement permission. The first store of the predicate into its own fresh temporary may carry only that installation. No call, other write, failure, release, flag change, exit, wait or change of pending context may intervene on a miss. Check every possible start. Stop before an unproved suffix and retain it as the default.

Each branch keeps its original yes block. Read its entries and exits from the original Choose, block, starts and answers, including empty blocks. The last no edge enters otherwise. Preserve all arm work and exits. A writer decides whether its equality, labels, breaks and scope rules allow this form. Otherwise it keeps the original branches. It cannot reconstruct this proof from emitted code.

## 6. Tasks and sequences

**Creation and closing rights**

A unique maker and its frame body permit a specialized end of the awaited task. A direct async call or resolved closure has a frame of its body. A synchronous function returning another task has no frame of its own. Frame containment concerns placement. It is unnecessary for a direct end. A background task escapes its caller.

The unique maker proof goes back from a slot through each `Write`, `Move` and `Widen` of a whole slot, as long as only one operation fills it. It is null for an input, a capture and a slot with two makers.

Frame containment is permitted if all of this holds:

1. The target is a known instance or a known arrow of this program.
2. The result stays in this function by section 3.
3. The unique maker proof finds this call from every `await`, every step of a loop and every release that ends the value. So the caller always knows whose frame it is.
4. A task does not live across another suspension than its own `await`. Otherwise it has to go on alone while the caller waits for something else. A sequence runs only when it is asked, so this does not concern it.
5. The caller and the callee are not in the same circle.

The exact recursion group gives the group of bodies that call each other so that 1 to 4 hold, or null. Without rule 5 their frames would contain themselves.

    await load(i);                                   // inside
    const t = load(i); … await move(t);              // inside, if nothing waits in between
    const a = signal(e); await other(e); await move(a);   // not inside: `a` has to go on during the `await`
    async function walk(n: Node): Task<int32> { … await walk(n.next); … }    // not inside: a circle

### A task awaited at once

    ready(program, bodies) → ReadyTasks
    ReadyTasks.at(body: uint32, wait: OperationId) → Immediate?
    Immediate { call: OperationId, callee: uint32, requiresInlineResume: boolean }

`program/targets/control/ready` takes the selected BodyList. Bound the wait identity by the full structural operation count of its body (`allOperations`). An out-of-range identity is invalid. A valid unreached operation gives no proof. The answer is a **must** proof for this Call and Await only. It has two parts.

1. **Immediate consumption.** From the reached Await follow the unique maker to a direct task call with a known frame body. Require the callee form to have waits and no yields. A synchronous function returning a task has no such frame body. On every successful call path this Await must take the result once in the same block and round. Permit only single-use whole temporary forwarding with no other observation, change, cleanup, failure, exit or pause between them. Check the ordered uses, actions and successors in every context. A saved task used later and a background transfer give no proof.
2. **Completion at the call.** Start with known task bodies having no reached operation that can suspend. Whenever the call returns, its task has completed, possibly with an execution error. Set requiresInlineResume to false for these bodies. Extend the set only to bodies whose every possible suspension is an Await satisfying rule 1 with a callee already in the set. Mark those additions as requiring inline resumption of completed awaits. Include waits on exceptional and finalizer paths. A waiting producer request, an unknown dependency or a cycle without proof stays out. Compute the least set once. For each body count unproved awaits and revisit only its callers when that count reaches zero. Frame containment supplies no evidence of completion.

Return null unless both proofs hold. If `requiresInlineResume` is true, the result applies only on a platform that guarantees synchronous resumption of every such inner await. Independently, retain the outer await whenever the [platform's order](09-concurrency.md) permits another turn there. Even `await seed()` for a task returning a literal can have this requirement.

Start the body at Call after taking the inputs. Invocation failure still follows the failed call with no task. Keep an execution error, even before the first pause, for the failed Await. Deliver the value once at Await. Preserve the original handlers, ends and transfer of responsibility for any unread result. A writer may use the outcome directly only when its native scheduling, delivery and close rules preserve all of these observations. Otherwise use the ordinary task. This proof changes no starts, reachability or frame obligations in the checked program.

## 7. What lives across a suspension

**A consuming round**

    Frames.walk(body: uint32, loop: OperationId, running: boolean) → boolean
    Frames.relay(body: uint32, loop: OperationId) → OperationId?
    Frames.traversal(body: uint32, call: OperationId, running: boolean) → OperationId?

`walk` holds for a reached Loop whose reached `request(loop)` is an Advance taking a synchronous sequence and whose round can be completed without a pause. The loop owns the sequence ([part 15, section 1](15-iteration-and-async.md#1-forof)), whether from a parameter, a field or a call. A sequence that has begun always continues by requests.

The target supplies `running` from the form it emits for the enclosing body. Only when it runs a synchronous producer with a consumer may that producer’s own Yield deliver to the consumer without pausing. This includes forwarding through `yield*`, even recursively. Any other reached suspension in the round, including in a nested block, prevents the walk. A wait outside the loop does not.

Classify each round once. `traversal` returns the Loop when the call has a known synchronous producer, its result stays in this body, the same call is the unique maker for all its holders (section 6, conditions 1–4), exactly one reached Advance traverses it and `walk(body, loop, running)` holds. Otherwise it returns null. The caller supplies `running` as for `walk`.

A direct external call returning an owned synchronous `Sequence<T>` is also a known maker. Use the same local lifetime, uniform holder, single traversal and round checks. It has no program frame. `inside` stays false and both forms of `traversal` use the checked round without asking for a frame. Preserve acquisition, item and close failures separately. A failed item follows the failed Advance before the consumer body, never exhaustion. On break, return or failure end the producer exactly once along the checked exit. Without the grant keep the ordinary stored sequence.

For a program body in the request form also require `Frames.inside(body, call)`, including the exclusion of cycles. In the running form the producer runs on the native stack. A recursive `yield* branch(n - 1)` can traverse its local call this way without containing its frame. This grants no permission to place a frame. Keep the evaluated arguments until use or release, and preserve the close path even if no request occurs. A target may read `Stays.outline` to reuse the block tree of this same body.

For a synchronous producer, `relay` returns the Yield of a loop eligible for `walk(body, loop, true)` whose round only forwards the delivered item. Require the exact Advance then Yield of its unchanged slot and an empty step. There must be no other work or changes from delivery to Yield or from its resumption to the next request. Otherwise return null. Only in the running form may the target then pass the same consumer down, including through recursion. Keep every intervening closed and failed route. A round yielding `item + 1` needs its own consumer.

A target may pass that round to the producer. Claim each offered item once. Continue requests the next item. On exit run the consumer’s work up to the end of the producer. There take the closed route of the current yield and feed any close failure to that consumer action’s FailedEnd. Preserve the consumer’s pending transfer and remaining cleanup. A break, return or error from the round is not an error thrown into the producer.

**Live places and rights**

Read `frame(start)` for the exact pause. `live(operation)` is the union over possible contexts. Keep only the required live places, support, indices, progress, pending transfers and flags for this arrival. A wait owns its outstanding task or producer in the frame alone. A Yield frame has a single offer with mutable occupancy.

Apply the [storage-only rule](09-concurrency.md#5-what-lives-across-a-suspension) to the occupant at this suspension. If its storage was reclaimed by the pause, a retained plain action at a later exit discharges the logical obligation without reading the slot or freeing it again. On a path that bypassed the wait, or after a fresh installation in that slot, the same exit can still owe physical reclamation. A storage request never makes a dead occupant live.

A live place carries its required backing, access interval and stability demand through cleanup, callback and close. The target keeps a valid reference, uses stable storage, or recomputes the same path from preserved keys without repeating source evaluation.

In `use(rows()[at], await step())` preserve the base and the evaluated index. Follow the checked support chain, including required parent rights. A writer can reproject a stable path without repeating the source evaluation. Apply the [same crossing proof](09-concurrency.md#5-what-lives-across-a-suspension) to a named local and an unnamed temporary.

**Returned projections.** Read the [support grants](program/checked-program.md#6-verified-bodies) from the backing to the use. Keep each checked place and `through` suffix in its own body. A call grant identifies exactly the invocation whose returned position must accompany this right. Follow the callee's actual return operand and its support chain. Compose the selected input with that caller's actual argument and any suffix used by the caller. An ordinary forwarder propagates the received projection. For indirect or external results the same evidence must travel with the selected result through the adapter. Never use the first possible caller, input or return as a substitute.

The producing execution chooses the path. When there are alternatives, return its owner tag and the actual field or arm, saved element index, map entry or text range as applicable. For example, if `element(rows, i)` returns a loan of `rows[i]`, save the index at the producer before returning, even if a different value is later stored in the variable that supplied it. Preserve that result at the calling grant through suspension. Use the frame's live backing and indices on resumption or close. Do not re-evaluate an expression, repeat a bounds check, transfer a callee's local slot id as a caller's id or reconstruct an address into a frame that moved. If the exact projection cannot be represented, use the stable backing path. Never grant reprojection from a set of possible origins alone.

For a [loop that waits](09-concurrency.md#loops-that-wait), restore the support of the source before the key, value or element. The current position remains distinct from progress. A produced item restores its producer only on successful delivery. Do not reserve a second copy of the producer while the request owns it.

The rest follows from the facts by two rules, and needs no answer:

- **Flags.** The frame has each retained flag whose scope contains a suspension.
- **A pending exit.** If a suspension lies in a finalizer, the frame also has its waiting and closing context from the frame. The value of the exit is in a slot, which `live` names.

## 8. What is filled at a way out

**Remaining owners and parts**

The exits in the facts give this for every value that owns something, also for the edge `closed` of each suspension: the release stands in the list, and if it depends on the way, a flag says so. A release that only gives storage back is there too, with `plain`. At a shared exit follow the [suspension rule](#7-what-lives-across-a-suspension) for that occupant.

**A value that is copied implicitly has no release,** for example a `string` or a record of numbers. A platform on which such a value owns storage keeps it in a form that releases itself: a local variable of the platform, and in a frame a field that is empty at first, such as an empty text or an optional value. **Reason:** nobody can see when the storage of a text ends, so no order has to be kept. A list of these values at each way out would make the facts of every program longer for something that the platform does itself.

Consume the residual occupancy description even when the release list is empty. Destroy unclaimed native storage exactly once and exclude positions already transferred.

## 9. Interfaces of a library

**Requirement signatures and deliveries**

A class of the program can stand behind an interface that a target has described. Each row of `InterfaceLayout.requirements` gives the closed call signature of the declared member and the id under which the target has described it, or null for an interface of the program. Read the signature there even when no class stands behind the interface. The positions are those of `Delivery.functions`. The backend compares the ids with the functions of the platform and does not depend on the order of the declarations.

## 10. What is not answered

**Runtime checks**

**Whether a position belongs to a text** ([part 18](18-text-and-maps.md#2-places-in-a-text)). The check at each use stays. It compares two references and two lengths, and the contents only if these differ. An answer would need a calculation through copies, joins of ways, loops and calls, for two comparisons that the compiler of a platform can often leave out itself after it has put the function in place.

## 11. Tables of Unicode

A target that has its own engine for patterns or its own `upper` and `lower` needs the data of Unicode 17.0. `scripts/unicode.mjs` gives it, so that every target has the same:

    import { unicode, version } from "…/tsonic/scripts/unicode.mjs";
    const { whiteSpace, cased, ignorable, upper, lower, folding, sets, categories, properties, scripts, extensions } = unicode();

| Field | What it has |
| --- | --- |
| `whiteSpace`, `cased`, `ignorable` | ranges `[first, last]` of the characters with White_Space, Cased and Case_Ignorable: `trim`, and the last `Σ` of a word |
| `upper`, `lower` | `[character, [one to three characters]]` for each one that changes |
| `folding` | `[character, representative]` for each character that `i` makes equal to another one. The representative is the smallest of them, and has a row too. |
| `sets` | lists of ranges. Two names with the same characters have one set. |
| `categories`, `properties`, `scripts`, `extensions` | from each name that a pattern can have to the number of its set. The names are those of `patterns/property-names`. |

- **There is no file with the data.** The data comes from the Node that runs the script, which has to have Unicode 17.0. Otherwise the script refuses. Each target has a script of its own that calls it, writes the tables of its runtime in their own form, and compares them in a test, as `scripts/letters.mjs` does here.
- A surrogate is no character of a text, so no range contains one, and `Cs` is empty.

**The letters of names are a different question.** A name in a source has the letters of Unicode 15.1, because the pinned TypeScript 6.0.3 has them and every source has to be valid TypeScript. A newer pinned version can raise this. The Node that runs the compiler never decides it. `scripts/letters.mjs` writes `patterns/name-rows` from the pinned TypeScript. A backend that asks whether a word is a name uses `patterns/characters`.

## 12. One link for each function

**Provider selection**

A function without a body needs exactly one link of the target. The caller gives the links with the ids of the functions, and `Supply` compares them with the functions that the output uses:

    export class Supply {
        constructor(program: Program, used: IdList<ExternalKey>, links: List<string>);
        at(position: uint32): uint32 | null;             // the position in `links`, or null without a link
        repeated(position: uint32): boolean;             // there are two
    }

`position` is a position in `used`. A function with type parameters has a row in `used` for each application, and all of them have one id and one link. A link for a function that is not used says nothing. What a link has beside its id, whether it fits the types of the function, and the text of a finding belong to the target.

## 13. A refusal of a target

**Reporting an unsupported use**

    export class Refusal { code: string; message: string; site: SourceSite | null; related: SourceSite | null }
    export class SourceSite { instance: string; source: string; start: uint32 }     // package, module, offset in its text
    export function siteOf(program: Program, origin: Origin): SourceSite;
    export function unsupported(target: string, feature: string, site: SourceSite | null): Refusal;

A target that cannot emit an accepted program gives one `Refusal`, the first that it finds, and writes no file. The command shows it with path, line and column ([part 21](21-command.md)). `site` is null if the options are the cause. A target can attach one related site in the same source, for example the creation of a value whose release cannot be emitted. It is part of the one finding. A code begins with the name of the target, as in `JS_PROVIDER`. The codes and their texts belong to the target, except one: `unsupported("MOJO", "a weak reference", site)` has the code `MOJO_UNSUPPORTED` and the text `This target does not have it yet: a weak reference`. Only this code says that something of the target is not finished, and the [runner of the shared cases](12-cases.md#all-cases-with-a-target) knows it.

A target that is finished never uses `unsupported`. What it refuses then is a rule of its platform and has a code of its own.

## 14. Tests

**Independent checks of the shared answers**

All of this is tested without a native backend, in `test/program/entry/native.test.mjs` and, for the releases of a body and the links, `test/program/ownership/ways.test.mjs`:

- **Small programs with the expected answer** for each row of the tables and each example above, and for each rule one program that breaks only this rule.
- **All shared cases.** Each answer is compared with a second calculation in the test that is slow and simple: a search from each body along the calls for `Callers`, and from each operation along the slots for `Stays` and `Frames`. They must be equal, or differ to the side that is always correct where the tables say so.
- **Each shared body.** In `test/program/ownership/ways.test.mjs` use the independent calculation in `test/program/ownership/projection.tsonic.ts`. It scans the checked actions and changes to a fixed point without the projection graph. Compare the projection for no extra storage, all checked ends and a selection of individual places, ranges and steps against an independent walk. Compare every possible start and its actions, guards, failure answers and destination, even with empty work. Verify that every required protected interval and case is present. Reject a missing answer.
- **JavaScript.** Consume selection, structure, state, control, their storage projection and Supply. Require byte-identical output on the same shared cases and options.

**Only a running backend can prove** that a program without the additional input, with a plain count or with an environment in place runs correctly: the backend for Mojo with the address checker and the thread checker, on the shared cases.

### Checks of storage, readiness and guards

Exercise storage, guard and ready queries in `test/program/entry/lowering.test.mjs` through `test/program/entry/native.tsonic.ts`. Use the same independent clients in `test/program/entry/native.test.mjs` and `test/program/entry/slow.tsonic.ts`.

- Walk from each storage position separately. Check equality of required groups and inclusion of every observed need. Contrast two unrelated lists passed to a read-only sum with a resize through a direct helper. Check moves, reserve alone, an element update and removal. Require Unknown through a capture, field, retained result, indirect call and external mutator.
- Expand immediate calls independently until a suspension or a repeated body. Compare unconditional completion, conditional completion and no proof. Cover an early task error caught at Await, a wait in finally, an intervening effect, a saved or background task, a recursive wait and an asynchronous producer request. Writers check native traces according to their platform, including immediate and queued delivery where supported.
- Trace the condition, body, step and exits with and without a header. Include zero rounds, do with continue, a nonempty step, break to another loop, traversal, a failing test, cleanup on false and a finalizer replacing a continue. Compare the ordered calls, changes, ends and destinations on each path.

## 15. Public type names

A native caller can name every generated type of a selected library signature.
Adding an unrelated function or type must preserve those names. The shared
program owns identity and selection. A backend owns native syntax, placement,
escaping and which types actually require a generated definition.

Record the selected export name of each function, including a re-exported
alias, and how a caller reaches it. Keep internal instance numbers out of
public names. Native targets escape keywords and distinguish colliding
names by module. Mojo records both the export name and the defining
module’s function name. JavaScript preserves each root’s ES module
exports. Its manifest describes passing modes and results. It generates
no native type definitions.

* `ProgramRows.aliases` is an arena of `ExportedAlias(root, name, type, origin)`.
  Follow the checked type exports of each library root in source order
  ([part 5](05-generics.md#closed-aliases-of-a-library)). An application has none.
* Read `names` of this selection.
  `selected(root)` identifies their roots. `alias(type)` returns the first
  selected alias in root then source order, or null. A second spelling
  denotes the same declaration. Emit companion aliases where supported.
* A class or interface keeps its declaration name. Qualify collisions
  by the source module path. Distinguish closed applications of the same
  declaration with their structural code. Never number public types by reach.
* A structural record, union, callable, tuple or sequence uses the selected
  alias when available. Otherwise use `Record_`, `Union_`, `Function_`,
  `Tuple_` or `Sequence_` followed by `code(type)`. Compute codes from the
  closed rows, independently of aliases, allocation numbers and traversal
  order. Include the classification, module and declaration for nominal
  identities, arguments, static value bits, ordered record names and types,
  callable inputs, passing modes, result and origins. Order union members
  by structural identity because their internal positions vary between builds.
* Use eight lower-case hexadecimal digits. Mix unsigned words using the
  shared pair operation. Encode text by Unicode scalar values with a terminator.
  Use a second independent word to extend both codes on a collision.
  `collided(type)` reports an extension. Report a public extension in the
  manifest. Never silently merge definitions with different identities.
* List the generated public types under `types` in the manifest alongside
  the function exports. Include the name, kind, constituent parts, origin
  when declared, other aliases, and enough information to find the native
  name. Follow public parts transitively. A private implementation detail
  alone never makes a type public.

The [C# boundary](https://github.com/tsoniclang/tsonic-csharp/blob/main/docs/design/lld/01-output.md#5-public-clr-signatures-for-030)
projects slices, read results, maps, sets, sequences, reference handles
and errors for CLR callers. The [Rust boundary](https://github.com/tsoniclang/tsonic-rust/blob/main/docs/design/lld/01-output.md#6-names)
exposes `library::types` and constructors for ordinary records.
[Mojo](https://github.com/tsoniclang/tsonic-mojo/blob/main/docs/design/lld/01-output.md)
reports public type names and their defining modules in the manifest.

Exercise two selections with an unrelated earlier export, a re-exported
alias, two aliases of one record, anonymous aggregates, instantiations and
module collisions. Check the generated names with a native caller.
