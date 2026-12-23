# 1. Source to signatures

[Design index](README.md) · [Compiler stages](../HLD.md) · [Language](../LANGUAGE.md)

A project can contain files that no root reaches. Check the inventory first. Then discover reachable files, parse each once, resolve their names together and form declaration headers. A missing name in a reached body is an error even if the expression cannot execute. No body is executed to discover a name.

## 1. Inputs and results

| Operation | Input | Result |
| --- | --- | --- |
| Admission | Source records, roots, package routes, provider contracts and limits | An `AdmittedProject`, an input issue or the first refusal |
| `Closure.discover` | Admitted project, selected roots, module paths and reports | Ordered `Syntax` and the edges in the closure, or refusal |
| `parseModule` | One owned `UnitSource` and reports | A `ParsedFile` with its cursor and completeness bit, or refusal |
| `bindProject` | Owned syntax, closure, prelude selection and reports | `Bindings` with declarations, scopes, links and resolved references |
| `resolveHeaders` | Bindings and reports | `Headers` with interned types, header tasks, claims and checked signatures |
| Finish pending headers | Ready prerequisite and its typed constant value, or a failed prerequisite | Completed header or a recorded failure, with dependants made ready |

A failed production drops its local events. Recovery retains earlier complete items and the first failing span. A capacity or budget refusal ends the pass immediately. Recoverable findings may accumulate in source order. No failed header is an applicable candidate. An open header task has an explicit prerequisite. Its eventual driver belongs to the program stage.

File names below are relative to `src` and omit `.ts`. The last column gives a boundary for each file.

### Project admission

| File | Data and work | Excludes |
| --- | --- | --- |
| project/input-data | Guarded source, root, mapping and project records at the host boundary | trusting unvalidated fields |
| project/input | `admit(SourceProject, mut Problems)` validates inventory, debits bytes, decodes, snapshots and builds `AdmittedProject` | following imports |
| project/contracts | Validate module and operation identity, effects and parameter records, returning ordered external rules | signature compatibility |

## 2. Base and source

| File | Data and work | Excludes |
| --- | --- | --- |
| base/id | `Id<Row>(position)` compares positions only in one row domain | allocation and program provenance |
| base/arena | `Arena<Row>` owns rows, `add(owned row)` returns its id, `at(id)` borrows the row | replacement |
| base/table | `Table<Key, Value>` appends dense facts and supports typed read, edit and exchange | allocating a key |
| base/id-list | `IdList<Row>` stores an ordered run of positions | mixing domains |
| base/uint32-vector | `Uint32Vector`: a bounded `List<uint32>` with append, replace, truncate and `extend`, which appends zeros. `zeros(count)` is one row for each identity of a domain. | semantic sentinels |
| base/id-sets | `IdSets<Row>`: sorted sets of ids, each stored once, so equal sets have the same id | changing a set |
| base/pair-index | Exact ordered pairs. Up to 8 rows are searched from the first one. More rows have a table of buckets with collision chains, which doubles when it is full. | interpreting a key |
| base/text-index | Spelling interning and reverse lookup | case or Unicode normalization |
| base/order | Stable index merge, ties retain input order | moving input rows |
| base/range | Check a slice without overflowing its end | allocation |
| base/digits | Digit and radix recognition | choosing a numeric type |
| base/stack | Mutable access to the last element | owning the stack |
| source/project | `ModuleKey(instance, module)`, paths, `UnitSource(identity, key, paths, text, contracts)` | module lookup |
| source/catalog | Key arena, transferable unit table, roots, routes and limits | parsing unreachable files |
| source/span | Module key and half-open UTF-16 interval, comparison | line lookup |
| source/cursor | Byte and UTF-16 offsets and line starts. Restore all three from a mark | token classification |
| source/position | `Position(line, column)` or `BeyondScan(limit)` | rescanning missing text |
| source/limits | Source bounds, analysis bounds and evaluation bounds in the public record | spending a limit |
| source/external | Revision, operation start, ordered rules and effects | choosing a host provider |
| source/parameter | Normal and failure writes, retention, callback and condition, with obligation only on a residual condition | accepting unchecked parameter text as evidence |
| source/provider-effects | Write, callback and operation effects including failure, affinity and reentry | deriving effects of source bodies |

The catalog keeps its key when discovery takes a unit. Two instances may use the same module name. A logical path resolves imports and the diagnostic path is displayed to the user. Neither substitutes for the key.

## 3. Diagnostics

| File | Data and work | Excludes |
| --- | --- | --- |
| diagnostics/input | Field, module or encoding failure and its public issue | looking up syntax |
| diagnostics/admission | Inventory costs and the first input failure or refusal | body diagnostics |
| diagnostics/dimensions | Names of dimensions and chargeable operations | counters |
| diagnostics/counter | Ceiling, consumed count and checked debit | deciding what to charge |
| diagnostics/charge | Inventory, decode, source or evaluation site with its request chain | rendering |
| diagnostics/refusal | Usage, reason, requested amount and charge of the first refusal | subsequent failures |
| diagnostics/trail | Nested evaluation requests, marks and restoration | evaluation |
| diagnostics/codes | Unique codes, ordering priority and required payload | allocating a finding |
| diagnostics/detail | Plain code, expected value, actual value, difference, name, decorator, unsupported syntax or fault | unrelated optional fields |
| diagnostics/finding | `Finding(span, detail, evidence, requests)` and constructors per shape | formatting text |
| diagnostics/reports | Charge, retain, commit and discard findings. Sort by source order, position and priority | undoing real work spent by a failed candidate |
| diagnostics/location | `SourceIndex` resolves a span to path, line and column | owning a tree |
| diagnostics/diagnostics | Public collection of detail, primary location and related sites | mutable analysis state |

Speculative angle parsing restores the scanner, event suffix, provisional findings and syntax node count together. Candidate trials retain their actual work charges. Replaying control flow drops provisional findings. A refusal survives every discard. A zero debit and an exact fit succeed.

## 4. Syntax

| File | Data and work | Excludes |
| --- | --- | --- |
| syntax/terminals | Unique terminal labels for token tests and diagnostics | decoded text |
| syntax/token | Terminal, escaped name or quoted string, with token position | interning |
| syntax/characters | Character and identifier predicates | advancing the scanner |
| syntax/escapes | Escape decoding and first invalid range | accepting an invalid name |
| syntax/numbers | Radix digits, separators, fractions and exponents | rounding |
| syntax/punctuation | Punctuation and contextual angle splitting | expression precedence |
| syntax/scan | `Scanner` with current token, trivia line break and restorable cursor | grammar recovery |
| syntax/grammar | Keyword, reserved name, binding and member rules, expected and unsupported diagnostics | selecting a declaration |
| syntax/arrow-lookahead | Parenthesized head and conditional-colon preview | keeping speculative events |
| syntax/precedence | Prefix and binary choices, open delimiters, reduction and coalescing restrictions | value semantics |
| syntax/assignment | Assignment token to assignment operator | desugaring |
| syntax/operators | Numeric operation vocabulary and the overloadable subset | resolving overloads |
| syntax/modifier | Generator or asynchronous marker with its span | validating the result type |
| syntax/leaves | Name roles, primitives, static atoms, modifiers, literals and loop exits | universal form tags |
| syntax/declaration-roles | Routine, contract, parameter, list, link and sequence choices | type lookup |
| syntax/operation-roles | Separate unary, binary, assignment, evaluation and local choices | precedence or checking |
| syntax/children | `Child(offset).of(parent)` and `Siblings(first, count)` | absolute file placement |
| syntax/node | Node and name identities | storing a row, type or binding |
| syntax/production | `Production` union, module, identifier with name id, quoted text and path | reverse projection to a tag |
| syntax/declaration | Routines, fields, constructors, classes, interfaces, aliases, module constants, parameters, links and decorators | inferred declarations |
| syntax/type-syntax | Application, signature, union, group, sequence, binder and negative argument | normalization |
| syntax/expression | Operand edges for unary, binary, conditional, member, index, call, construction and arrow | selected operations |
| syntax/statement | Local, assignment, branch, loop, protection, handler, exit and block edges | control-flow facts |
| syntax/events | Postorder `Completion(data, span, width)`, pending roots and child view | translating a tag to a production |
| syntax/declaration-data | Place declaration edges using slots supplied by the grammar | recovering roles from child cases |
| syntax/type-data | Place type edges and ordered argument runs | interpreting children or binding |
| syntax/expression-data | Place operand edges and summarize literal operands | inferring operand roles or folding constants |
| syntax/statement-data | Place local, loop, assignment and protected edges | recognizing a clause by its child case |
| syntax/modules | Import and export lists, aliases, type markers and paths | forwarding |
| syntax/declarations | Top-level grammar and brace-aware recovery | following imports |
| syntax/members | Callable headers, bodies, decorators and class members | validating conformance |
| syntax/types | Type grammar, constraints, origin maps and static arguments | deciding whether a type is permitted |
| syntax/operands | Primary values, arrow inputs, call-angle trials and constructor targets | ranking candidates |
| syntax/expressions | Iterate pending operators and questions. Resume after a block arrow | recursive descent along a flat chain |
| syntax/statements | Statement grammar, line breaks and unmatched brace depth | reachability |
| syntax/builder | Commit complete items in preorder, intern spellings, record child offsets | guessing a production from its children |
| syntax/file-tree | File-local columns of the nodes, keyed production table, path offsets and spellings | assigning global ids |
| syntax/file | Parsed file and its placement with node and name bases | resolution |
| syntax/external-slot | Declaration site and provider operation position | choosing a provider |
| syntax/tree | Global traversal, spans, definitions and typed production lookup | projecting a form for new consumers |

A node has no object of its own. `FileTree` keeps the start and end of its text, the width of its subtree, its first child and its number of children in five columns of `uint32`. All nodes of a file have the same module, so `span(index)` makes a `Span` from the module of the file and two columns. The tree lives until the program is complete, because every later finding needs its spans. With one object for each node and one for its span, it was the largest part of the front end's memory after the bodies.

Closing a production consumes a suffix of roots. For a child ending at postorder position `end`, its relative preorder offset is `end + 1 - width - first + 1`, where `first` starts the parent's child forest. The grammar records optional slots as it consumes them. For a loop it records the initializer, test and update slots independently, including absence. For a call it records the type-argument slot before scanning ordinary arguments. A single-child body of `for (;;) work()` has no initializer. The last child is always the body. No earlier production gets renumbered when a preview is discarded.

## 5. Names

| File | Data and work | Excludes |
| --- | --- | --- |
| names/modules | Select roots and look up a composite module key | parsing |
| names/paths | Sorted source and package directories, route lookup and ambiguity | filesystem probing |
| names/relative | Logical segments and relative source suffix | crossing a package root |
| names/standard | Recognize the standard module specifiers and their vocabulary | type interning |
| names/core | Index standard declarations by module, namespace and spelling | inferring a standard operation from a user name |
| names/closure | Work queue, reached files and edges to a source file or standard module | recursive discovery |
| names/components | Iterative visit, low links, component order and limits | resolving symbols |
| names/declaration | Declaration and scope rows, ids and declaration lists | type information |
| names/symbol | Closed type and value targets, families and static input alternatives | candidate choice |
| names/heads | Record declaration names, namespace heads and overload membership | comparing signature domains |
| names/members | Fields and slots, instance and static members, constructors and operator groups | receiver typing |
| names/links | Collect requests and resolve forwarding groups by component | per-use lexical shadowing |
| names/locals | Visible heads, shadow log and scope exit | flow liveness |
| names/captures | Ordered uses through intervening arrows and lexical receivers | deciding copy, borrow or escape |
| names/inputs | Bind type parameters, static inputs, origin names and wildcard sites | evaluating an extent |
| names/resolve-names | Walk occurrences in source order and record type and value answers | skipping unreachable code |
| names/type-order | Iterative dependency order for aliases and constraints | rejecting a recursive function |
| names/scopes | `bindProject`, immutable queries over the finished tables | modifying a declaration in a later stage |

- `DeclarationId = Id<Declaration>`. A row identifies its definition, name, optional parent and extent. A field's slot belongs to its containing class. `ScopeId = Id<Scope>` identifies a lexical root and its parent. An occurrence indexes a table with its owner and scope.
- A value symbol is a function family, class value, module constant, standard declaration, absence, local site, parameter slot or static binder. Each case carries just its target. A family retains source order and a distinct exported subset. A type target denotes a declaration, a binder with owner and slot, or a standard declaration. A name can have both targets. Unresolved, failed and resolved forwarding groups are distinct.
- A core declaration has an identity, spelling and meaning. A numeric name carries its domain. A library constructor names its family. A capability carries its requirement. Operations, decorators and access words have their own choices. Standard lookup decides identity. Types decides what is legal for that identity.
- Resolve edges before walking bodies. A type-only edge drops the value and retains the site for a later value-use error. An unresolved cycle keeps its ordered evidence. Do not retry a broken edge as a prelude lookup.
- A possible static input keeps both the type answer and a value source when available. The value source is a binder, a local site or a constant declaration. Each capture records the occurrence, root and intervening arrow if present.

## 6. Types

| File | Data and work | Excludes |
| --- | --- | --- |
| types/domains | Numeric and primitive domains, library arity, atomics and conversions | resolving a spelling |
| types/operators | Arithmetic policy, scalar faults and selected numeric and comparison descriptors | syntax lookup |
| types/type-names | Display names for types and scalar domains | equality by display name |
| types/type-rows | Type cases, interned row, typed ids, argument ranges, access and partition | constructing a second identity from an ordinal |
| types/sequences | Intern ordered runs of type ids and parameter modes | sorting callable inputs |
| types/formation | `Types` owns the arena, canonical keys and primitive identities | interpreting annotations |
| types/unions | Flatten, remove bottom, order and deduplicate arms | permitting void in a written union |
| types/environments | Substitution environments keyed by owner, self and ordered actuals | lexical scopes |
| types/requirements | Value-position obligations, pending forwarding edges and rollback of speculative obligations | type construction |
| types/substitution | Bind, expand, specialize and rename domains with an explicit work list | reranking a selected function |
| types/bounds | Binder constraints and implication | collecting source claims |
| types/origins | Result modes, source terms and interned result bindings | guessing a caller's place |
| types/origin-projection | Project paths through actuals, fields and union arms | flow checks |
| types/relations | Identity, bottom, inclusion, compatible absence and copy requirements | implicit numeric promotion |
| types/properties | Closed borrow content, bitwise copy and thread transfer over component facts | reading signatures or equating a hook with a bitwise copy |
| types/patterns | Possible and certain matches, matched and residual partitions | flow updates |
| types/literals | Parse magnitude, base, sign and exponent | choosing an expected type |
| types/numbers | Encode literal bits at the destination width with ties to even | host-number coercion |
| types/arithmetic | Calculate, compare or convert in the selected domain, return value or fault | target-specific operations |
| types/value | Exact scalar values and their domains | closed constants, which are in `core/constant` because one can be a function; mutable evaluation frames |

`TypeId = Id<TypeRow>` indexes an interned row with its shape and derived facts about open variables and patterns. The row stores the shape directly. Static values keep the domain id and the exact bits. Class and interface applications have separate keys. A callable's input types determine its overload domain. Passing modes also enter the callable's identity. The parameter mode uses the corresponding access of a local. A result binding has a typed id and an ordered set of providers. Each provider names a parameter or receiver, whether the loan is carried, and the input depth. A substitution uses a retained range of arguments, with a separate key space for substitutions that bind self. `Type` is the union of the following shapes.

| Shape | Identity |
| --- | --- |
| Primitive or wildcard | Named primitive or the pattern hole |
| Self, variable, constructor | Owner, with a binder slot for a variable and arity for a constructor |
| Static value | Domain and exact scalar bits |
| Class or interface application | Declaration and ordered actuals, preserving nominal identity |
| Library application | Constructor and ordered arguments including static extents |
| Open application | Head and ordered actuals |
| Callable | Ordered input type and passing-mode pairs, result type and result binding |
| Union | Ordered distinct non-bottom alternatives |

`Types` returns an existing id on an equal key. Exact pair indices and interned prefixes are implementation details. A storage index never selects a type case. A singleton union returns its member. Reject invalid written constituents before simplifying. Substituting two variables to one type can collapse two arms. Keep the original occurrence and its source span for checks in part 5.

`ResultBinding` records result access and ordered origins. Each origin names receiver or parameter, access, path extent, and any carried projection. Substitution projects both type and binding. An environment is scoped by its owner, receiver and ordered arguments. Failed speculative obligations rewind to their mark without deleting canonical types used by other headers.

A scalar carries its domain and exact bits. Constants distinguish scalar, text, bounded index and aggregates with typed component identities. A source literal can await an expected type. Its syntax node already provides a stable identity. A static argument is interned in the type store with its domain. An ordinary typed value goes into the core constant pool during lowering. A runtime location or an unfinished aggregate cannot become a published constant. Interpreter frames, unfinished aggregates and runtime locations do not exist in the type store. Part 7 defines the evaluator over core constants.

`types/properties` alone answers the three questions for a closed type. `signatures/capabilities` checks the capability a declaration claims. `signatures/threads` collects the thread guarantees a declaration requires from its components and callers.

The three closed-type queries use component data supplied by the declaration pass, with work lists for recursive declarations. A read view and an exclusive view have different copy and transfer conditions. A zero-length array has no stored element. Open variables retain their conservative obligations.

For every closed value type that reaches a body or the program boundary, publish one immutable `Properties` row. Its `borrows` flag includes stored views in nonempty aggregates. Its `bitwise` flag permits a copy without any operation on a component, including retention of a handle. The `sendable` and `shareable` flags give independent guarantees for transferring ownership and sharing access. All four answers apply to the type as a whole. A particular closure may need additional facts about its captures. An open type or a pattern has no published row. The driver completes the component analysis before publishing a closed body.

### Publishing closed facts

`Types` owns one table indexed by `TypeId`. The driver supplies each closed class layout, the access of each stored field and any restrictions from cleanup and method effects. `types/properties` receives only type ids and component facts. In particular it never reads a syntax node, a body or a program row. At publication a work list carries restrictions from a component to its containers. A row can only acquire a borrow or lose one of the three permissions. Recursive groups terminate without recursion or a preset number of passes. No reader sees the intermediate rows.

- A union combines the restrictions of its arms. A nonempty fixed array includes its element. A read view carries origins and may itself be duplicated. An exclusive view also prevents duplication. Neither view permits detached transfer.
- A handle is never a bitwise copy. `Shared` and `Weak` need both thread guarantees of their payload for either guarantee of the handle. A mutex needs only transfer of its payload. A task or sequence can transfer a transferable result or item but cannot be shared. A guard carries a borrow and grants neither permission.
- A function or interface with unknown captures or receiver has `borrows = true`, `bitwise = false`, `sendable = false`, `shareable = false`. Here `borrows` means that a borrow cannot be ruled out. A backend may use that fact to omit an optimization. A checker needs further evidence to reject a program. Enforce declared copy permissions separately from the physical operation of copying.
- A generic parameter may require `Sendable`, `Shareable` or both. Each bound gives evidence for that parameter in the template and is checked on its actual type. An interface has no thread guarantee on its hidden receiver today. Bounds on its type parameters and on a method's type parameters concern those parameters alone.
- `properties(type)` requires a published row, including for programs constructed by hand. A missing row is an internal error. Never infer permissions from the absence of a row.
- A driver can provide the same component facts to verify before publishing the program. The backend can query only the completed table. The program tests include a recursive group, zero and positive extents, stored loans, a type with a hook, handles and a restriction from an operation.

## 7. Signatures

| File | Data and work | Excludes |
| --- | --- | --- |
| signatures/headers | `Headers` construction, declaration order and pass boundaries | checking a function body |
| signatures/inputs | Typed task identities, states, ordered prerequisites and validated answers | evaluating a constant |
| signatures/publication | Declaration records and member evidence | queue operations and pending state |
| signatures/named-types | Constructor arguments, built-in and declared type applications from a resolved head | scheduling annotation ranges |
| signatures/annotations | Form annotations from resolved sites under an owner, receiver and allowed role | inferring a call |
| signatures/ranges | Form one prepared annotation in its written context, before publication or on a delayed body request | Resolving the value of a local |
| signatures/completed | Queries over completed headers, instance formation and completion of prepared body types | Building declaration records |
| signatures/requests | A written range, its context, its delayed static arguments and their active trial | classifying a named application |
| signatures/type-syntax | Translate primitive, named, grouped, union and callable syntax | looking up raw names |
| signatures/kinds | Constructor arity, binder sorts, shape and restrictions | value argument inference |
| signatures/static | Typed static literal or a prerequisite | reading runtime values |
| signatures/origin-paths | Discover loan leaves in ordered stored paths and actuals | deciding a flow origin |
| signatures/origins | Eligible source positions, complete maps and result bindings | inferring an ambiguous source |
| signatures/storage | Inline field dependency graph under actuals and positive extents | rejecting indirection as inline recursion |
| signatures/capabilities | Declared capabilities, copy, drop and finish eligibility | computing cleanup |
| signatures/contracts | Claims, groups and bound entailment | implicit structural opt-in |
| signatures/applications | Validate applications under the required claims and thread bounds | collecting claims or selecting an overload |
| signatures/interfaces | Required and supplied member pairs, receiver convention, inputs and result after substitution | overload selection at a call |
| signatures/overloads | Rename binder domains, detect duplicates and validate operator slots | ranking candidates |
| signatures/threads | Collect declaration requirements and propagate demands through fields | a second closed-type transfer algorithm |
| signatures/external | Match operation offsets and validate modes, writes, callbacks, retention and conditions | loading providers |

### Construction and queries

Within signatures, each arrow points from the importer to its dependency. The structure check enforces this order for type imports as well as runtime imports.

```text
applications -> contracts -> annotations -> ranges -> named-types, requests
named-types -> kinds, types/substitution
completed -> applications, threads, annotations, publication
```

Publication is below all of these files and imports none of them. Annotations keeps the two passes that prepare written positions and form their types. Named types check binder sorts and value requirements while resolving the application. Applications checks claims after collection. Reversing this order would require the complete set of claims to form the types from which the claims are collected.

A declaration and a binder domain are different subjects of a header task. A task id indexes a single row. The current state owns the position of the next prerequisite or the terminal answer. Each request identifies the task, the input position, the source site and one prerequisite. An answer to a constant request supplies a static term of the required domain. An answer to a header dependency refers to the completed prerequisite. A failed answer propagates the original cause. The driver retains the active demand stack and gives a cycle its diagnostic. It cannot edit a task row. Completing a task validates the current request first. A stale answer, a mismatched prerequisite or an attempt to publish twice is an internal error.

Header construction owns the type store, open annotation work, declarations and the task queue. The capabilities pass checks the hook against the completed candidate signature before publication. A completed record refers to its declaration and its type facts by identity. A building header cannot be read as a completed record. The same table backs reads during construction and after publication. Closing construction checks that every required task has an answer and every trial has closed. The completed set gives access to the finished records and canonical types. A query never restarts construction.

A published `Headers` borrows the sealed signature data and exposes queries over the annotation table, substitutions and delayed body requests. It exposes no way to start a declaration task. If no body request remains, discard the working tables at publication. Otherwise keep the prepared kinds, scratch list and requests for the body pass. A body supplies an ordered list of terms for a prepared range. Check each term against its static domain before assigning any of them. Resolve the range with the original reader. A retry forgets only the ranges completed since its mark.

An annotation request records a range, the self type in scope, and the use that decides its value restrictions. A delayed request retains the same range and an ordered run of static inputs. Forming a named application has its own owner because the same binder checks apply after a delay. A callable groups its parameter list, receiver and result at the written signature. Origin selection uses that group and one path at a time. Conformance compares a required and supplied member under a particular pair of environments. Application checks consume these facts after collection. Helpers that take bindings obtain syntax from those bindings.

### Task protocol

A header task has a declaration and a list of prerequisites. Resolve declaration heads before their applications. Schedule alias dependencies before expansion. Keep header and domain completion separate when a constant is required. Complete a task once. An unavailable prerequisite has a source site and a reason. It never silently substitutes a default value.

Open work lives in `HeaderTasks`. Asking for a task yields `Finished(header)`, `Pending(prerequisite)` or `Failed(reason, site)`. The prerequisite names an earlier header or a constant request and the source that caused it. The failure keeps the originating diagnostic or refusal. The program driver obtains the answer and calls

```text
complete(tasks: mut<HeaderTasks>, id: HeaderId, answer: PrerequisiteAnswer,
         reports: mut<Reports>) -> HeaderState
```

Only the currently requested prerequisite can advance a pending task. Another unresolved input yields a new pending state. A finished or failed task is terminal. Completed records are published once. `Headers` is the immutable completed set. The driver owns the remaining tasks and publishes an extended set after new results, without changing a previously published record. Typing asks the driver for `header(declaration, site)` and receives a finished header, a failure or a cycle. A cycle in demand for an inferred type is CONST01. A request for the same unfinished value during evaluation is CONST02. The driver reports the request chain once. No consumer of the query can observe the pending state.

The result maps each declaration to its applicable header. A callable records its binder shape, receiver if present, ordered inputs with read, mutable or owned modes, result and origin binding. An aggregate records its type, field slots, claims and hooks. A field has its declaring class, declared type and access. Component lookup checks that the field belongs to the receiver before reading a type. Supplying a non-class receiver, a non-field declaration or a field of another class is an internal caller error. A grouped access annotation and its application use the same convention, recorded during authorization. The published lookup needs only the annotation id. An alias retains its binders and translated target. A constant has a declared or pending type. A method match retains both declaration ids and the substituted requirement. A provider binding retains its external slot.

First form the headers and their origin layouts. Check applications and inline storage under substitution. Check the public requirement against the complete candidate set. Reject duplicate domains after binder renaming, invalid operator ownership and incompatible hooks. Validate `Task` and `Sequence` returns and the input ownership required by a generator. Resolve each external against the exact admitted operation.

## 8. Queries for later parts

These are the read interfaces. Grouped names share the stated input or result. A question mark means optional. Collections are read-only and indexed in source order unless the type defines a canonical order. Construction and task management stay private to their stages.

| Owner | Query | Result |
| --- | --- | --- |
| Syntax | `count(), nameCount(), fileCount(), definitionCount()` | Number of rows in each domain |
| | `file(position), fileOf(node)` | Placed file |
| | `production(node)` | Production with relative edges |
| | `span(node), location(span)` | Span or resolved location respectively |
| | `subtreeEnd(node), childCount(node)` | Exclusive end or number of direct children |
| | `child(node, position)` | Child node id |
| | `definition(position), definitionEnd(position)` | Definition node or exclusive end |
| | `containingDeclaration(position)` | Parent declaration position? |
| | `nameId(node, identifier), spelling(node, identifier)` | Project name id or decoded spelling |
| | `external(slot)` | Admitted external rules |
| Bindings | `syntax(), core()` | Syntax and standard catalog respectively |
| | `count(), declarationAt(position), declaration(id)` | Declaration count, id or row |
| | `ownerOf(node), scopeOf(node)` | Enclosing declaration? or lexical scope |
| | `typeTarget(node), value(node)` | Resolved type target? or value symbol? |
| | `staticInput(node), originTerm(node)` | Static source? or origin source? |
| | `instanceMember(owner, name), staticMember(owner, name)` | Declaration id? |
| | `fieldCount(owner), fieldAt(owner, slot)` | Field count or declaration id |
| | `operatorFamily(owner, operator), overload(family, position)` | Family? or declaration id |
| | `captureCount(arrow), capture(arrow, position)` | Count or capture use |
| | `link(node), exportedValue(name), decorator(id)` | Link?, value symbol? or standard decorator? |
| Types | `count(), at(type)` | Row count or interned row |
| | `primitive(domain)` | Canonical primitive id |
| | `argument(range, slot)` | Actual type id |
| | `input(signature, slot)` | Input type and passing mode |
| | `resultBinding(id)` | Access and origins |
| | `alternative(union, slot)` | Member type id |
| | `receiverEnvironment(receiver), substitutionArgument(environment, slot)` | Substitution environment or actual type |
| | `open(type), patterned(type)` | Presence of variables or holes |
| | `bounds` | Declared requirements indexed by owner and binder |
| | `properties(type)` | `Properties { borrows, bitwise, sendable, shareable }` for a published closed value type |
| | `staticDomain(term), staticValue(term)` | Domain id if static, exact scalar for a closed argument |
| Headers | `types()` | Type store for the published signatures |
| | `at(declaration)` | Published header? |
| | `typeAt(annotation)` | Formed type id? |
| | `receiverAccess(declaration)` | Passing mode? |
| | `loanAccess(annotation)` | Access convention |
| | `bodyResult(declaration)` | Expected body result type |
| | `implementation(head, member), requirement(head, member)` | Selected method for a class or substituted signature for a bound |
| | `dropHook(declaration), requiresFinish(declaration)` | Hook declaration? or obligation |
| | `external(declaration)` | External slot? |
| | `domain(declaration)` | Input domain of a callable, if applicable |
| | `component(type, field)` | Declared field type or its closed projection, if available |

## 9. Rule references and acceptance

The R numbers locate the baseline comparisons for this part. The descriptions and diagnostic codes identify the rules independently of those numbers.

| Rules | Decision | Evidence at the part boundary |
| --- | --- | --- |
| R001–006 | Stable order, pair identity and source position | Collisions, replacement, tied keys, supplementary characters, CRLF and restoration |
| R007–017 | Ordering, trials, work, nesting, capacity and evaluation trail | Exact fit, one past, first refusal and inducing site for each dimension |
| R018–037 | Tokens and recovery, SYN01–03 and SYN05–11 | Escaped names, invalid literals, mixed line endings and the next declaration after an error |
| R038–055 | Declarations, SYN03–06 and BIND01 | Type-only aliases, computed keys, duplicate decorators, starred forms and missing bodies |
| R056–079 | Expressions and statements, SYN03, SYN06 and SYN12 | Ambiguous arrows, discarded type arguments, line breaks after return, throw and yield, all eight optional for-header combinations, deep and flat inputs |
| R080–088 | Reachability, components and forwarding, LINK01–06 | Package escape, conflicting routes, cycles, concealed exports and type-only value use |
| R089–104 | Names, BIND01–05 | Shadowing, receiver and arrow captures, overload heads, alias cycles, unresolved sites and core identity |
| R105–124 | Type equality, substitution and partitions, SIG01, SIG02, SIG05 and SIG10 | Ordered modes, context-renamed binders, union normalization, absence, wildcard and storage restrictions |
| R125–130 | Numeric semantics | Signed minima, exact rounding, checked and wrapping arithmetic, conversion and comparison |
| R131–148 | Binder sorts, arity and storage, KIND01–03, SIG03–04, SIG06–10, RESOURCE01 and BIND01 | Wrong atomic domain, forbidden wrappers, invalid self, recursive fields and equal overload domains |
| R149–168 | Origins, claims and operators, ORIGIN01, CAP01–03, BOUND01, BIND01, IMPL01–02 and OP01–03 | Nested origins, exclusive views, forwarded constraints, member matching and operand ownership |
| R169–180 | Hooks, suspension, providers and storage, DROP01, FINISH01, SUSPEND01, EXTERNAL01–02 and SIG06 | Invalid hook shapes, generator inputs, provider modes, zero extents and substituted conventions |
| R444–457 | Project boundary, IN01–09 | Existing admission checks, especially contract identity, ordered offsets, conditions and parameter records |

Establish the missing controls on the reference first. These are R042, R071, R141, R169–170 and R454–456. Compare acceptance, codes, spans, related sites and ordered observations. Compile the entire production inventory with 0.2.0 in standalone mode, then run the architecture tests and focused stage clients. Whole programs and handbook examples remain outstanding until the new pipeline can run them. Report test totals and exceptions by repository. Keep the nullable generic requirement comparison for part 5 and the releasable union move for part 4.

## 10. Migration and open questions

- `src/index.ts` publishes the input and diagnostic contracts available in this part. The program driver owns the future compiler entry. No entry dispatches to the reference compiler or fabricates an outcome.
- Signatures use `Syntax.production` and the named edges of each case. A shared query can answer a semantic question, such as the declared result or the list of parameters. No projection reconstructs a token or form table. Each declaration, scope and type id names its actual row.
- Test clients import the stage under examination through `compileClient`. Replace obsolete owner probes and assertions about action slots with direct checks of the stage result. Keep whole-program cases, including those in files that also held internal probes. Record their status separately.

- The input boundary retains guarded reads of host records. Replace trivial internal accessors with fields. Keep computations and checks, including validation of a supplied limit.
- The written nesting ceiling is 128. A smaller project depth wins. On default Node and with a 1 MiB process stack and a 512 KiB V8 stack, type applications, grouped types, function types, both arrow bodies, controls, groups, blocks, indices and mixed paths accepted 128 and refused 129 at the inducing token. The refusal reports depth, used 128 and ceiling 128 even when the project requests a larger budget. Flat lists and long left spines do not consume a level per item. Repeat this measurement with each new target.
- How much do completion storage and union dispatch cost on the compiler itself? Compare elapsed time and peak memory with the reference before choosing any representation changes.

### Origins and restrictions after substitution

A shared origin of a union or fixed array can come from an open type. Project it when the result closes. For example, the result of `next(): T | null` keeps no provider for `int32 | null`. It still carries a shared origin if the non-null arm contains a loan. Compare the applied signature with the signature of the implementation after projecting both the result and its origins.

Retain each pair of a generic requirement and its implementation. Check the relation between their value domains once the headers are complete and again when the proofs have propagated restrictions through calls. An implementation that now needs a value where the requirement permits `void` receives IMPL02 at its method name, related to the interface method.
