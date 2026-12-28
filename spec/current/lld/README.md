# Low-level design

The [high-level design](../HLD.md) says what the compiler consists of. These files describe the shared compiler. The JavaScript, Mojo, C# and Rust backends each have a separate design in their target repository. A file is written before the code of its part.

See [target coverage](../../../docs/handbook/reference/targets.md#which-features-can-i-use) for supported features and provider requirements.

## Reading order

| Part | What it owns | Start here |
|---|---|---|
| A. Contract | Review the eight promises, ordered steps, lifetime rules, ways out, checked facts and boundary together. A missing required answer stops delivery. | [Promises](../HLD.md), [operations](program/checked-program.md), [lifetime rules](details/03-loans.md), [ways out](program/checked-program.md#5-control-releases-and-failure), [program](program/checked-program.md#7-declarations-values-and-entry-points), [target queries](24-native-targets.md) |
| B. Language | Explain each feature in terms of A. A loan in a feature follows the same numbered rule as any other loan. | 2–6, 8–9, 15, 17–20, 22–23, 25 and 27–30. Numeric bounds belong to 5. |
| C. Inside | Choose how to obtain and check the answers. Preserve all behavior, including diagnostics and limits. | 1, [checker](details/03-checker.md), 7. The implementation sections of a feature stay beside their rule. |
| D. Surroundings | Supply modules and descriptions, run builds and test the contracts. | 10–14, 16 and 21, including the case format and description examples. |

A promise or an answer read by another stage belongs to the contract even when it is used in a feature chapter. The search, cache and layout of an index do not. A change to how the checker works must still pass the same examples. Use the chapter numbers below for references.

## Chapter index

| Part | Contents | File |
| ---: | --- | --- |
| 0 | core and `Program` | [The checked program](program/checked-program.md) · [Interface for the four writers](program/writers.md) · [Implementation and views][Implementation and views](program/construction-and-queries.md) · [Verifying cleanup](program/releases.md) |
| 1 | base, source, diagnostics, syntax, names, types, signatures | [01-source-to-signatures.md](01-source-to-signatures.md) · [128-bit integers and packed storage](details/01-wide-and-packed.md) |
| 2 | functions, numbers, strings, locals, branches, loops | [02-functions.md](02-functions.md) |
| 3 | classes, moves, copies, borrows, origins, releases | [03-ownership.md](03-ownership.md) · [checker method](details/03-checker.md) · [loans](details/03-loans.md) |
| 4 | unions, narrowing, coalescing, fixed arrays | [04-unions.md](04-unions.md) |
| 5 | generics, interfaces, instances, overloads, operators | [05-generics.md](05-generics.md) · [numeric bounds](details/05-numeric-bounds.md) |
| 6 | closures, retention | [06-closures.md](06-closures.md) |
| 7 | constants and compile-time evaluation | [07-evaluation.md](07-evaluation.md), [Machine operations](details/machine-evaluation.md) |
| 8 | failure, protected regions, finish | [08-failure.md](08-failure.md) |
| 9 | tasks, sequences, suspension, thread transfer, external modules | [09-concurrency.md](09-concurrency.md) |
| 10 | the compiler compiles itself | [Shared build order](details/shared-build.md) · [10-self-build.md](10-self-build.md) |
| 11 | what a caller of the compiler uses: project, result | [11-interface.md](11-interface.md) |
| 12 | programs with their expected outcome, for every compiler | [Package gates](details/package-gates.md) · [12-cases.md](12-cases.md) · [case format](details/12-case-format.md) |
| 13 | modules, files of a target, libraries, building | [13-modules.md](13-modules.md) |
| 14 | what a target tells the checker about a library | [14-descriptions.md](14-descriptions.md) · [description examples](details/14-examples.md) |
| 15 | loops over values, async methods and generators, the text of an error, unknown values | [15-iteration-and-async.md](15-iteration-and-async.md) |
| 16 | our libraries, ambient modules | [16-our-libraries.md](16-our-libraries.md) · [Package surface and files](details/library-surface.md) · [Library results](details/library-results.md) · [proposed author tool](details/16-bridge.md) |
| 17 | arrays, lists and slices | [17-arrays.md](17-arrays.md) |
| 18 | text, maps and sets | [18-text-and-maps.md](18-text-and-maps.md) |
| 19 | regular expressions | [19-regular-expressions.md](19-regular-expressions.md) |
| 20 | records, shapes, `switch`, destructuring, inferred results | [20-records-and-patterns.md](20-records-and-patterns.md) |
| 21 | the command line | [21-command.md](21-command.md) |
| 22 | code as data: `ast`, its classes, where they can be | [22-ast.md](22-ast.md) |
| 23 | code from a text: `code`, rounds, made functions | [23-code.md](23-code.md) |
| 24 | what a native target gets: answers about a program | [24-native-targets.md](24-native-targets.md) |
| 25 | kernels and device instances | [25-kernels.md](25-kernels.md) |
| 26 | public abilities, names, profile and slash binding | [26-public-contracts.md](26-public-contracts.md) |
| 27 | declaration and member attributes | [27-attributes.md](target-access/27-attributes.md) |
| 28 | one access without a bounds check | [28-access.md](target-access/28-access.md) |
| 29 | vectors on the processor | [29-simd.md](target-access/29-simd.md) |
| 30 | storage and addresses | [30-memory.md](target-access/30-memory.md) |
| | JavaScript tree, printer, runtime, project | [JavaScript part 1](https://github.com/tsoniclang/tsonic-js/blob/main/docs/design/lld/01-output.md) |
| | reading npm packages | [JavaScript part 6](https://github.com/tsoniclang/tsonic-js/blob/main/docs/design/lld/06-libraries.md) |

The [JavaScript](https://github.com/tsoniclang/tsonic-js/blob/main/docs/design/HLD.md) and [Mojo](https://github.com/tsoniclang/tsonic-mojo/blob/main/docs/design/HLD.md) designs describe the scope of their implementations.
The [C#](https://github.com/tsoniclang/tsonic-csharp/blob/main/docs/design/coverage.md) and [Rust](https://github.com/tsoniclang/tsonic-rust/blob/main/docs/design/coverage.md) tables map the same rules to backends in their respective design documents.

## Compiler modules

The [layers](../HLD.md#2-folders-of-tsonicsrc) fix the direction of imports. Each row below names one module. Within a layer, a file may import a file of its own module. Within one layer the column **May import** lists the other modules a module can use. Earlier layers follow the high-level order. In either case only public files may be used across a module boundary, including type imports and re-exports. Both the file graph and the module graph are acyclic. The more specific order of signatures in part 1 also holds.

Paths in the first column are relative to `src`. The two file columns give basenames without `.ts` in that folder. The entry module `.` contains only `src/index.ts`. A dash means an empty set. Each allowed import names the module relative to the layer. The platform supplies its host declarations as described in part 1. Those declarations have no files in `src`. Public here means available to another compiler module or the target. Only the entry functions form the host interface. Tests may inspect the module they exercise. The last column names the test folder relative to `test`.

The parts give the owner of each file in a row beginning with its path below `src`, without the extension. The tests compare the module map, file tables, imports and source tree in both directions.

| Folder | Owns | May import | Public files | Private files | Parts | Tests |
| --- | --- | --- | --- | --- | --- | --- |
| platform | Supplies the portable host vocabulary and the catalog used at bootstrap | — | bits catalog text vocabulary | — | 01 10 | platform |
| platform/self | Compiler implementations compiled by the current compiler in a self-build | — | — | strings units8 units16 ieee format wide | 10 | platform |
| base/identity | Allocates and indexes typed identities and their sets | — | arena bit-index id list pair-index sets table uint32-vector | — | 01 | model |
| base/order | Orders graphs and work lists, detects cycles and tracks ranges | identity | circles graph order range stack | — | 01 | model |
| base/text | Counts and compares text, digits, offsets and scalar rows | identity | digits scalar-rows text-index text-order units | — | 01 | types |
| patterns | Recognizes regular expression syntax and validates Unicode properties | — | characters flags pattern reader | name-rows properties property-names | 10 | syntax |
| source | Owns source locations, input facts and project limits | — | catalog conditions cursor external facts items limits position project span | — | 01 14 | project |
| diagnostics | Admits and orders findings, their source evidence and resource refusals | — | admission charge codes counter detail diagnostics dimensions finding input location made refusal reports withheld | — | 01 23 | public |
| syntax/tokens | Reads characters into tokens with their exact spelling and roles | — | assignment declaration-roles labels leaves modifier operation-roles operators scan terminals | escapes numbers punctuation token | 01 02 | syntax |
| syntax/nodes | Defines the shapes of syntax and their child and operand edges | tokens | children declaration expression node parts pattern production statement type-syntax | — | 01 19 20 | syntax |
| syntax/events | Records parser events and resolves their boundaries into a source tree | nodes tokens | builder declaration-data events file file-tree statement-data type-data | — | 01 | syntax |
| syntax/grammar | Decides which production may begin at a token and how far it extends | events nodes tokens | grammar lookahead modules pattern-names precedence skim switches types | left-out | 01 19 20 | syntax |
| syntax/tree | Retrieves complete syntax and source ranges from the stored tree | events grammar nodes tokens | expression-data tree | — | 01 | syntax |
| syntax/expressions | Parses the operand structure of expressions and patterns | events grammar nodes tokens tree | destructuring expressions operands | records | 01 20 | syntax |
| syntax/declarations | Parses complete units of code in a declaration or a statement | events expressions grammar nodes tokens | computed declarations | members statements | 01 23 | syntax |
| names/declarations | Defines which names can be introduced and what each one denotes | — | ast-source captures core declaration destructuring fields language outline standard symbol | — | 01 10 13 20 | architecture |
| names/bindings | Assigns each newly introduced name to a scope and its enclosing declaration | declarations | ambient arguments closure heads inputs locals members quoted selectors | — | 01 13 22 | binding |
| names/modules | Resolves paths, components, exports and namespaces between modules | bindings declarations | ambient-names discovery links namespaces paths relative resolution stars | components | 01 13 | binding |
| names/resolution | Resolves occurrences and orders type names, including generated code | bindings declarations modules | computed scopes type-order | class-constants resolve-names | 01 13 23 | binding |
| types/domains | Defines the permitted operations and exact arithmetic of each scalar domain | — | arithmetic domains integers literals numbers operators steps value | — | 01 20 | types |
| types/rows | Defines how a type and the inputs it refers to are represented | domains | carrier described environments origins records sequences type-names type-rows unions | — | 01 20 22 | types |
| types/builtins | Determines the signature and possible failure of an operation on a type | domains rows | faults open-numbers operations orders | — | 01 08 | types |
| types/formation | Checks bounds and interns closed and open types including quotations | builtins domains rows | bounds formation quotations static | — | 01 22 | types |
| types/relations | Determines how a type changes or compares under a supplied binding | builtins domains formation rows | keys origin-projection patterns relations requirements substitution type-text | — | 01 | types |
| signatures/inputs | Determines which values and loans a declaration accepts | — | atomic bounded categories external inputs kinds loan-contents numeric-bounds origin-paths origins runtime static supply type-syntax | — | 01 09 14 | signatures |
| signatures/types | Resolves the declared types needed before a signature can be published | inputs | annotations ast-types capabilities publication results storage threads | computed named-types ranges requests | 01 20 22 23 | signatures |
| signatures/contracts | Completes the callable contract of each declaration | inputs types | applications completed contracts defaults interfaces overloads scalar-calls | — | 01 | signatures |
| signatures/relations | Checks a completed signature against the guarantees of its declaration or counterpart | contracts inputs types | constructor-bounds counterpart crossing declared-text form growth places portable provided providers releases shape-bounds shapes | — | 01 08 10 13 14 20 | signatures |
| signatures/descriptions | Determines the order and callback obligations of foreign descriptions | contracts inputs relations types | callbacks described | described-order | 14 22 | signatures |
| signatures/headers | Drives header collection and provides specialized signatures | contracts descriptions inputs relations types | headers specialize | applied | 01 05 14 | signatures |
| flow | Propagates path facts through branches, regions and joins | — | deltas facts paths regions routes seeds | — | 02 03 08 | verify |
| typing/rows | Defines the typed representation of one body before lowering | — | body bounds expressions field-rows known locals offers returned statements targets | paths | 02 04 05 07 20 | program/typing |
| typing/context | Owns the current assumptions and reversible changes while checking a body | rows | attempt context dependencies narrowing requests trials | — | 02 04 05 07 | program/typing |
| typing/places | Establishes valid storage and transfer of a value and marks its source | context rows | findings installation missing pattern-sources places shared-fields transfers | return-places | 02 03 20 | program/ownership |
| typing/inputs | Binds input slots and resolves receiver and static arguments before selecting a function | context rows | callee construction static | — | 03 05 | program/typing |
| typing/values | Determines how a scalar value fits the expected type or operator | context inputs places rows | conversions literals operators patterns peers quotations slices | — | 02 04 05 22 | program/typing |
| typing/branches | Determines what survives each way out of a statement | context places rows | endings errors exits guards joining releases | — | 02 05 08 10 | program/typing |
| typing/closures | Checks arrow parameters, callable values and captured inputs | context inputs places rows | arrows callables captures | enclosing | 06 | program/ownership |
| typing/inference | Solves argument equations and compares overloads and interface requirements | closures context inputs places rows values | alternatives claims inference interfaces overloads | equations unions | 05 | program/typing |
| typing/resources | Determines which resources and inputs can remain live across suspension | closures context inference inputs places rows values | resources suspension unknowns | orders | 03 09 10 | program/typing |
| typing/collections | Determines the type and access of each constituent of an aggregate | branches closures context inference inputs places resources rows values | arrays brackets indexed introductions members record-parts spread | — | 03 04 05 10 20 | program/typing |
| typing/calls | Selects the applicable function and fixes the types and effects of its arguments | branches closures collections context inference inputs places resources rows values | application calls effects externals quoting waiting | arrow-results candidates omissions scalar-externals scalar-inputs scalars solutions | 02 04 05 09 14 20 22 | program/typing |
| typing/choices | Determines the expected type and facts at each operand of a choice | branches calls context inference inputs places resources rows values | coalesce conditions operands | — | 02 04 | program/typing |
| typing/expressions | Schedules the checking of a complete expression and its subexpressions | branches calls choices closures collections context inference inputs places resources rows values | computed spine | calling records stack tasks | 02 04 20 23 | program/typing |
| typing/patterns | Projects pattern steps into elements, fields, split values and bindings | branches choices closures collections context expressions inputs places resources rows values | bindings steps | elements records splits | 17 20 | program/typing |
| typing/statements | Applies the rules of a statement and determines its effects on the next one | branches calls choices closures collections context expressions inference inputs patterns places resources rows values | assignment failure iteration pattern-assignments switches | updates value-cases | 02 05 08 20 | program/typing |
| typing/bodies | Drives checking of a whole body and publishes its result | branches choices closures context expressions inference inputs patterns places resources rows statements | check forwarding fragment | compiling handlers settling | 02 07 08 14 22 | program/typing |
| core/storage | Defines the storage and identities referenced by core operations | — | block constant delivery key layout marks origin packed place pool run signature slot | — | 00 01 | program |
| core/operations | Defines the closed union of operations, including control exits and transfers | storage | build call compute control machine operation parts split transfer | — | 00 17 20 | program |
| core/bodies | Builds and traverses the control structure of a verified body | operations storage | body builder edge element-uses fillers function inputs release uses verified walk ways | — | 00 | program |
| lowering/frame | Maintains the state of the body being lowered and emits its initial and exceptional operations | — | construction errors frame required | — | 02 03 07 08 | program |
| lowering/values | Produces the operand or result of a built-in expression | frame | conditions operators values | — | 02 | program/typing |
| lowering/places | Identifies storage and transfers ownership or access to it | frame values | pins places transfers unions | — | 03 04 | program/ownership |
| lowering/calls | Supplies the receiver and arguments in the form required by the selected call | frame values | calls interfaces joining | — | 02 05 | program/typing |
| lowering/expressions | Emits the steps needed to produce a typed expression result | calls frame places values | arrays closures expressions resources suspension | coalesce records tasks | 02 03 04 06 09 20 | program/typing |
| lowering/statements | Turns a typed statement into control edges and storage effects | calls expressions frame places values | lower | assignment failure iteration loops patterns splits | 02 08 17 20 | program/typing |
| verify/state | Defines the facts that a verification step receives and leaves behind | — | arms entries evidence inside makers recording remainder returns scopes state storage subjects supports | — | 02 03 08 | verify |
| verify/effects | Computes the ways a body can finish, escape or wait | state | callers course crossings effects escapes frames outcome rule suppliers waiting | — | 02 06 08 09 | verify |
| verify/places | Determines the storage an access reaches and the loans it can affect | effects state | access chains conditions conflicts demands journal lists origins overlap pins prefixes records splits supply uses | limits | 03 06 17 | verify |
| verify/obligations | Determines which values must remain available or be discharged on a path | effects places state | arrival blame closing fallible holdings installing known parts quiet threads unfinished | — | 03 09 20 | verify |
| verify/releases | Determines how control edges discharge the obligations of a scope | effects obligations places state | handover publish release retention routes standing suspension | changes sections | 03 06 09 | verify |
| verify/checks | Runs the verification rules over a body and commits the resulting facts | effects obligations places releases state | coverage occupancy scan verify ways | continuations departures evidence forward handoffs loans occupants ownership replacements | 02 03 | verify |
| instances | Specializes a verified template and normalizes its closed operations | — | checks keys part question relocate shared-fields substitute template tidy witnesses | active answers kept members normalize numbers orders renumber uses | 05 09 20 | program |
| evaluate/state | Maintains the state and resource consumption of a running evaluation | — | account activity constants frame location machine memory outcome source value | entries flags | 07 | evaluate/client |
| evaluate/operations | Computes an operation result from the values held by the interpreter | state | atomics build compute computed describe interior lists maps parts storage texts transfer | digits letter-rows letters | 07 20 22 23 | evaluate |
| evaluate/control | Determines the next operation and unwinds a completed or failing call | operations state | result run | call control release | 07 | evaluate |
| program/rows | Defines the data of a closed program and how its bodies are addressed | — | attributes body-list boundary demand driver externals function-source intact kernel-checks kernels made operands order outline packed program | — | 00 01 02 09 23 24 25 27 | program/entry |
| program/projection | Interprets a choice in a template under a particular application | rows | answers applications decisions deliveries | — | 05 07 | program |
| program/types | Calculates layouts and type contents used by the closed program | projection rows | contents declarations layouts outside placement public-names type-contents type-text | — | 00 02 03 09 24 | program |
| program/targets | Determines which operations and storage a target must retain | rows targets/control targets/selection types | refusal releasing reliances shared-owners supply | callers suppliers | 09 10 24 | program/ownership |
| program/targets/selection | Select entries and close their demands over checked rows | loans rows types | cycles demand dispatch ends executor failure invocations providers selection storage wait | failures | 10 24 | program/ownership |
| program/targets/control | Projects required work and destinations and proves where frames may live | rows targets/selection | cases exits flags frames ready regions releases stays storage | — | 24 | program/ownership |
| program/reads | Projects slot access, deferred reads, construction runs and list intervals | rows types | chain construction guard nesting pattern text-walks | late-reads presence read-rule slot-access | 00 10 24 | program |
| program/loans | Projects loan positions, referents and dependencies through the closed bodies | projection reads rows types | flow nodes promises sources table | place positions scan | 00 03 | program/ownership |
| program/applications | Reserves each needed instance and resolves its concrete call targets | loans projection rows types | demand entries instantiate pending requirements sites targets translation | — | 02 04 05 | program/entry |
| program/templates | Determines which bodies and inputs have to be ready to check a template | applications projection rows targets | bonds dependencies groups initializers needs remaining requests templates | sources | 02 05 06 07 09 | program |
| program/search | Discovers the bodies and generated functions required by each entry | applications projection rows templates types | activations bodies waiting walk | group-tokens search workers | 02 05 07 09 23 | program |
| program/evaluation | Evaluates required expressions in a private program and attributes each failure to its request | applications projection rows search templates types | constants outcomes prerequisites | evaluation fixed-values fragments private values | 07 13 | program |
| program/assembly | Produces the closed program after all required bodies have been checked | applications evaluation projection rows search templates types | compile native-evidence | arguments attributes bounds device features functions kernels native packed-addresses packed-layouts references requests rounds storage subjects uniformity validation | 01 02 14 23 25 27 | program/entry |
| project | Collects project inputs, descriptions and source requests before checking | — | check input-data project wanted | collection descriptions input places system | 01 02 13 14 | project |
| public | Projects internal results into public interface rows | — | check diagnostic issue limit program wanted | — | 11 | public |
| . | Exposes the entry functions of the compiler to its host | — | index | — | 11 | public |

## Contents of a file

1. Files, with one line each: what the file owns and what it must not do.
2. Data types with their fields.
3. Main functions with inputs and outputs.
4. The language rules that the part decides, with their codes.
5. Tests.
6. Record any intended difference in acceptance, code or position in the comparison tests of part 12, with a link to the rule.

A file does not repeat the high-level design. It stays short enough to be read before a review.

## Changing the design

Work that does not fit the design stops. The design is changed in a commit of its own that gives the reason, and then the code is finished. In a review, code that differs from the design is a defect.
