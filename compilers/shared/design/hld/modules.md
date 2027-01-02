# Module boundaries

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
| base/text | Formats names, counts and compares text, digits, offsets and scalar rows | digits name-style scalar-rows text-index text-order units | types |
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
| types/formation | Checks bounds and interns closed and open types including quotations | bounds equations formation quotations scalar-choices static | types |
| types/relations | Determines how a type changes or compares under a supplied binding | keys matching origin-projection patterns relations requirements substitution type-text | types |
| signatures/inputs | Determines which values and loans a declaration accepts | atomic bounded categories class-contents external inputs kinds loan-contents numeric-bounds origin-paths origins runtime static supply type-syntax | signatures |
| signatures/types | Resolves the declared types needed before a signature can be published | annotations ast-types capabilities premises publication results storage threads | signatures |
| signatures/contracts | Completes the callable contract of each declaration | actuals applications completed contracts defaults interfaces overloads scalar-calls | signatures |
| signatures/relations | Checks a completed signature against the guarantees of its declaration or counterpart | conditions constructor-bounds counterpart crossing declared-text form growth operator-bounds outputs places portable providers reduction releases shape-bounds shapes | signatures |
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
| core/bodies | Builds and traverses the control structure of a verified body | accesses body builder children edge expressions fillers function inputs links release statements structure uses verified walk ways | program |
| lowering/frame | Maintains the state of the body being lowered and emits its initial and exceptional operations | construction errors frame invocation occurrences required | program |
| lowering/values | Produces the operand or result of a built-in expression | conditions operators values | program/typing |
| lowering/places | Identifies storage and transfers ownership or access to it | clones pins places transfers unions | program/ownership |
| lowering/calls | Supplies the receiver and arguments in the form required by the selected call | calls interfaces joining | program/typing |
| lowering/expressions | Emits the steps needed to produce a typed expression result | arrays closures expressions resources suspension | program/typing |
| lowering/statements | Turns a typed statement into control edges and storage effects | lower | program/typing |
| verify/state | Defines the facts that a verification step receives and leaves behind | arms entries evidence inside makers recording remainder returns scopes state storage subjects supports | verify |
| verify/effects | Computes the ways a body can finish, escape or wait | callers course crossings effects escapes frames outcome rule suppliers waiting | verify |
| verify/places | Determines the storage an access reaches and the loans it can affect | access chains conditions conflicts demands holders journal lists origins overlap pins prefixes records splits supply uses | verify |
| verify/obligations | Determines which values must remain available or be discharged on a path | arrival blame closing fallible holdings installing known parts quiet threads unfinished | verify |
| verify/releases | Determines how control edges discharge the obligations of a scope | handover publish release retention routes standing suspension | verify |
| verify/checks | Runs the verification rules over a body and commits the resulting facts | coverage occupancy scan verify ways | verify |
| instances | Specializes a verified template and normalizes its closed operations | checks keys occurrences part question relocate shared-fields substitute template tidy witnesses | program |
| instances/retention | Keeps the operations, occurrences and storage of a specialized body and renumbers their references | kept renumber retained uses | instances |
| evaluate/state | Maintains the state and resource consumption of a running evaluation | account activity constants frame location machine memory outcome source value | evaluate/client |
| evaluate/operations | Computes an operation result from the values held by the interpreter | atomics build compute computed describe interior lists parts scalars storage transfer | evaluate |
| evaluate/control | Determines the next operation and unwinds a completed or failing call | result run | evaluate |
| program/rows | Defines the data of a closed program and how its bodies are addressed | attributes body-list boundary comments demand driver externals function-source intact kernel-checks kernels made operands order outline packed program | program/entry |
| program/projection | Interprets a choice in a template under a particular application | answers applications decisions deliveries | program |
| program/types | Calculates layouts and type contents used by the closed program | contents declarations layouts outside placement public-names type-contents type-text | program |
| program/targets | Determines which operations and storage a target must retain | arrows callers definitions external-forms families family-loans refusal releasing reliances suppliers supply unions | program/ownership |
| program/targets/parameters | Determines which type parameters a body depends on and how it uses their values | subject uses | program/ownership |
| program/targets/needs | Determines what each generic definition requires, what its callers supply and which applications share its body | carry coverage groups need range sites supply | program/ownership |
| program/targets/selection | Select entries, close their demands and prove which values stay within an activation | counting cycles demand dispatch ends facts initializers invocations jobs kernel-links ready sources stays storage suggestions suppliers task-fields transfers | program/ownership |
| program/targets/control | Describes the selected bodies that a target receives, and the evidence about storage, scopes and exits behind them | bodies cleanup events exits frames growth homes projection signals storage | program/ownership |
| program/targets/publication | Fills the selected bodies: uses and their homes, departures, plans of cleanup, narrowings | delivery departures held invocations narrowing observations operands plans publish reachability saving select written | program/ownership |
| program/loans | Projects loan positions, referents and dependencies through the closed bodies | flow nodes promises sources table | program/ownership |
| program/applications | Reserves each needed instance and resolves its concrete call targets | clones comments demand entries instantiate pending requirements sites targets translation | program/entry |
| program/templates | Determines which bodies and inputs have to be ready to check a template | bonds dependencies forms groups initializers needs remaining requests sources templates | program |
| program/search | Discovers the bodies and generated functions required by each entry | activations bodies waiting walk | program |
| program/evaluation | Evaluates required expressions in a private program and attributes each failure to its request | constants outcomes prerequisites | program |
| program/assembly | Produces the closed program after all required bodies have been checked | compile native-evidence | program/entry |
| project | Collects project inputs, descriptions and source requests before checking | check input-data project wanted | project |
| public | Projects internal results into public interface rows | check diagnostic grammar inspect issue limit meanings messages program references wanted | public |
| . | Exposes the entry functions of the compiler to its host | index | public |

## Folder dependencies

Within a module, files can use one another subject to the [layer order](../HLD.md#2-folders-of-compilerssharedsrc).
Across modules the following permissions are exhaustive. An empty cell grants
nothing. The longest source-relative folder match applies. Every grant must be used.
The self-build imports `@platform/bits` and `@platform/ieee` from `platform`.
External library imports have their own contracts.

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
| signatures/contracts | base/identity, diagnostics, names/bindings, names/declarations, names/resolution, platform, signatures/inputs, signatures/types, source, syntax/nodes, syntax/tokens, syntax/tree, types/domains, types/formation, types/relations, types/rows |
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
| core/bodies | base/identity, core/operations, core/storage, platform, source, types/builtins, types/domains, types/formation, types/rows |
| lowering/frame | base/identity, core/bodies, core/operations, core/storage, diagnostics, flow, platform, source, syntax/nodes, types/domains, types/rows, typing/context, typing/rows |
| lowering/values | base/identity, core/bodies, core/operations, core/storage, lowering/frame, platform, syntax/nodes, types/builtins, types/domains, types/rows, typing/rows |
| lowering/places | base/identity, core/bodies, core/operations, core/storage, lowering/frame, lowering/values, platform, syntax/nodes, types/builtins, types/domains, types/rows, typing/rows |
| lowering/calls | base/identity, core/bodies, core/operations, core/storage, lowering/frame, lowering/values, platform, types/rows, typing/rows |
| lowering/expressions | base/identity, core/bodies, core/operations, core/storage, lowering/calls, lowering/frame, lowering/places, lowering/values, names/declarations, platform, syntax/nodes, syntax/tokens, types/builtins, types/domains, types/rows, typing/rows |
| lowering/statements | base/identity, core/bodies, core/operations, core/storage, diagnostics, lowering/calls, lowering/expressions, lowering/frame, lowering/places, lowering/values, platform, syntax/nodes, types/builtins, types/domains, types/rows, typing/context, typing/rows |
| verify/state | base/identity, base/text, core/bodies, core/operations, core/storage, flow, platform, source, types/rows |
| verify/effects | base/identity, core/bodies, core/operations, core/storage, diagnostics, flow, platform, types/rows, verify/state |
| verify/places | base/identity, core/bodies, core/operations, core/storage, diagnostics, flow, platform, source, types/rows, verify/effects, verify/state |
| verify/obligations | base/identity, base/order, core/bodies, core/operations, core/storage, diagnostics, flow, platform, source, types/rows, verify/effects, verify/places, verify/state |
| verify/releases | base/identity, base/order, core/bodies, core/operations, core/storage, diagnostics, flow, platform, source, types/rows, verify/effects, verify/obligations, verify/places, verify/state |
| verify/checks | base/identity, base/order, core/bodies, core/operations, core/storage, diagnostics, flow, platform, source, types/rows, verify/effects, verify/obligations, verify/places, verify/releases, verify/state |
| instances | base/identity, base/text, core/bodies, core/operations, core/storage, diagnostics, flow, instances/retention, platform, source, types/builtins, types/domains, types/formation, types/relations, types/rows |
| instances/retention | base/identity, core/bodies, core/operations, core/storage, platform, types/domains, types/rows |
| evaluate/state | base/identity, base/order, core/bodies, core/operations, core/storage, platform, types/domains, types/formation, types/rows |
| evaluate/operations | base/identity, core/bodies, core/operations, core/storage, evaluate/state, names/declarations, platform, types/builtins, types/domains, types/formation, types/rows |
| evaluate/control | base/identity, core/bodies, core/operations, core/storage, evaluate/operations, evaluate/state, platform, types/domains, types/rows |
| program/rows | base/identity, core/bodies, core/operations, core/storage, diagnostics, instances, names/bindings, names/declarations, names/resolution, platform, signatures/headers, signatures/types, source, syntax/nodes, syntax/tokens, syntax/tree, types/domains, types/formation, types/relations, types/rows |
| program/projection | base/identity, core/bodies, core/operations, core/storage, diagnostics, instances, names/declarations, names/resolution, platform, program/rows, signatures/contracts, signatures/headers, signatures/relations, signatures/types, source, syntax/nodes, types/domains, types/formation, types/relations, types/rows, typing/rows |
| program/types | base/identity, base/order, core/bodies, core/operations, core/storage, diagnostics, lowering/expressions, names/declarations, names/resolution, platform, program/projection, program/rows, signatures/contracts, signatures/inputs, signatures/relations, signatures/types, source, syntax/nodes, syntax/tokens, types/domains, types/formation, types/relations, types/rows, typing/rows, verify/state |
| program/targets | base/identity, base/text, core/bodies, core/operations, core/storage, names/declarations, names/resolution, platform, program/rows, program/targets/control, program/targets/publication, program/targets/selection, program/types, signatures/contracts, signatures/types, types/domains, types/formation, types/relations, types/rows, typing/rows |
| program/targets/selection | base/identity, base/order, core/bodies, core/operations, core/storage, platform, program/loans, program/rows, program/types, source, types/domains, types/rows |
| program/targets/control | base/identity, base/order, base/text, core/bodies, core/operations, core/storage, platform, program/rows, program/targets/selection, types/domains, types/rows |
| program/targets/parameters | base/identity, core/bodies, core/storage, platform, program/rows, program/targets, program/targets/control, program/targets/publication, types/domains, types/rows |
| program/targets/needs | base/identity, core/bodies, core/operations, core/storage, names/declarations, platform, program/rows, program/targets, program/targets/control, program/targets/publication, signatures/types, types/rows, verify/effects |
| program/targets/publication | base/identity, base/order, core/bodies, core/operations, core/storage, platform, program/rows, program/targets/control, program/targets/selection, types/domains, types/rows |
| program/loans | base/identity, base/order, core/bodies, core/operations, core/storage, diagnostics, names/resolution, platform, program/projection, program/rows, program/types, signatures/contracts, signatures/types, source, types/domains, types/relations, types/rows, typing/rows, verify/state |
| program/applications | base/identity, base/order, base/text, core/bodies, core/operations, core/storage, diagnostics, instances, lowering/expressions, lowering/frame, lowering/places, lowering/statements, names/bindings, names/declarations, names/modules, names/resolution, platform, program/loans, program/projection, program/rows, program/types, signatures/contracts, signatures/descriptions, signatures/headers, signatures/relations, signatures/types, source, syntax/events, syntax/nodes, syntax/tokens, syntax/tree, types/builtins, types/domains, types/formation, types/relations, types/rows, typing/bodies, typing/context, typing/places, typing/rows, verify/checks, verify/effects, verify/state |
| program/templates | base/identity, base/order, core/bodies, core/operations, core/storage, diagnostics, instances, lowering/expressions, lowering/frame, lowering/statements, names/bindings, names/declarations, names/resolution, platform, program/applications, program/projection, program/rows, program/targets, signatures/contracts, signatures/headers, signatures/inputs, signatures/types, source, syntax/nodes, syntax/tokens, syntax/tree, types/domains, types/formation, types/rows, typing/context, typing/rows, verify/checks, verify/effects, verify/obligations, verify/places, verify/releases, verify/state |
| program/search | base/identity, base/order, core/bodies, core/operations, core/storage, diagnostics, instances, names/bindings, names/declarations, names/resolution, platform, program/applications, program/projection, program/rows, program/templates, program/types, signatures/contracts, signatures/headers, signatures/inputs, signatures/types, source, syntax/nodes, syntax/tree, types/domains, types/rows, typing/context, typing/rows, verify/obligations, verify/places |
| program/evaluation | base/identity, base/text, core/bodies, core/storage, diagnostics, evaluate/control, evaluate/operations, evaluate/state, names/bindings, names/declarations, names/resolution, platform, program/applications, program/projection, program/rows, program/search, program/templates, program/types, signatures/contracts, signatures/headers, signatures/inputs, signatures/relations, signatures/types, source, syntax/nodes, syntax/tree, types/builtins, types/domains, types/formation, types/rows, typing/context, typing/expressions, typing/rows |
| program/assembly | base/identity, base/order, base/text, core/bodies, core/operations, core/storage, diagnostics, evaluate/operations, evaluate/state, names/bindings, names/declarations, names/modules, names/resolution, platform, program/applications, program/evaluation, program/projection, program/rows, program/search, program/templates, program/types, signatures/contracts, signatures/descriptions, signatures/headers, signatures/inputs, signatures/relations, signatures/types, source, syntax/declarations, syntax/events, syntax/nodes, syntax/tokens, syntax/tree, types/domains, types/formation, types/relations, types/rows, typing/context, typing/inputs, typing/values, verify/checks, verify/places, verify/state |
| project | base/identity, base/order, base/text, diagnostics, names/bindings, names/declarations, names/modules, names/resolution, platform, program/applications, program/assembly, program/rows, source, syntax/declarations, syntax/events, syntax/grammar, syntax/nodes, syntax/tokens, syntax/tree |
| public | base/identity, base/text, diagnostics, names/bindings, names/declarations, names/resolution, platform, program/applications, program/rows, program/templates, project, signatures/types, source, syntax/events, syntax/nodes, syntax/tokens, syntax/tree, types/formation, types/relations, types/rows, typing/rows |
| . | diagnostics, platform, program/rows, project, public, source |
