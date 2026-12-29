# High-level design of the compiler

Change the design first, in a separate commit explaining the decision.
The [low-level design](lld) follows the source tree. Each file records the declarations
and retained steps of the corresponding implementation. The [language rules](../../../docs/language/README.md)
define what programs mean.

JavaScript, Mojo, C# and Rust read the same [checked program](#8-the-program-that-backends-read).
Each target describes the libraries it can read and supplies [external contracts](../../../docs/language/BOUNDARIES.md).

## Basis

One owner transfers a value or ends it. A loan lets somebody use it within a smaller lifetime. A duty such as finish limits the next legal operation. These choices use [linear and affine use](https://www.cs.cmu.edu/~fp/courses/15814-f20/lectures/23-linearity.pdf), [typestate](https://web4.ensiie.fr/~guillaume.burel/download/strom86typestate.pdf), [regions](https://ropas.snu.ac.kr/lib/dock/ToTa1997.pdf), [Rust borrowing](https://rustc-dev-guide.rust-lang.org/borrow-check.html) and [Mojo origins](https://mojolang.org/docs/manual/values/lifetimes/). A Tsonic end can itself fail.

The compiler names intermediate results and makes transfers explicit, as in [A-normal form](https://www.cs.tufts.edu/~nr/cs257/archive/cormac-flanagan/anormal.pdf) and [Rust places](https://rustc-dev-guide.rust-lang.org/mir/index.html). It checks destinations against enclosing constructs as in [structured validation](https://webassembly.github.io/spec/core/appendix/algorithm.html). The blocks determine the order. A derived route records the work still owed, including on failure or close.

The checker propagates facts for individual places, including a pair where the rule compares two observations. It adds facts until no more follow. It must retain enough information to justify each permission. See [dataflow analysis](https://courses.cs.washington.edu/courses/cse501/15sp/papers/kildall.pdf) and [abstract interpretation](https://www.di.ens.fr/~cousot/COUSOTpapers/POPL77.shtml). A call exposes [effects](https://doi.org/10.1145/73560.73564) that the body must respect, also through recursion. Check generic code under its [bounds](https://doc.rust-lang.org/reference/trait-bounds.html) before forming [closed instances](https://rustc-dev-guide.rust-lang.org/backend/monomorph.html). The eight promises below state the Tsonic obligations.

**Equal treatment of libraries.** Every facility used by a distributed library is available to any author under the same conditions. The compiler, target, launcher and generator use checked declarations and installed metadata. No decision depends on our package names, prefixes, paths or the origin of the author. A new project can supply replaceable defaults. A distribution build can identify its own inputs. Neither establishes a privilege. The release proof covers [renamed libraries](../../../libs/common/design/HLD.md).

## Boundary between compiler and library

Use a primitive only for a representation, proof or instruction which
ordinary code cannot express. The language surface is the [closed
catalog](../../../docs/language/LANGUAGE.md#names-of-the-language). The [public contract cases](../test/cases/public-contracts.test.mjs)
exercise the eight public abilities and their refusals. A package writes
its algorithms in ets and binds only the necessary machine operations.
The shared compiler checks those bindings exactly as it checks a stranger's.
It resolves the package profile before typing a use. Each writer consumes
the checked result. A name in a project template carries no authority.

These are the exceptions retained beyond the corresponding Rust mechanisms.
Each row gives the guarantee that would be lost with an ordinary call.

| Feature | Reason |
| --- | --- |
| `Error`, throw and catch | One failure route handles source, native and cleanup failures, including uncaught delivery and a single successful claim. |
| `Task` | Immediate start and ordered early close preserve the work and the failure owed to the caller. |
| Sequences | Leaving iteration early closes its producer even when close waits or fails. |
| `@finish` | Reject any exit leaving an explicit completion duty unsettled, whether commit or rollback could have settled it. |
| `typefn` | Pass and apply a type constructor under its checked kind. |
| `ast`, `code`, `has` | Observe the checked typed graph, check generated bodies at specialization and narrow open types structurally. |
| `Plain` | Every bit pattern is valid with no hidden loan or cleanup. It supplies neither copying nor portable file encoding. |
| `T[]` | Literals, rest and spread need one cross-package owner with ordered transfer and partial construction cleanup. |
| Slash literals | Check even an unused literal at its source through a selectable compile-time factory. |
| Kernels | Specialize and check another execution domain including memory, uniformity and argument encoding. |
| `bfloat16` | Context determines literal typing, with one rounding step and identical compile-time and target conversion. |
| Selected native files | Select before looking up symbols and prove one portable header including private native state. |
| `NonNull` | An explicit bound separates a missing element from a present null while leaving all other methods available. |
| `MustNotSuspend` | Reject every live marked owner at suspension, including during cleanup. A lint cannot enforce this. |
| Scalar units and unfilled memory | Check constant one-unit conversions early and prove fill before observation. |
| Native effects | Even bodyless calls require checked retention, callback, thread, failure and safety contracts. |
| Place transfer | Exchange preserves separate old and new loan origins. A split grants disjoint mutable halves without general alias permission. |

## Level of the checked program

The shared compiler chooses the meaning and order of operations and proves the obligations of each departure. The target chooses a native representation and executes those answers. A target does not recover a traversal, a place relationship or a cleanup decision from a pattern of smaller operations.

The [core program](#5-core-program) defines the work. The [backend boundary](#9-backends)
separates checked decisions from representation choices. [Derived views](lld/program/reads)
serve compilation or presentation and confer no further semantics.

## First condition: native first

Every target uses what is native to its platform: the types, the memory, the scheduling of tasks, the threads, the errors and the calls. Nothing stands above performance and correctness, and correct is what is right on the platform of the target. The behaviour of JavaScript matters only on the JavaScript target. No target imitates JavaScript, Node or another target, and no cost is accepted for that.

For a new decision of the design this means:

1. **Use the native form first.** Where that form cannot preserve a guarantee, refuse a use that the target can identify at compile time. Give the place, reason and remedy. Where the difference depends on what happens at run time and cannot be diagnosed, describe it in the target design and the handbook. Never transform a program just to hide a difference between platforms. For example, JavaScript waits for promises and cannot cancel an async function from the outside. [Task lifetime](../../../docs/handbook/concurrency/tasks.md) gives the obligations that remain on every target.
2. **One result for every target needs a reason in the language itself.** For example, a map gives its entries in the order in which they were added, because otherwise the same program would write different files on different platforms. That JavaScript does it so is no reason. The rule stands in this specification with its reason, and a new one is a change of the language.
3. **A target has a form of its own** when the platform has no usable native form. The target design gives the reason and what would remove it. The common compiler still checks ownership, effects and the safety of each suspension independently of the chosen form.

**Runtime and library source.** Where a platform operation meets the whole contract, use it directly. Otherwise compile the needed [common source](../../../libs/common/design/HLD.md) with the program to its own target. The runtime and the libraries share one implementation of each algorithm. Each target supplies typed bindings and the mechanical forms its protocols require. The shared compiler [selects the implementations](../../../docs/handbook/modules/platform-bindings.md#bind-a-runtime-operation) and checks that no implementation needs itself, including through implicit cleanup. Ordinary recursion stays legal. An ordered map can use a list, but its list cannot require that map in turn.

**Patterns.** The compiler knows where a literal `/…/` begins and ends. A function that the package names gives it a type and a value. `common:pattern` supplies the ordinary one, with one grammar for all targets. ([Regular expressions](../../../docs/handbook/basics/regular-expressions.md))

**Platform libraries.** Our libraries `js:` and `node:` provide the JavaScript and Node contracts on every target, including the deliberate differences documented by the reference libraries. They are ordinary libraries, and a program that does not import them pays nothing. ([Our libraries](../../../libs/common/design/HLD.md))

**Numbers.** Keep the native result of each operator and library function within the language rules for its type. The compatibility libraries share rounding decisions. They do not impose the other numerical behaviour of JavaScript. The language itself fixes [the text of a number](../../../docs/language/VALUES.md#from-token-to-number) so a constant has the same text on every host.

**Tasks.** Each target implements [background calls](../../../docs/language/LANGUAGE.md#a-task-as-a-statement), including on workers. On Mojo, C# and Rust, a timer or listener alone does not prolong a [finished program](../../../docs/handbook/modules/programs.md). Node continues while referenced handles are active. The target designs set out the native forms, refusals and unavoidable differences. The .NET design uses runtime async on .NET 11. Rust uses `async fn` and a loop on each thread to run its futures. The common compiler requires no specific runtime.

**Shared tests.** Each common case has one expected result for every target. Cases depending on a platform belong to that target. Never use a target branch, exception list or skip to reconcile different outcomes.

## Second condition: the tools of the platform build

`tsonic build` writes the target files without generating a platform project or manifest, prints the next command as text and stops. The user initializes the platform project, installs and restores dependencies, and invokes the platform tools to compile, bundle, publish and run. Tsonic starts none of those steps and forwards no options. Platform settings belong to the platform manifest. Reading imported types may require `mojo doc`, locked offline `cargo metadata` or `rustdoc`. C# reads existing assembly metadata.

The shared compiler lives in `tsonic`. The four target compilers live in `tsonic-js`, `tsonic-csharp`, `tsonic-rust` and `tsonic-mojo`. All libraries live in `libs`, including the common runtime source. Repository names do not determine package identity.

All Tsonic packages come through npm. Platform package managers supply platform libraries. A program can import an installed package by name or an ordinary native source file by its explicit relative path. Both use the same target reader. The backend reads its types and describes the declarations that have a form in Tsonic. Using a declaration that has no such form gives `LINK10` at the use, with the reason. A small [native file](../../../docs/handbook/modules/native-files.md) can wrap such an operation.

This is no promise about any particular package or what its code does while loading or running ([the rules for native libraries](../../../docs/handbook/modules/native-files.md)). On JavaScript the reader handles installed npm packages. Names beginning with `node:` always refer to a Tsonic library, normally `@tsonic/node-js`.

## 1. Stages

    source text
      -> syntax tree        what is written
      -> names              what each name refers to
      -> signatures         types of declarations
      -> typed bodies       what each expression means (per body, kept only while a stage can ask for it again)
      -> core bodies        what happens, in order, with every ownership event
      -> verified bodies    checked operations, lifetime demands and complete typed departures
      -> program            closed instances and constants, read by backends

**What verification guarantees.** These promises cover every possible way through a checked body, including hidden work, calls, finalizers, instantiated bodies and compiler evaluation. A native writer must preserve them. External code is responsible for its declared contract.

| Promise | Required result | Tsonic example |
| --- | --- | --- |
| P1. Presence and type | Use only an initialized value of the required type and active arm. Invalidate a test when its basis can change. | `if (o.x!==null) { reset(o); use(o.x); }` needs a new test if reset can put null there. |
| P2. Ownership | Give each owned value to one next owner or end it once. Finish it explicitly whenever its type requires that. | `take(move(xs)); read(xs)` cannot read the emptied slot. |
| P3. Backing | Every loan, including one inside another value, has live backing and a valid way to reach it through its last use. | `const v=view(a); use(v)` keeps a available through use. |
| P4. Access | Every overlapping access respects current read and change rights. | `both(a,a)` is invalid for two independent inputs for change. |
| P5. Order | Compute each selected operand and place once in order. Preserve completed transfers on failure. | `save(load(a),parse(b))` keeps the first result with the caller if parse fails. |
| P6. Ways out | Each departure runs the right remaining cleanup in order and delivers the right value or error to its recipient. | `try { return open(); } finally { fail(); }` ends the displaced result. |
| P7. Suspension | Each wait has the live state, backing and rights needed for either resumption or disposal. Transfer a delivered value once. | `const t=work(); await move(t); await move(t)` cannot consume t twice. |
| P8. Threads | A transfer, lock or callback respects its thread, synchronization, capture and result requirements. | `let g =m.lock(); await tick()` cannot suspend with this synchronous guard. |

Before the first stage, the sources are collected:

    tsonic.json, main module
      -> wanted             which modules are missing, and which of their names are used
      -> sources            supplied by the command line: files and installed Tsonic packages.
                            What they import is wanted in turn.
      -> descriptions       supplied by the target in one answer, for all names that are left
      -> parsed modules     one closed set. The stages below use these trees; nothing is parsed twice.

Automatic imports belong to each package instance. Collect them like explicit imports. The compiler supplies the language modules itself.

The compiler says what it needs, and the caller supplies it. The compiler reads no file, starts no program and calls nobody back. When the check begins, the set of modules is complete. ([Modules](../../../docs/language/LANGUAGE.md#project-and-names)) A text of `code` adds no module: it becomes a function in the module where the `code` stands.

Within a body, read the tree, resolve the names and types, put the operations in order and check them. The driver requests declarations, proofs and concrete bodies as their inputs become known. It can request checked dependencies for evaluation before it has the rest of the program. For example, `comptime(id<int32>(3))` can require an application that no runtime entry calls. Establish the open promise and check what changes on substitution. Solve recursive effects together. A request cannot read an unfinished answer.

Keep each completed answer fixed for its inputs. Retain syntax locations for diagnostics. Select the closed bodies needed for the requested roots and deliver the checked program with their answers. Check unused definitions even when the selection omits them. A target chooses its native representation and expression spelling within the supplied permissions.

Two things make the driver go through the stages again. Each has one way, and both use the same stages:

- A text of `code` exists only after the evaluation. Its function is appended to the syntax, the names and the headers, behind everything that is there, and then goes through the stages. This happens in rounds. ([Rounds](../test/architecture/once.test.ts))
- A body that was checked before a value was known is checked again when the values are there. Only the last check of a body reaches the program. ([Evaluation](#1-stages))

## 2. Folders of compilers/shared/src

Each source file has one [low-level design](lld) at the same path relative to `src`.
Add, move or rename its design before changing the code. The design checker compares
the file sets, public contracts and retained steps. `lld/design.ts` supplies the body stub.

Each layer owns a stage or a shared representation. Modules own decisions within that layer.
Imports between layers go only to earlier layers. Both the module graph and the file graph
must be acyclic. The [module boundaries](#module-boundaries) also apply to type imports,
private helpers and re-exports.

| Folder | Owns | Files, by |
| --- | --- | --- |
| platform | declarations of what the host supplies, and the source that belongs to them | - |
| base | Id, Arena, Table, List use, text, exact numbers | data structure |
| source | files, spans, line positions, the ids of functions without a body and what is stated about them | - |
| diagnostics | Diagnostic union, collection, order, limits | area of the language |
| syntax | tokens, scanner, trees, parser | grammar area |
| names | modules, scopes, symbols, resolution | - |
| types | type union, interning, substitution, relations, patterns, scalar rules, constant values | operation |
| signatures | headers of functions, classes, interfaces, origins, conformance | kind of declaration |
| flow | places and their overlap, sparse facts with branch, join, loop and exits | - |
| typing | typed tree, expected types, inference, selection, narrowing | language feature |
| core | core program: places, operations, regions, one walker | - |
| lowering | typed body -> core body | language feature |
| verify | flow driver, rules, release decisions, effect summaries | rule |
| instances | core template -> closed core body | - |
| evaluate | interpreter for verified closed core bodies | operation group |
| program | the driver, the closed program, queries for tools | - |
| project | input inventory, limits, collecting, the answers of a target | - |
| public | rows of the result for a caller in JavaScript | kind of result |

Beside `src`, in the same repository:

| Folder | Owns | Must not |
| --- | --- | --- |
| command | the command line of every backend, written in Tsonic: `tsonic.json`, files of a target, installed packages, the loop of collecting | use anything but our libraries `node:` and `js:`; be imported by `src` |
| launcher | the npm package `tsonic`, which starts `tsonic-js build` for `tsonic js build` ([files](../test/architecture/coverage.json)) | contain a compiler, read settings, have dependencies |
| bootstrap, scripts | building the frontend with the released compiler, and exporting it for the build of a backend ([files](../test/architecture/coverage.json)) | be imported by `src` or `command` |
| test | Tests for every module in the [module map](#module-boundaries). Modules may share a test folder. `architecture` checks section 10, `model` holds data for several stages, `fixtures` and `owners` supply shared test inputs, and `cases` holds [whole programs](../test/architecture/target-reads.mjs). | know a backend, except where a command gets one as an input |

`flow` is the one implementation of facts over control: `Facts<K, V>` with fork, join, loop round, collected exits and undo. Narrowing in typing, every rule in verify and the answers of tests in instances use it with their own `V`. Nobody writes a second join.

`typing` and `evaluate` need each other's results (array sizes, `comptime`), not each other's code. `program` stands between them: it takes the requests from a checked body, has them evaluated, and gives closed values to the headers and to `lowering`.

### Module boundaries

A module consists of the files directly in a source folder. The dot denotes the root.
Only the listed files may be imported from another module. Names omit `.ts`.
A dash means none. The public host interface consists of the entry functions of
`index.ts`. Platform declarations supplied by the host have no physical source file.
The last column names the test folder relative to `test`.

| Module | Responsibility | Public files | Tests |
| --- | --- | --- | --- |
| platform | Supplies the portable host vocabulary and the catalog used at bootstrap | bits catalog text vocabulary | platform |
| platform/self | Compiler implementations compiled by the current compiler in a self-build | — | platform |
| base/identity | Allocates and indexes typed identities and their sets | arena bit-index id list pair-index sets table uint32-vector | model |
| base/order | Orders graphs and work lists, detects cycles and tracks ranges | circles graph order range stack | model |
| base/text | Counts and compares text, digits, offsets and scalar rows | digits scalar-rows text-index text-order units | types |
| source | Owns source locations, input facts and project limits | catalog conditions cursor external facts items limits position project span | project |
| diagnostics | Admits and orders findings, their source evidence and resource refusals | admission charge codes counter detail diagnostics dimensions finding input location made refusal reports withheld | public |
| syntax/tokens | Reads characters into tokens with their exact spelling and roles | assignment characters declaration-roles labels leaves modifier operation-roles operators scan terminals | syntax |
| syntax/nodes | Defines the shapes of syntax and their child and operand edges | children declaration expression node parts pattern production statement type-syntax | syntax |
| syntax/events | Records parser events and resolves their boundaries into a source tree | builder declaration-data events file file-tree statement-data type-data | syntax |
| syntax/grammar | Decides which production may begin at a token and how far it extends | grammar lookahead modules pattern-names precedence skim switches types | syntax |
| syntax/tree | Retrieves complete syntax and source ranges from the stored tree | expression-data tree | syntax |
| syntax/expressions | Parses the operand structure of expressions and patterns | destructuring expressions operands | syntax |
| syntax/declarations | Parses complete units of code in a declaration or a statement | computed declarations | syntax |
| names/declarations | Defines which names can be introduced and what each one denotes | captures core declaration destructuring fields language outline standard symbol | architecture |
| names/bindings | Assigns each newly introduced name to a scope and its enclosing declaration | ambient arguments closure heads inputs locals members quoted selectors | binding |
| names/modules | Resolves paths, components, exports and namespaces between modules | ambient-names discovery links namespaces paths relative resolution stars | binding |
| names/resolution | Resolves occurrences and orders type names, including generated code | computed scopes type-order | binding |
| types/domains | Defines the permitted operations and exact arithmetic of each scalar domain | arithmetic domains integers literals numbers operators steps value | types |
| types/rows | Defines how a type and the inputs it refers to are represented | carrier described environments origins records sequences type-names type-rows unions | types |
| types/builtins | Determines the signature and possible failure of an operation on a type | faults open-numbers operations orders | types |
| types/formation | Checks bounds and interns closed and open types including quotations | bounds formation quotations static | types |
| types/relations | Determines how a type changes or compares under a supplied binding | keys origin-projection patterns relations requirements substitution type-text | types |
| signatures/inputs | Determines which values and loans a declaration accepts | atomic bounded categories external inputs kinds loan-contents numeric-bounds origin-paths origins runtime static supply type-syntax | signatures |
| signatures/types | Resolves the declared types needed before a signature can be published | annotations ast-types capabilities publication results storage threads | signatures |
| signatures/contracts | Completes the callable contract of each declaration | applications completed contracts defaults interfaces overloads scalar-calls | signatures |
| signatures/relations | Checks a completed signature against the guarantees of its declaration or counterpart | constructor-bounds counterpart crossing declared-text form growth places portable providers releases shape-bounds shapes | signatures |
| signatures/descriptions | Determines the order and callback obligations of foreign descriptions | callbacks described graph slash | signatures |
| signatures/headers | Drives header collection and provides specialized signatures | headers specialize | signatures |
| flow | Propagates path facts through branches, regions and joins | deltas facts paths regions routes seeds | verify |
| typing/rows | Defines the typed representation of one body before lowering | body bounds expressions field-rows known locals offers returned statements targets | program/typing |
| typing/context | Owns the current assumptions and reversible changes while checking a body | attempt context dependencies narrowing requests trials | program/typing |
| typing/places | Establishes valid storage and transfer of a value and marks its source | findings installation missing pattern-sources places shared-fields transfers | program/ownership |
| typing/inputs | Binds input slots and resolves receiver and static arguments before selecting a function | callee construction static | program/typing |
| typing/values | Determines how a scalar value fits the expected type or operator | conversions literals operators patterns peers quotations slices | program/typing |
| typing/branches | Determines what survives each way out of a statement | endings errors exits joining releases | program/typing |
| typing/closures | Checks arrow parameters, callable values and captured inputs | arrows callables captures | program/ownership |
| typing/inference | Solves argument equations and compares overloads and interface requirements | alternatives claims inference interfaces overloads | program/typing |
| typing/resources | Determines which resources and inputs can remain live across suspension | resources suspension words | program/typing |
| typing/collections | Determines the type and access of each constituent of an aggregate | arrays brackets cursor introductions members record-parts spread | program/typing |
| typing/calls | Selects the applicable function and fixes the types and effects of its arguments | application calls effects externals quoting waiting | program/typing |
| typing/choices | Determines the expected type and facts at each operand of a choice | coalesce conditions operands | program/typing |
| typing/expressions | Schedules the checking of a complete expression and its subexpressions | computed spine | program/typing |
| typing/patterns | Projects pattern steps into elements, fields, split values and bindings | bindings steps | program/typing |
| typing/statements | Applies the rules of a statement and determines its effects on the next one | assignment failure iteration pattern-assignments switches | program/typing |
| typing/bodies | Drives checking of a whole body and publishes its result | check forwarding fragment | program/typing |
| core/storage | Defines the storage and identities referenced by core operations | block constant delivery key layout marks origin packed place pool run signature slot | program |
| core/operations | Defines the closed union of operations, including control exits and transfers | build call compute control machine operation parts split transfer | program |
| core/bodies | Builds and traverses the control structure of a verified body | body builder edge element-uses fillers function inputs release uses verified walk ways | program |
| lowering/frame | Maintains the state of the body being lowered and emits its initial and exceptional operations | construction errors frame required | program |
| lowering/values | Produces the operand or result of a built-in expression | conditions operators values | program/typing |
| lowering/places | Identifies storage and transfers ownership or access to it | clones pins places transfers unions | program/ownership |
| lowering/calls | Supplies the receiver and arguments in the form required by the selected call | calls interfaces joining | program/typing |
| lowering/expressions | Emits the steps needed to produce a typed expression result | arrays closures expressions resources suspension | program/typing |
| lowering/statements | Turns a typed statement into control edges and storage effects | lower | program/typing |
| verify/state | Defines the facts that a verification step receives and leaves behind | arms entries evidence inside makers recording remainder returns scopes state storage subjects supports | verify |
| verify/effects | Computes the ways a body can finish, escape or wait | callers course crossings effects escapes frames outcome rule suppliers waiting | verify |
| verify/places | Determines the storage an access reaches and the loans it can affect | access chains conditions conflicts demands journal lists origins overlap pins prefixes records splits supply uses | verify |
| verify/obligations | Determines which values must remain available or be discharged on a path | arrival blame closing fallible holdings installing known parts quiet threads unfinished | verify |
| verify/releases | Determines how control edges discharge the obligations of a scope | handover publish release retention routes standing suspension | verify |
| verify/checks | Runs the verification rules over a body and commits the resulting facts | coverage occupancy scan verify ways | verify |
| instances | Specializes a verified template and normalizes its closed operations | checks keys part question relocate shared-fields substitute template tidy witnesses | program |
| evaluate/state | Maintains the state and resource consumption of a running evaluation | account activity constants frame location machine memory outcome source value | evaluate/client |
| evaluate/operations | Computes an operation result from the values held by the interpreter | atomics build compute computed describe interior lists parts scalars storage transfer | evaluate |
| evaluate/control | Determines the next operation and unwinds a completed or failing call | result run | evaluate |
| program/rows | Defines the data of a closed program and how its bodies are addressed | attributes body-list boundary demand driver externals function-source intact kernel-checks kernels made operands order outline packed program | program/entry |
| program/projection | Interprets a choice in a template under a particular application | answers applications decisions deliveries | program |
| program/types | Calculates layouts and type contents used by the closed program | contents declarations layouts outside placement public-names type-contents type-text | program |
| program/targets | Determines which operations and storage a target must retain | refusal releasing reliances supply | program/ownership |
| program/targets/selection | Select entries and close their demands over checked rows | cycles demand dispatch ends invocations jobs selection storage | program/ownership |
| program/targets/control | Projects required work and destinations and proves where frames may live | cases exits flags frames ready regions releases stays storage | program/ownership |
| program/reads | Projects slot access, deferred reads, construction runs and list intervals | chain construction guard nesting pattern | program |
| program/loans | Projects loan positions, referents and dependencies through the closed bodies | flow nodes promises sources table | program/ownership |
| program/applications | Reserves each needed instance and resolves its concrete call targets | clones demand entries instantiate pending requirements sites targets translation | program/entry |
| program/templates | Determines which bodies and inputs have to be ready to check a template | bonds dependencies groups initializers needs remaining requests templates | program |
| program/search | Discovers the bodies and generated functions required by each entry | activations bodies waiting walk | program |
| program/evaluation | Evaluates required expressions in a private program and attributes each failure to its request | constants outcomes prerequisites | program |
| program/assembly | Produces the closed program after all required bodies have been checked | compile native-evidence | program/entry |
| project | Collects project inputs, descriptions and source requests before checking | check input-data project wanted | project |
| public | Projects internal results into public interface rows | check diagnostic issue limit program wanted | public |
| . | Exposes the entry functions of the compiler to its host | index | public |

### Folder dependencies

Within a module, files can use one another subject to the order above.
Across modules the following permissions are exhaustive. An empty cell grants
nothing. The longest source-relative folder match applies. Every grant must be used.
The self-build imports `@platform/bits` and `@platform/ieee` from `platform`.
External library imports have their own contracts.
The approved dependency from `program/reads` to `program/types` has no user today.
Add it to the table when introducing its first import. The checker requires each grant to have a use.

| Folder | May use |
| --- | --- |
| platform | |
| platform/self | platform |
| base/identity | platform |
| base/order | base/identity, platform |
| base/text | base/identity, platform |
| source | base/identity, base/order, base/text, platform |
| diagnostics | base/identity, base/order, base/text, platform, source |
| syntax/tokens | base/identity, base/text, diagnostics, platform, source |
| syntax/nodes | base/identity, diagnostics, platform, source, syntax/tokens |
| syntax/events | base/identity, base/text, diagnostics, platform, source, syntax/nodes, syntax/tokens |
| syntax/grammar | base/identity, diagnostics, platform, source, syntax/events, syntax/nodes, syntax/tokens |
| syntax/tree | base/identity, base/text, diagnostics, platform, source, syntax/events, syntax/grammar, syntax/nodes, syntax/tokens |
| syntax/expressions | diagnostics, platform, syntax/events, syntax/grammar, syntax/nodes, syntax/tokens, syntax/tree |
| syntax/declarations | diagnostics, platform, source, syntax/events, syntax/expressions, syntax/grammar, syntax/nodes, syntax/tokens |
| names/declarations | base/identity, base/text, diagnostics, platform, source, syntax/events, syntax/grammar, syntax/nodes, syntax/tokens, syntax/tree |
| names/bindings | base/identity, base/text, diagnostics, names/declarations, platform, source, syntax/events, syntax/nodes, syntax/tokens, syntax/tree |
| names/modules | base/identity, base/order, base/text, diagnostics, names/bindings, names/declarations, platform, source, syntax/declarations, syntax/events, syntax/grammar, syntax/nodes, syntax/tokens, syntax/tree |
| names/resolution | base/identity, diagnostics, names/bindings, names/declarations, names/modules, platform, source, syntax/events, syntax/nodes, syntax/tokens, syntax/tree |
| types/domains | base/identity, base/order, base/text, names/declarations, platform, syntax/nodes, syntax/tokens |
| types/rows | base/identity, base/order, base/text, diagnostics, names/declarations, platform, source, syntax/nodes, types/domains |
| types/builtins | base/text, names/declarations, platform, syntax/tokens, types/domains, types/rows |
| types/formation | base/identity, base/order, diagnostics, names/declarations, platform, source, syntax/nodes, types/builtins, types/domains, types/rows |
| types/relations | base/identity, base/order, base/text, diagnostics, names/declarations, platform, source, types/builtins, types/domains, types/formation, types/rows |
| signatures/inputs | base/identity, diagnostics, names/bindings, names/declarations, names/resolution, platform, source, syntax/nodes, syntax/tokens, syntax/tree, types/builtins, types/domains, types/formation, types/relations, types/rows |
| signatures/types | base/identity, base/order, diagnostics, names/bindings, names/declarations, names/resolution, platform, signatures/inputs, source, syntax/nodes, syntax/tokens, syntax/tree, types/domains, types/formation, types/relations, types/rows |
| signatures/contracts | base/identity, diagnostics, names/bindings, names/declarations, names/resolution, platform, signatures/inputs, signatures/types, source, syntax/nodes, syntax/tokens, syntax/tree, types/builtins, types/domains, types/formation, types/relations, types/rows |
| signatures/relations | base/identity, base/order, diagnostics, names/bindings, names/declarations, names/resolution, platform, signatures/contracts, signatures/inputs, signatures/types, source, syntax/events, syntax/nodes, syntax/tokens, syntax/tree, types/domains, types/formation, types/relations, types/rows |
| signatures/descriptions | base/identity, base/text, diagnostics, names/bindings, names/declarations, names/resolution, platform, signatures/contracts, signatures/inputs, signatures/relations, signatures/types, source, syntax/nodes, syntax/tokens, types/domains, types/formation, types/relations, types/rows |
| signatures/headers | base/identity, diagnostics, names/bindings, names/declarations, names/resolution, platform, signatures/contracts, signatures/descriptions, signatures/inputs, signatures/relations, signatures/types, source, syntax/nodes, syntax/tokens, syntax/tree, types/domains, types/formation, types/rows |
| flow | base/identity, platform |
| typing/rows | base/identity, base/text, diagnostics, flow, names/declarations, names/resolution, platform, signatures/contracts, signatures/types, source, syntax/nodes, syntax/tokens, syntax/tree, types/builtins, types/domains, types/formation, types/relations, types/rows |
| typing/context | base/identity, base/text, diagnostics, flow, names/declarations, names/resolution, platform, signatures/contracts, signatures/relations, source, syntax/nodes, syntax/tree, types/domains, types/formation, types/relations, types/rows, typing/rows |
| typing/places | base/identity, diagnostics, flow, names/declarations, names/resolution, platform, signatures/headers, signatures/relations, signatures/types, source, syntax/nodes, syntax/tokens, syntax/tree, types/domains, types/formation, types/relations, types/rows, typing/context, typing/rows |
| typing/inputs | base/identity, diagnostics, names/bindings, names/declarations, names/resolution, platform, signatures/contracts, signatures/headers, signatures/inputs, signatures/relations, signatures/types, source, syntax/nodes, syntax/tokens, syntax/tree, types/domains, types/formation, types/relations, types/rows, typing/context, typing/rows |
| typing/values | base/identity, diagnostics, names/declarations, platform, source, syntax/nodes, syntax/tokens, syntax/tree, types/builtins, types/domains, types/formation, types/relations, types/rows, typing/context, typing/inputs, typing/places, typing/rows |
| typing/branches | base/identity, diagnostics, flow, platform, signatures/contracts, signatures/relations, source, syntax/nodes, syntax/tokens, types/builtins, types/domains, types/formation, types/rows, typing/context, typing/places, typing/rows |
| typing/closures | base/identity, diagnostics, flow, names/declarations, names/resolution, platform, signatures/inputs, signatures/types, source, syntax/nodes, syntax/tokens, types/domains, types/relations, types/rows, typing/context, typing/inputs, typing/places, typing/rows |
| typing/inference | base/identity, diagnostics, names/bindings, names/declarations, names/resolution, platform, signatures/contracts, signatures/types, source, syntax/nodes, syntax/tokens, syntax/tree, types/domains, types/formation, types/relations, types/rows, typing/closures, typing/context, typing/inputs, typing/places, typing/rows, typing/values |
| typing/resources | base/identity, diagnostics, names/declarations, platform, signatures/inputs, signatures/types, source, syntax/nodes, syntax/tokens, types/builtins, types/domains, types/relations, types/rows, typing/closures, typing/context, typing/inference, typing/inputs, typing/places, typing/rows, typing/values |
| typing/collections | base/identity, diagnostics, names/declarations, names/modules, names/resolution, platform, signatures/types, source, syntax/nodes, syntax/tokens, syntax/tree, types/builtins, types/domains, types/formation, types/relations, types/rows, typing/branches, typing/closures, typing/context, typing/inference, typing/inputs, typing/places, typing/resources, typing/rows, typing/values |
| typing/calls | base/identity, diagnostics, flow, names/bindings, names/declarations, names/modules, names/resolution, platform, signatures/contracts, signatures/headers, signatures/relations, signatures/types, source, syntax/nodes, syntax/tree, types/builtins, types/domains, types/formation, types/relations, types/rows, typing/branches, typing/closures, typing/collections, typing/context, typing/inference, typing/inputs, typing/places, typing/resources, typing/rows, typing/values |
| typing/choices | base/identity, diagnostics, names/bindings, names/declarations, platform, signatures/descriptions, signatures/types, source, syntax/nodes, syntax/tokens, types/builtins, types/domains, types/relations, types/rows, typing/branches, typing/calls, typing/context, typing/inference, typing/inputs, typing/places, typing/resources, typing/rows, typing/values |
| typing/expressions | base/identity, diagnostics, flow, names/declarations, names/modules, names/resolution, platform, signatures/types, source, syntax/nodes, syntax/tokens, syntax/tree, types/domains, types/formation, types/rows, typing/branches, typing/calls, typing/choices, typing/closures, typing/collections, typing/context, typing/inference, typing/inputs, typing/places, typing/resources, typing/rows, typing/values |
| typing/patterns | base/identity, diagnostics, names/declarations, names/modules, platform, syntax/nodes, syntax/tokens, types/builtins, types/domains, types/relations, types/rows, typing/branches, typing/choices, typing/closures, typing/collections, typing/context, typing/expressions, typing/inputs, typing/places, typing/resources, typing/rows, typing/values |
| typing/statements | base/identity, diagnostics, names/declarations, platform, signatures/inputs, signatures/relations, signatures/types, source, syntax/nodes, syntax/tokens, types/builtins, types/domains, types/formation, types/relations, types/rows, typing/branches, typing/calls, typing/choices, typing/closures, typing/collections, typing/context, typing/expressions, typing/inference, typing/inputs, typing/patterns, typing/places, typing/resources, typing/rows, typing/values |
| typing/bodies | base/identity, diagnostics, flow, names/bindings, names/declarations, platform, signatures/headers, signatures/types, source, syntax/nodes, syntax/tokens, types/domains, types/formation, types/relations, types/rows, typing/branches, typing/choices, typing/closures, typing/context, typing/expressions, typing/inference, typing/inputs, typing/patterns, typing/places, typing/resources, typing/rows, typing/statements |
| core/storage | base/identity, base/order, names/declarations, platform, source, syntax/nodes, types/builtins, types/domains, types/rows |
| core/operations | base/identity, core/storage, names/declarations, platform, syntax/nodes, syntax/tokens, types/builtins, types/domains, types/formation, types/rows |
| core/bodies | base/identity, core/operations, core/storage, platform, source, types/rows |
| lowering/frame | base/identity, core/bodies, core/operations, core/storage, diagnostics, flow, platform, source, syntax/nodes, types/domains, types/formation, types/rows, typing/context, typing/rows |
| lowering/values | base/identity, core/operations, core/storage, lowering/frame, platform, syntax/nodes, types/builtins, types/domains, types/rows, typing/rows |
| lowering/places | base/identity, core/bodies, core/operations, core/storage, lowering/frame, lowering/values, platform, syntax/nodes, types/builtins, types/domains, types/rows, typing/rows |
| lowering/calls | base/identity, core/operations, core/storage, lowering/frame, lowering/values, platform, types/rows, typing/rows |
| lowering/expressions | base/identity, core/operations, core/storage, lowering/calls, lowering/frame, lowering/places, lowering/values, names/declarations, platform, syntax/nodes, syntax/tokens, types/builtins, types/domains, types/rows, typing/rows |
| lowering/statements | base/identity, core/bodies, core/operations, core/storage, diagnostics, lowering/calls, lowering/expressions, lowering/frame, lowering/places, lowering/values, platform, syntax/nodes, types/builtins, types/domains, types/rows, typing/context, typing/rows |
| verify/state | base/identity, base/text, core/bodies, core/operations, core/storage, flow, platform, source, types/rows |
| verify/effects | base/identity, core/bodies, core/operations, core/storage, diagnostics, flow, platform, types/rows, verify/state |
| verify/places | base/identity, core/bodies, core/operations, core/storage, diagnostics, flow, platform, source, types/rows, verify/effects, verify/state |
| verify/obligations | base/identity, base/order, core/bodies, core/operations, core/storage, diagnostics, flow, platform, source, types/rows, verify/effects, verify/places, verify/state |
| verify/releases | base/identity, base/order, core/bodies, core/operations, core/storage, diagnostics, flow, platform, source, types/rows, verify/effects, verify/obligations, verify/places, verify/state |
| verify/checks | base/identity, base/order, core/bodies, core/operations, core/storage, diagnostics, flow, platform, source, types/rows, verify/effects, verify/obligations, verify/places, verify/releases, verify/state |
| instances | base/identity, base/text, core/bodies, core/operations, core/storage, diagnostics, flow, platform, source, types/builtins, types/domains, types/formation, types/relations, types/rows |
| evaluate/state | base/identity, base/order, core/bodies, core/operations, core/storage, platform, types/domains, types/formation, types/rows |
| evaluate/operations | base/identity, core/bodies, core/operations, core/storage, evaluate/state, names/declarations, platform, types/builtins, types/domains, types/formation, types/rows |
| evaluate/control | base/identity, core/bodies, core/operations, core/storage, evaluate/operations, evaluate/state, platform, types/domains, types/rows |
| program/rows | base/identity, core/bodies, core/operations, core/storage, diagnostics, instances, names/bindings, names/declarations, names/resolution, platform, signatures/headers, signatures/types, source, syntax/nodes, syntax/tokens, syntax/tree, types/domains, types/formation, types/relations, types/rows |
| program/projection | base/identity, core/bodies, core/operations, core/storage, diagnostics, instances, names/declarations, names/resolution, platform, program/rows, signatures/contracts, signatures/headers, signatures/relations, signatures/types, source, syntax/nodes, types/domains, types/formation, types/relations, types/rows, typing/rows |
| program/types | base/identity, base/order, core/bodies, core/operations, core/storage, diagnostics, lowering/expressions, names/declarations, names/resolution, platform, program/projection, program/rows, signatures/contracts, signatures/inputs, signatures/relations, signatures/types, source, syntax/nodes, syntax/tokens, types/domains, types/formation, types/relations, types/rows, typing/rows, verify/state |
| program/targets | base/identity, base/text, core/storage, names/declarations, names/resolution, platform, program/rows, program/targets/control, program/targets/selection, program/types, signatures/contracts, signatures/types, types/domains, types/formation, types/rows, typing/rows |
| program/targets/selection | base/identity, base/order, core/bodies, core/operations, core/storage, platform, program/loans, program/rows, program/types, source, types/domains, types/rows |
| program/targets/control | base/identity, base/order, core/bodies, core/operations, core/storage, platform, program/rows, program/targets/selection, types/domains, types/rows |
| program/reads | base/identity, base/text, core/bodies, core/operations, core/storage, names/declarations, platform, program/rows, types/domains, types/rows |
| program/loans | base/identity, base/order, core/bodies, core/operations, core/storage, diagnostics, names/resolution, platform, program/projection, program/reads, program/rows, program/types, signatures/contracts, signatures/types, source, types/domains, types/relations, types/rows, typing/rows, verify/state |
| program/applications | base/identity, base/order, base/text, core/bodies, core/operations, core/storage, diagnostics, instances, lowering/expressions, lowering/frame, lowering/places, lowering/statements, names/bindings, names/declarations, names/modules, names/resolution, platform, program/loans, program/projection, program/rows, program/types, signatures/contracts, signatures/descriptions, signatures/headers, signatures/relations, signatures/types, source, syntax/events, syntax/nodes, syntax/tokens, syntax/tree, types/builtins, types/domains, types/formation, types/relations, types/rows, typing/bodies, typing/context, typing/places, typing/rows, verify/checks, verify/effects, verify/state |
| program/templates | base/identity, base/order, core/bodies, core/operations, core/storage, diagnostics, instances, lowering/expressions, lowering/frame, lowering/statements, names/bindings, names/declarations, names/resolution, platform, program/applications, program/projection, program/rows, program/targets, signatures/contracts, signatures/headers, signatures/inputs, signatures/types, source, syntax/nodes, syntax/tokens, syntax/tree, types/domains, types/formation, types/rows, typing/context, typing/rows, verify/checks, verify/effects, verify/obligations, verify/places, verify/releases, verify/state |
| program/search | base/identity, base/order, core/bodies, core/operations, core/storage, diagnostics, instances, names/bindings, names/declarations, names/resolution, platform, program/applications, program/projection, program/rows, program/templates, program/types, signatures/contracts, signatures/headers, signatures/inputs, signatures/types, source, syntax/nodes, syntax/tree, types/domains, types/rows, typing/context, typing/rows, verify/obligations, verify/places |
| program/evaluation | base/identity, base/text, core/bodies, core/storage, diagnostics, evaluate/control, evaluate/operations, evaluate/state, names/bindings, names/declarations, names/resolution, platform, program/applications, program/projection, program/rows, program/search, program/templates, program/types, signatures/contracts, signatures/headers, signatures/inputs, signatures/relations, signatures/types, source, syntax/nodes, syntax/tree, types/builtins, types/domains, types/formation, types/rows, typing/context, typing/expressions, typing/rows |
| program/assembly | base/identity, base/order, base/text, core/bodies, core/operations, core/storage, diagnostics, evaluate/operations, evaluate/state, names/bindings, names/declarations, names/modules, names/resolution, platform, program/applications, program/evaluation, program/projection, program/rows, program/search, program/templates, program/types, signatures/contracts, signatures/descriptions, signatures/headers, signatures/inputs, signatures/relations, signatures/types, source, syntax/declarations, syntax/events, syntax/nodes, syntax/tokens, syntax/tree, types/domains, types/formation, types/relations, types/rows, typing/context, typing/inputs, typing/values, verify/checks, verify/places, verify/state |
| project | base/identity, base/order, base/text, diagnostics, names/bindings, names/declarations, names/modules, names/resolution, platform, program/applications, program/assembly, program/rows, source, syntax/events, syntax/grammar, syntax/nodes, syntax/tokens, syntax/tree |
| public | base/identity, base/text, diagnostics, platform, program/rows, project, source |
| . | diagnostics, platform, program/rows, project, public, source |

## 3. Data

The project reader reports missing inputs, invalid limits and invalid rows as `IN01–03`.
A repeated module key is `IN04`, invalid UTF-8 is `IN05`, and missing or repeated roots
are `IN06–07`. Invalid mappings use `IN08`. Invalid library descriptions use `IN10`.

**Identity.** One phantom type for every id, one store for every tree:

    export class Id<K> implements Copy { readonly position: uint32; ... }
    export class Arena<T> {
        add(this: mut<Arena<T>>, row: owned<T>): Id<T>;
        at(id: Id<T>): borrow<T, this>;
    }
    export class Table<K, V> { ... }   // dense facts keyed by Id<K>

`Id<Expression>` cannot be used for a statement.

**Closed unions.** Every kind is a class with exactly its own data; every choice is a union: Token, Expression, Statement, Declaration, TypeSyntax, Symbol, Type, Constant, Meaning, Operation, Diagnostic, and the nodes of each target tree. Consequences:
- no numbered kinds, no kind names as strings, no nullable field that is only valid for some kinds
- a decision over a union tests all cases but the last and passes the last one to a function that takes exactly that class. A forgotten case is then a compile error.
- a fact that exists only after a stage lives in that stage's output, not as null in an earlier one

Sets without data (punctuation, operators, numeric domains) are not unions of empty classes. They are one implicitly copyable class with named constants, compared with `same`, the only place that looks at the stored label. The architecture test checks that no two constants of a class have the same label. Everything whose cases carry different data is a union. Trees are stored in arenas and refer to each other by Id, so nothing is copied and no comparison allocates.

**One representation.** A fact is stored once. If a tree has typed productions, there is no list of kinds beside it and no function that turns a production back into a kind. The parser completes a production with its data at the place in the grammar where it is known. Leaves that belong together form a small closed group of their own, for example modifiers or primitive types.

**Fields.** Data is read through a readonly field. A method computes or checks something. No accessor throws because the caller has the wrong case: who has a `ForLoop` has its body.

**Diagnostics.** The type of a code says which data a finding needs: nothing, a name, an expected and an actual value, or a fault. There is one constructor per shape and no class per area of the language.

**Questions about a type** have one place each in `signatures`, because the answer needs the declared fields, the bounds and the contracts of a library, which `types` does not know: does it hold a loan (`storage`), can it be copied (`capabilities`), can it go to another thread (`threads`). What methods do about threads is asked when the bodies are there ([the concurrency rules](../../../docs/language/RESOURCES.md#transfer-sharing-and-suspension)). A backend decides only how a copy that the language allows is made. A copy hook does not make a type copyable by itself.

**Phases as types.** Lowering makes a `Body`. Verify makes a `Verified`, which owns a `Body` and the facts about it. Only a `Verified` can be evaluated, instantiated or published. Only verify can create one.

**A library of a platform** is a module like every other one after collecting: text, one contract for each external operation, and a link for the backend. No stage asks where a module came from. A question that a stage has about a declaration has a place in the description, and a missing answer is either a careful value that only forbids more, or the declaration is left out with a reason. ([Descriptions](../../../docs/language/BOUNDARIES.md))

**Names of the language** have one home each in the compiler's `lang:` modules.
The [catalog](../../../docs/language/LANGUAGE.md#names-of-the-language) also supplies two ordinary
re-export modules, `lang:defaults` and `lang:all`. Look up a written name
in its lexical scopes, then in declarations and imports of the file, then
in the [automatic imports](../../../docs/guide/frontend.md#ambient-modules) of the
package. Only the default list applies when the setting is absent. Syntax
uses declaration identities independently of this choice. No target
participates in language name lookup.

## 4. Typing

Input: a syntax body, signatures. Output: `TypedBody`, its own tree. A `TypedExpression` records its syntax node, type and selected `Meaning`. Examples include `Projection`, `DirectCall`, `ValueCall`, `Conversion`, `Calculation` and `OpenCalculation`. Parentheses, inferred types and candidate lists are gone.

- One file per feature: literals, operators, calls, members, indexing, closures, conditionals, assignment, loops, failure, suspension, construction, static.
- **Expected type** is an input (`Expectation`: none, a type, a type with binders), not state.
- **Candidates.** An `Attempt` is an overlay: its own substitution, findings, typed nodes and fact changes, on top of the unchanged outer state. It copies nothing. The winner is appended once, the others are dropped. The work they used stays charged. Findings that explain a failed selection are part of the result of the attempt.
- **Inference order.** Equations come from written type arguments, then from arguments that are not arrows and from the written parts of arrows, then the default types of numbers. Before and after the defaults, an arrow whose inputs are known and whose result is still needed gives it from its body, in rounds that do not depend on the order in the source. If no candidate fits, a second choice also reads what a class says that it implements ([Generics](../../../docs/language/OVERLOADS.md#types-from-claims)). ([Inferred results](../../../docs/language/OVERLOADS.md))
- **Narrowing** is an analysis inside typing: which union arms are possible for a stable place, and whether a point can be reached. A test narrows, a possible write or exclusive use of an overlapping place widens. It knows nothing about ownership.
- **Loops.** Each fact that enters a loop is provisional. The body is checked again with weaker facts until they are stable. If the candidates of a selection in the loop have different effects, the loop is also checked under two bounds: once with only the effects that all open selections have in common, and once with all effects that they can have. A selection that is the same under both is settled. Selections that stay open depend on themselves and are LOOP02, each related to the call that caused it. A stable answer that a left-to-right pass happens to find does not count, because another order would give another program. ([overload selection](../../../docs/language/OVERLOADS.md))
- **Static inputs.** An array extent or a static value argument requests evaluation. A named immutable initializer supplies one answer for all reads. The check of the place still sees a move or a join that ended the value (LOCAL01). Typing keeps optional scalar facts for indices and shifts. Only a required evaluation can run a function to obtain a static input. A [class constant](../../../docs/handbook/compile-time/constants.md) that depends on static class parameters supplies one value per closed class application. The compiler resolves it before comparing closed signatures or laying out fields.
- **Type errors** put `Faulty` in the typed tree. A body with a `Faulty` node is not lowered. Other bodies continue.
- **Constants on demand.** `comptime(...)` inside a body is a `Fragment`: the typed expression with the known values and earlier arrows it uses, as a body of its own. It never needs the function around it. `program` lowers, verifies and evaluates it in a private group, and `lowering` finds the closed answer in the table of requests. Module constants are fragments too. ([Evaluation](../../../docs/language/GENERICS.md#mandatory-evaluation))
- **Order instead of pausing.** The driver sorts bodies and module constants by the references that `names` already knows, callees and constants first, recursive groups together. Most requests are answered before they are asked. The rest (closed instances) are nested calls. Each request has a state for inference and one for evaluation, so that CONST01 and CONST02 stay distinct. Their nesting is limited by the instance and depth limits. There is no resumable half-checked body.
- **Inferred results**. The header of a function without a written result is formed without it, and the result is open. The driver asks for it like for the type of a constant: the body is checked once by the ordinary `typing`, the union of its returns completes the header, and only then the bodies that need it are checked. If a check meets an open result that the driver did not foresee, it is dropped and starts again after the result is there. A circle needs a written result. `signatures` never checks a body. ([Inferred results](#4-typing))
- **Shapes**. A record type is a row with its fields in the order of their names. One function in `signatures` says whether a type has a public field with a name and a type, and where. `has`, bounds by shape, a field that all members of a union have, and the instances ask it. No program looks at names of fields while it runs.
- **Generic requests.** In a template a request with open types stays in the core body as a call with an open target and is answered in each instance. A calculation needed by a type has an opaque identity in the template. Close it once in the application before forming dependent keys, testing bounds or choosing storage. Instances are keyed by declaration, owning type and all ordered arguments, including static values. A target receives only closed values. See [static values](../../../docs/language/GENERICS.md#static-values-and-shapes) and [mandatory evaluation](../../../docs/language/GENERICS.md#mandatory-evaluation).

### Precision of decimal literals

The [literal reader](../src/types/domains/literals.ts) retains 800 significant decimal digits
and whether any discarded digit is nonzero. Even a binary64 midpoint in the smallest binade
has a numerator of at most 54 bits and a denominator of at most 2 to the power 1075.
Multiplying the numerator by at most 5 to the power 1075 gives at most 768 significant
decimal digits. The retained digits distinguish the midpoint for all four formats.
The extra bit distinguishes an exact tie from a value just above it. Beyond a decimal
scale of 1200 in either direction a nonzero retained magnitude overflows or rounds to zero.

## 5. Core program

A body is a tree of blocks holding flat operations. An `Operand` reads a place or a constant. A `Taken` supplies a prepared temporary or a constant. For example, `combine(first, await second())` can borrow first into t0, call second into t1, await t1 into t2 and call combine with t0 and t2. The usual suspension rules apply to the loan in t0.

A [place](lld/core/storage/place.ts) names storage by a root and a path. For example, a loan of a field keeps both the way to that field and the access it requires.

The [definition of the checked program](lld/program/rows/program.ts) names the published rows. The [operation definitions](lld/core/operations) give the fields of each operation. The checker determines order and ways out. Intermediate forms used for generic proofs and compile-time work stop before publication.

**Releases.** For each way out the checker lists what ends, in what order and where execution goes next. End the last temporary first, then work back through the declarations from the last to the first, even after reassignment. For an unfinished object end only the fields already filled, last filled first.

Record logical occupancy even when there is no observable hook. Keep the condition for a partial obligation, the operations that change it and the order marker for incompatible field orders. Each platform reclaims its own storage and may omit only work without observable effect.

**A field of several members**. A place can go through a union to a field that all members have, although its position differs between them: one step with a position for each member. In a template the step has only the name and the type of the field, and an instance fills in the positions. So a template with a bound by shape is checked once, and a target decides whether it needs a branch. ([Shapes](../../../docs/handbook/types/records.md))

**Union arms.** Taking the value of the selected arm empties the union. Record separately any construction or conversion needed for the result. Substituting the actual types can leave just one possible arm.

**Pending exits.** Each running `finally` remembers why the body was leaving, what it was carrying and where it was going. An error caught inside that `finally` leaves the exit intact. If a new exit replaces it, end only the value that can no longer be delivered, as soon as it is lost. Closing skips the handlers around the wait or yield even when cleanup fails.

**Arguments.** Prepare arguments in order. Until `Call` takes them, the caller remains responsible for its temporaries and ends them on failure. At the call the callee takes the owned inputs. An implicitly copied reading input is lent from its temporary. An input named by an origin of the result is lent from its own place ([Ownership](../../../docs/language/OWNERSHIP.md#inputs-that-are-copied)).

The [operation rules](lld/core/operations) define the possible outcomes. Verification applies them with the selected call effects and publishes `Verified.fails` for the operation. A later cleanup failure has its own departure. Every operation has an `Origin` with its syntax node and role for diagnostics.

The [block tree](lld/program/rows/outline.ts) determines execution order. The shared walker (`core/bodies/walk`) identifies structured control and its children, including the exhaustion block of `Advance`. All consumers follow that order. A target can express every body without an unstructured jump.

**Values of many elements.** `T[N]` is a value with its elements in place. `T[]` is one owner of one block. `Slice<T>` is no value but a place of many elements, lent from one of the two. `Map` and `Set` are classes of a library. ([Arrays](../../../docs/handbook/collections/arrays.md), [text and maps](../../../docs/handbook/basics/strings.md))

A loan says two things that can differ: what it may **reach**, and what it **excludes** while it lives.

| Loan of | Reaches | Excludes in the source |
| --- | --- | --- |
| a field, an element with a known index | this place | this place |
| an element with an index that is not known | this element | all elements |
| a part of an array or a list | the elements of the part, never the part as a whole | all elements, and every change of the count |
| one half of a checked split | the elements of the half | the same, except for the other half of the same split |
| the value of an entry in a map | this value | the whole map |
| the source of a loop, for reading | - | every change of the source, on every way until the loop is left, also if the item is not used |

So with `let v: mut<int32> = m["a"]`, the statement `m["b"] = 2` is refused while `v` is in use, and `v = 3` is allowed. A loan that is made from another loan keeps what that one excludes, as long as it lives itself. If `p` is lent from the field `v.count`, and `v` from the entry `m["a"]`, the whole map stays excluded while `p` is in use. The exception for the two halves of a split is kept in the same way.

An element or entry is a step of a place. A slice operation lends a part, and a successful `Split` relates the two resulting loans to that particular split. Verify tracks reach and exclusion through these operations and their projected places. It never decides access by a type name. `Pin` allows changes inside its place, so it cannot protect a loop source by itself.

**Iteration.** Lowering uses one Loop. Use Advance for built-in sources
and ordinary checked calls for a [borrowed cursor](lld/typing/collections/cursor.ts).
Preserve the source backing and the order of item, cursor and source ends.

| Source | Request | Item |
| --- | --- | --- |
| Array, list, slice | `Element` supplies a position below the extent fixed at entry. | Read loan of the element |
| A class with a cursor, such as a map or a set | A checked call of its `next` | What the cursor lends, such as a record with loans of key and value |
| Text | `Scalar` advances by one Unicode scalar. | Owned `char` |
| Sequence or asynchronous sequence | `Produce` requests the next item and can fail. An asynchronous request can also suspend. | An owned value, possibly null |

The position of the current element or entry remains valid through cleanup of the round, independently of native cursor progress. After a produced item, `continue` ends the item and requests the next one. Leaving the loop early ends the item and closes the producer once. Exhaustion and failure consume the producer. See [iteration and delegation](../../../docs/handbook/concurrency/async-sequences.md).

The loan of an item ends before the loop goes on. The cursor belongs to the loop. A loop over what the function owns can wait inside: the loans of its source and its item are places in the frame, and are made again after a suspension ([waiting loops](../../../docs/handbook/concurrency/async-sequences.md)).

Core has no sugar: `for`, `while`, `??`, `&&`, compound assignment, constructors and field initialization are finished in lowering. A new language feature normally adds syntax, one typing file and one lowering file.

## 6. Verification

Verification checks every reachable use, transfer, suspension and way out against the promises of section 1. It supplies the checked facts and destinations of the core program. A checker may share work only when the shared answer covers each arrival. In `try { return make(); } finally { work(); }` the result remains owned until delivery or disposal. The [verification design](lld/verify) assigns these checks to modules.

| Owner | Decides | Codes |
| --- | --- | --- |
| `verify/checks/ownership`, a rule | ready, empty, holes, constructor fields | LOCAL01, MOVE02, FIELD01, FIELD03, FIELD05 |
| `verify/checks/loans`, a rule, with `verify/releases/retention` and `verify/obligations/blame` | overlapping access while a borrow is live; what a result or a stored view may refer to | LOAN02, ACCESS03, ORIGIN02, SUSPEND03 |
| `verify/releases/suspension`, a rule | what may live across await and yield, and what a sequence or a task may do while it is closed | SUSPEND03, CLOSE01 |
| `verify/releases/release` | the final decision for each Release, and values that must be finished at a way out | FINISH02, MOVE02 |
| `verify/obligations/unfinished`, `verify/releases/handover` | values that are put where nobody can finish them; hooks that hand their receiver on | FINISH02, FINISH03, ARROW02, DROP03 |
| `verify/obligations/threads` | what may cross threads | SEND01 |
| `program/templates/groups` | whether a cleanup method lets an error out, after the effects of all functions are known | DROP03 |

`typing` and `signatures` report the codes of these groups that need only one expression or one header, such as LOAN01, ACCESS01, CAP01 or ORIGIN01.

The [diagnostic catalog](lld/diagnostics/codes.ts) assigns the codes. Facts that need called functions (can fail, replaces its receiver, keeps an input, thread bound) are `effects`: one summary per function, fixed point per recursive group.

**Suspension.** At each wait or yield record what the body still needs, which places hold values, what they refer to and which must stay in place. Include unfinished exits, cleanup and thread requirements. Show where the body can resume and where it can close.

**Closures.** Record read loan, changing loan, owned copy or owned transfer for each capture. The last two both give the environment ownership.

**Generics.** A template is verified once with symbolic types. `instances` substitutes types and selected targets in the verified core body and normalizes it, including unions whose arms become equal. Every closed instance runs all the verifier rules with its own storage, hooks, origins, effects and release duties. This keeps one verification path even when the arms stay distinct. A definition without binders is already closed and is verified once.

Calls are never selected again. An instance cannot excuse an error of its template.

## 7. Evaluation

An interpreter over verified closed core bodies, with its own frame stack, not the stack of the host. Regions, moves and releases are the same operations a backend sees, so there is no second description of control, cleanup or order. Steps, frames and bytes are charged per operation. If an error escapes, the interpreter gives its message and origin to the caller. The finding identifies the request that failed, starting with the selecting call when the request belongs to one application.

## 8. The program that backends read

`Program`: modules, declarations, types, constants, admitted closed bodies with ordered actions, live backing, guarded cleanup and exact destinations in stable order, external requirements. All as the unions above, read only. Program supplies the closed call contract of each interface slot, including slots without a local implementation. The exact types are in the [low-level design of core and Program](lld/program/rows/program.ts). The [optional placement view](lld/program/reads/late-reads.ts) gives independent permissions to evaluate at a use and to read the original place. A writer can still retain a temporary for native reasons.

`Program` lends [rows and layouts](#5-core-program)
to the backend. A [`Kind`](lld/types/domains/domains.ts) is
a position in the shared type vocabulary. A backend can copy a position
and consult the vocabulary without copying a row.

The shared compiler binds [attributes](../../../docs/handbook/compile-time/attributes.md) once. `Program.attributes` gives each target the subject, declaration identity and constant arguments. The target must implement the request or report why it cannot at the marker. A target uses [`Bound.check(test)`](lld/core/operations/compute.ts) for each bound. Only emission takes the build's test mode. Verification and compile-time evaluation keep the same obligations.

[Call conditions](../../../docs/language/BOUNDARIES.md) belong to the selected operation, including a checked body or an interface method. They do not turn a checked body into a foreign function. [Vectors](../../../libs/packages/simd/design/LLD.md) and [storage and addresses](../../../libs/packages/memory/design/LLD.md) use ordinary library declarations and target implementations. The [editor declarations](../../../cli/command/design/21-command.md#editor-declarations) are a packaging output. Only Tsonic sources and facts enter the checker.

An operation’s `Origin` names its syntax node and role. The body containing the operation identifies the instance or closure. `Program.site` maps the origin to a source location. Several instances can share one syntax node, so a syntax node alone cannot identify a closed operation.

## 9. Backends

Each backend has its own repository and native executable. The public
[`tsonic` script](../../../cli/command/design/21-command.md#12-installation-with-npm) starts the selected
compiler, or the configured compilers in project order. The [compiler build](../../../docs/guide/rebuild.md)
is independent of the language of the generated files. All use the same frontend and [command](../../../cli/command/design/21-command.md). The backend reads [`Program`](lld/program/rows/program.ts) and uses the general data structures of `base`. Decisions that are the same on every target belong to the shared compiler.

All four native commands use the [same input and output rules](../../../cli/command/design/21-command.md#7-writing-the-output).
The [release](../../../cli/command/design/21-command.md#release-archives) contains 26 packages across the two hosts.
A library records its selected export names. Targets that generate types
use the [shared names](lld/program/rows/demand.ts)
for native callers.

The [JavaScript design](https://github.com/tsoniclang/tsonic/blob/main/compilers/js/design/lld/01-output.md#1-directory-structure) defines the reference structure. Each target lists its own files. The table gives the import order. A folder can import from earlier folders. The structure tests check this order.

| Folder | Owns |
| --- | --- |
| tree | expressions, statements or instructions of the target as data |
| runtime | platform helpers used by the program |
| printer | rendering the tree in the format of the target |
| layout | representation of values, places and captures |
| selection | entries, reachability, names and links to external declarations |
| emit | operations of the checked program to nodes of the target tree |
| project | order of the steps, files, manifest and launcher |

**Execution order.** The project selects entries and finds what they reach. On [JavaScript](https://github.com/tsoniclang/tsonic/blob/main/compilers/js/design/HLD.md), linking needs the shapes of values, so layout precedes linking. On [Mojo](https://github.com/tsoniclang/tsonic/blob/main/compilers/mojo/design/HLD.md), layout needs to know which external calls take the loop. On [C#](https://github.com/tsoniclang/tsonic/blob/main/compilers/csharp/design/HLD.md), layout needs assembly identities and calling conventions. Mojo and C# therefore link first. On [Rust](https://github.com/tsoniclang/tsonic/blob/main/compilers/rust/design/HLD.md), layout is independent of links. Both stages can refuse the program, so link first to report a binding failure before a layout error. Each target then emits its tree and prints it. The target designs give their implementation status.

**Ownership.** Shared supplies legal transfers, backing, residual duties and the exact continuation for each outcome. A backend chooses storage and control syntax. It can decline optional reuse but cannot supply missing semantic decisions.

**Libraries.** Beside `src`, a backend has a folder `libraries`. It finds installed libraries of its platform and describes them for the checker. Neither folder imports the other. The [JavaScript reader](https://github.com/tsoniclang/tsonic/blob/main/compilers/js/design/lld/06-libraries.md) reads declarations with the TypeScript compiler without running a library. Our [`node:` and `js:` packages](../../../docs/handbook/libraries/modules.md) are installed like every other library.

The target owns the forms of platform names, the location and description of a platform library, the representation of values and the form of calls. The shared compiler decides whether a program is correct, what a relative import means and which installed Tsonic package covers a name. Neither `compilers/shared/src` nor `cli/command/src` makes a decision by target name.

## 10. Rules for the code

1. One concept per file, named after it. One feature per file in typing and lowering, one rule per file in verify. A file has at most 1,050 lines, and preferably no more than 500. This holds for the sources, the tests, the scripts and the files of cases, but not for other data. `test/architecture` checks it. A file that becomes longer has a second subject: that one gets a file of its own, and no file is cut by its number of lines.
   Each folder has one subject and at most 20 units directly in it, preferably at most 15. A file and companions of the same name such as `x.ts`, `x.mjs` and `x.out` form one unit. Subfolders do not count. A library may have one public entry file per module name. Structure tests list these files by public module name and exclude them from the folder count. Count all implementation units as usual. Divide by subject. Three or more names beginning with the same word take that word as their folder and omit it in the file names. Neither an alphabetic range, a number nor a date identifies a subject. The names `internal`, `misc`, `common` and `helpers` do not identify one either. Only the runner and test tools may use `support`. Tests follow the modules they exercise and none lies directly in `test/`. Avoid a folder for one file unless an import or package requires its name. Normally the path has at most four folders below `src` or `test`.
   Public library modules keep their import names.
2. Functions up to 120 lines and 5 inputs. Only the functions of `index.ts` may have up to 8, because their callers can pass only texts, numbers and truth values. Inputs that belong together become a class with a purpose. No class that collects "everything".
3. No mode flags that change what a function does. Different work is a different type or function.
4. If a type can exclude a state, no runtime check for it. An internal `throw` needs a reason that the type system cannot express.
5. Generic code where the same algorithm serves several types (Arena, Table, drivers). Interfaces where several implementations exist (Rule, Merge). Nowhere else.
6. Recursion over trees is allowed. Written nesting has a limit that the parser enforces; the limit is the same in every compiler, because each has to accept the same programs. It is the highest value that is safe on Node and on a 1 MB native stack, and it has a test. Lists, modules, forwarding chains, instances and evaluation do not use the host stack. There is one exception: a chain of local constants that a question reads goes one call deep for each constant ([evaluation](../../../docs/language/GENERICS.md#mandatory-evaluation)). Long left-hand chains (`a + b + c`, `a.b.c`) are walked by one shared spine loop.
7. Use only portable language features in the compiler.
8. Comments say why. Names are whole words.

For example, [coalescing](../src/lowering/expressions/coalesce.ts) keeps the decision to retain a read loan in `retained`. The operation that moves a present value and widens it belongs to `takePresent`.

## 11. Proof

Exercise every operation outcome, including an empty action and an absent required answer. Test paired legal and illegal inputs and compare order, ownership and destination traces against independent expectations. Corrupt a candidate state and an emitted destination separately to show that each boundary is checked.

[The shared test plan](../../../tests/TESTING.md) defines the shared cases and whole projects. Each has one expectation derived from the current language. An earlier compiler can build the first generation but has no authority over the result of a case.

1. Check every program in the shared and target suites against its independent expectation. Preserve acceptance, diagnostics and their positions, resource limits, calls, failures and effects. A difference requires a correction to the program, its expectation or the implementation under the owning rule.
2. Compare the cases, recorded projects, handbook and compiler itself. Tsumo’s own tests build it and compare every generated site file with Hugo’s output.
3. Every rule of the language has an owner and a case.
4. Generations 1, 2 and 3 of the self build are identical. Generation 0, which the released compiler makes, can differ ([self build](../../../docs/guide/rebuild.md)).
5. Time and memory of a build are measured and acceptable. Work that nobody needs is removed. The design is not changed for speed: no second path, no special case, and no copy of data without a clear owner.
6. The architecture test passes: order of the folders, no cycles, size and inputs of functions, no strings or numbers as kinds, no import, local or private member without a use.
7. Specification, guides, READMEs and examples describe this structure. A rule stands on one page of `docs/language`, and other pages and repositories refer to it. A test checks the links.
8. Everything about libraries and targets is tested with an invented target and invented libraries, without a backend. So a rule for one library or one target cannot hide in the frontend. One of these cases has an installed library that [imports another one](../test/cases/corpus/modules/projects/modules.json), in another version than the program does.
9. The forms of arrays, lists, slices, text and maps are [measured against a program written by hand](#cost-on-each-target) for the platform. This includes a loop over a map from which most entries were removed.
10. Repeat the library builds and suites on every target with renamed packages and prefixes, using the same unmodified compilers and tools. Require the same results and refusals.

### Cost on each target

Pair each measured [common function](../../../tests/cost) with a handwritten equivalent on the same
platform. Match inputs, checks and results. Exclude warmup calls. Divide the best of 15 generated
times by the best of 15 handwritten times. The default limit is 1.1. A higher limit through 1.5
needs a written reason with the target measurement. Above 1.5 record a decision explaining the
extra work. No limit may exceed 3.0. Exceeding the chosen limit is a defect.

Each tick takes one scheduling turn without failure, reentry or a thread requirement. For 100,000
inputs check both the sum and the turn counts for `asyncReady`, `asyncWaiting` and `bodyWaiting`
against 0, 98 and 65 respectively. Measure all three on Rust and Mojo without a timing limit.
Also compare delegation, recursive traversal, passing an owned sequence, taking a stored sequence
and stopping the first of two traversals early. Close the first and exhaust a new sequence.

On JavaScript, reading JSON has a limit of 3.0 because the reader must detect duplicate names
and check the original spelling of integers. CPU vectors have no time limit on JavaScript because
Node has no native instructions for this API. Check every result. GPU kernels have separate measures.

### Verification cost

Test independent conditional moves and independent view changes at 5, 10, 20, 40, 80 and 160 places.
Each positive control must pass. On the same idle host and Node version alternate seven fresh
reference runs with seven fresh candidate runs per family and size. At each point the median
time in `checkSource` must stay within 1.25 times the reference median plus 20 ms.
Count final occupancy and right facts by place. Unrelated places need no pair facts.
For nested waiting transfers and partly constructed objects, separately record summary edges,
flags, actions and native code size. Swap two backing roots across branches with simultaneous
mutable arguments. Accept distinct roots and reject a duplicated root.

### Moving an operation to a library

Before retiring a built-in path compare every moved class against it on every supported target.
Cover Rc clone and end, lock and unlock, map fill, find and walk, text search, position step
and atomic access. Use short and long text keys and integer keys on JavaScript. Distinguish
local from atomic counts on Rust. Each writer needs its own baseline.

Measure baseline against itself on the same host to establish noise. Alternate baseline and
candidate order, keep raw paired samples and report both medians, spread and the ratio of
candidate to baseline per operation and target. Repeat inconclusive pairs in longer batches.
Above 1.10 require an explanation and agreement from both implementation and architecture
reviewers. Measure allocations on each side for one Rc, one Arc, one Mutex and a Map with
1000 distinct entries. Count lock and unlock separately from construction. Missing or
incomparable evidence, unresolved repeatable slowdowns, unexplained growth and extra
asymptotic work block that move. No other pair can compensate for it.

### Final review

Record the exact commits, what was read fully, sampled or left unread, and all deviations.
For each rule link the language contract, its implementation owner, the published answer or
absence, positive and negative cases and required cost evidence. Assess correctness,
conformance, simplicity and drift separately. Require independent sign-off on the HLD and
LLD and on coverage in both directions between the LLD and implementation at the final
revision of the pull request. Any unresolved difference blocks certification.
