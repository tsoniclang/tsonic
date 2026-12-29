# 1. Source to signatures

[Design index](README.md) · [Compiler stages](../../HLD.md) · [Language](../../../../../docs/language/LANGUAGE.md)

A project can contain files that no root reaches. Check the inventory first. Then discover reachable files, parse each once, resolve their names together and form declaration headers. A missing name in a reached body is an error even if the expression cannot execute. No body is executed to discover a name.

## 1. Inputs and results

| Operation | Input | Result |
| --- | --- | --- |
| Admission | Source records, roots, package routes, descriptions, statements and limits | The admitted rows (`Admitted`), an input issue or the first refusal |
| `Discovery.close` | Catalog, module paths, closure, owned items and reports | Ordered `Syntax` and the edges in the closure, or refusal |
| `parseModule` | One owned `UnitSource` and reports | A `ParsedFile` with its cursor and completeness bit, or refusal |
| `bindProject` | Owned syntax, closure and reports | `Bindings` with declarations and resolved references |
| `resolveHeaders` | Bindings and reports | `HeaderTasks` with the type store and declaration work, or refusal. Only `HeaderTasks.publish` lends completed `Headers` |
| Finish pending headers | Bindings, task id, answer to the current prerequisite and reports | The next pending request, a finished subject or a recorded failure |

A failed production drops its local events. Recovery retains earlier complete items and the first failing span. A capacity or budget refusal ends the pass immediately. Each spelling in the file has an admitted node. If storage for the spelling fails when finishing the tree, refuse at that spelling. Only a common form paired at admission asks the syntax tree for its file in force. Recoverable findings may accumulate in source order. No failed header is an applicable candidate. An open header task has an explicit prerequisite. Its eventual driver belongs to the program stage.

File names below are relative to `src` and omit `.ts`. The last column gives a boundary for each file.

### Project admission

| File | Data and work | Excludes |
| --- | --- | --- |
| project/input-data | Guarded source, root, mapping and project records at the host boundary | trusting unvalidated fields |
| project/input | `admitLimits` checks what is known before the first module. `Admitted.admit` reads the new rows of the caller: it checks them, charges bytes, decodes, and fills the catalog, the paths and the answers | following imports |

## 2. Base and source

| File | Data and work | Excludes |
| --- | --- | --- |
| base/identity/id | `Id<Row>(position)` compares positions only in one row domain | allocation and program provenance |
| base/identity/arena | `Arena<Row>` owns rows, `add(owned row)` returns its id, `at(id)` borrows the row | replacement |
| base/identity/table | `Table<Key, Value>` appends dense facts and supports typed read, exchange and removal of an unpublished suffix | allocating a key |
| base/identity/list | `IdList<Row>` stores an ordered run of positions | mixing domains |
| base/identity/uint32-vector | `Uint32Vector`: a bounded `List<uint32>` with append, replace, truncate, `extend`, which appends zeros, and `last`, which finds the last row up to a number if the rows ascend and the first is at most that number. `zeros(count)` is one row for each identity of a domain. | semantic sentinels |
| base/identity/sets | `IdSets<Row>`: sorted sets of ids, each stored once, so equal sets have the same id | changing a set |
| base/order/circles | `Circles`: the groups of nodes of a graph that reach each other | what a node or an edge means |
| base/order/graph | `Graph`: edges between numbered nodes, and `spread`, which marks everything that marked nodes reach. The backends use it. | what a node or a mark means |
| base/identity/pair-index | One row per ordered pair holds the two keys, the value and a link. Search directly until the ninth row is added. From the first growth on, bucket heads point to the newest row and links run backwards. Rebuild the links when the bucket count doubles. Removing the last row restores the previous head. Positions and values survive growth and removal of a suffix. | interpreting a key |
| base/identity/bit-index | One entry for each 64-bit pattern within a domain, found by its two halves | What the pattern means |
| base/text/text-index | Spelling interning and reverse lookup | case or Unicode normalization |
| base/text/scalar-rows | finding a character in a table of characters that is a text with rows of one width | what a table says |
| base/text/text-order | Compare two texts by the numbers of their characters. Every order that a caller sees uses it: that of module keys and that of wanted names | an order for people |
| base/order/order | Stable index merge, ties retain input order | moving input rows |
| base/text/units | Convert source offsets from platform units to UTF-16 with one `Units(text)` per text per pass. `Extent` holds both ends of a span | widths of a character, lines |
| base/order/range | Check a slice without overflowing its end | allocation |
| base/text/digits | Digit and radix recognition, decimal syntax and the decimal text of a number | choosing a numeric type |
| base/order/stack | Mutable access to the last element | owning the stack |
| source/project | `ModuleKey(instance, module, number)`, with zero for the original module and positive numbers for its generated texts. `UnitSource(id, key, paths, text, role)` uses a described module with references, a common form pointing to its target module or null for an ordinary unit. Also owns the names reserved by the language | module lookup |
| source/catalog | Modules in the order in which they came, found by their key; transferable units; the text of each module, also after its unit was taken, which modules are for one target only. `Extents`: the places of a pass as the caller sees them | parsing unreachable files |
| source/span | Module key and half-open interval in units of the platform, comparison | line lookup |
| source/cursor | Line breaks, offsets in bytes of UTF-8 and in units of the platform, and line starts. Restore the positions and lines from a mark | token classification |
| source/position | `Lines`, where the lines of a text begin; `Position(line, column)` or `BeyondScan(limit)` | rescanning missing text |
| source/limits | Source bounds, analysis bounds and evaluation bounds in the public record | spending a limit |
| source/external | The contract of an external operation, with its conditions and reasons for refusal in `OperationSupport`, and the device facts of an external class in `DeviceClass` | who stated it |

| File | Owns | Excludes |
| --- | --- | --- |
| platform/bits | The high and low halves of `NumericBits` | Selecting an arithmetic policy |
| platform/text | Scalar widths, offsets and access to the units of a source | Tokenization |
| platform/vocabulary | Names shared with the host interface | Assigning a diagnostic |

**Modules of the platform.** Text, bytes, exact arithmetic and growing lists come from `platform`. A module in this table has no file in `src`. `bootstrap/declarations.mjs` declares it, and a backend supplies its functions. So it declares only what the source uses.

| Module | Functions |
| --- | --- |
| core | the names of the language that the sources use, the test of a `uint32` that JavaScript supplied, and the refusal of a wrong position |
| list | a growing list: count, read, edit, append, replace, exchange, swap, remove the last row |
| names | texts with dense positions |
| words | the hash of a pair of positions |
| strings | length, slices and search in units of the platform. No order of texts: that of the platform is not the same everywhere |
| unicode | building a text |
| wide | integers without a size limit |
| ieee | the bits of a float |
| input | the bytes and the size of a source that the caller supplies |
| choice | one of two values, for the result of `utf8` |
| utf8 | decoding a source, or the reason why it cannot be decoded |

`src/platform` has four files. `platform/catalog` has the declarations of the modules above. `platform/bits` owns `NumericBits`, the four `uint32` words of a [scalar pattern](details/01-wide-and-packed.md#2-publication-and-abi). `platform/ieee` gives the bits of a float in it, and a scalar keeps its value in it. `platform/text` is for a source text and has the widths of a character, and `platform/vocabulary` for the names of the texts in a result.

**Offsets.** Inside of the compiler an offset of a text counts units of the platform that runs the compiler: units of UTF-16 on JavaScript and .NET, bytes of UTF-8 on Mojo. So reading a text needs no conversion anywhere. Outside every offset and every column counts units of UTF-16, on each platform: in the rows of [part 11](11-interface.md), in `Program.site` and `Program.position`, and in the places that a caller gives. **Reason:** messages, the output of a target and the interface do not depend on the platform that runs the compiler, and editors count this way.

| Question | One answer |
| --- | --- |
| How many units does a character have? | `platform/text`: `unitWidth` on the platform, `width16` in UTF-16, `width8` in UTF-8. `unitWidth` asks the platform for the length of a text with one character, so no provider has a function for it. |
| How long is the whole text in UTF-16? | `platform/text` gives `length16`. It uses the platform length directly on a UTF-16 host. Otherwise it advances by `unitWidth` and counts `width16` without allocating a table of positions. The same test of the host encoding serves conversions of individual positions. |
| Which offset is this outside? | On a UTF-16 platform, `Units(text)` returns the original offset without scanning the text or storing rows. On a UTF-8 platform it records the initial offsets and the offsets after each character whose widths differ. For each lookup it finds the last recorded row at or before the source offset and adds the distance from that row to its UTF-16 offset. |

A place is converted where it leaves. Each pass that gives places away makes the `Units` of a text once, and drops them at its end. So its cost grows with the texts and not with their number of places:

| Place | The pass and what holds the `Units` |
| --- | --- |
| of a finding | `Reports.rejection`: `Places` of project/places for the sources, `MadePlaces` of diagnostics/made for the texts of `code` |
| of a limit | `Reports.limit`: `Extents` of source/catalog, and `MadePlaces` |
| of a wanted module | `Collection.open`. The rows are sorted by their places, so it has the `Units` of one file at a time, and makes none for a file without a row. A target asks after each answer, and the files that are answered cost nothing again |
| of a node of a program, and the lines of its modules | program/assembly/compile gives `Syntax.offsets()` to both functions of program/applications/sites |

The place of an entry of `autoImport` comes from the caller and goes back to it. The compiler does not have the text of the settings, so it never uses the place as an offset, and nothing converts it. The common library implements `offset8`, `at8`, `offset16` and `at16` in `libs/common/src/text/positions.ts`. The two `offset` methods use `Position.offset` and the two `at` methods use `Position.at` to convert between text positions and UTF-8 or UTF-16 offsets ([part 18](18-text-and-maps.md#2-places-in-a-text)).

The catalog keeps its key when discovery takes a unit. Two instances may use the same module name. The logical path identifies the module within its package. Resolve relative imports from the physical file path under the source folder. Display the diagnostic path to the user. The key stays the same for every spelling of an import.

## 3. Diagnostics

| File | Data and work | Excludes |
| --- | --- | --- |
| diagnostics/input | Field, module or encoding failure and its public issue | looking up syntax |
| diagnostics/admission | Inventory costs and the first input failure or refusal | body diagnostics |
| diagnostics/dimensions | Names of dimensions and chargeable operations | counters |
| diagnostics/counter | Ceiling, consumed count and checked debit | deciding what to charge |
| diagnostics/charge | Inventory, decode, source or evaluation site with its request chain | rendering |
| diagnostics/refusal | Usage, reason, requested amount and charge of the first refusal | subsequent failures |
| diagnostics/codes | Unique codes, ordering priority and required payload | allocating a finding |
| diagnostics/detail | Plain code, expected value, actual value, difference, name, decorator, unsupported syntax, missing member, fault, or advice: what to write in this case, with the expected and the actual value if the code has them. `Term` is a type or a token there: the word of its kind for programs, and how the source writes it | unrelated optional fields |
| diagnostics/finding | `Finding(span, detail, evidence, requests)` and constructors per shape | formatting text |
| diagnostics/reports | Charge, retain, commit and discard findings. Sort by source order, position and priority | undoing real work spent by a failed candidate |
| diagnostics/withheld | Findings of a check that is made once and was made in a trial. Keep them there, and report them outside of one | deciding what is checked again |
| diagnostics/location | `SourceIndex` resolves a span to path, line and column, and to the offsets for the caller | owning a tree |
| diagnostics/diagnostics | Public collection of detail, primary location and related sites | mutable analysis state |

Speculative angle parsing restores the scanner, event suffix, provisional findings and syntax node count together. Candidate trials retain their actual work charges. Replaying control flow drops provisional findings. Keep findings until the check that owns them discards, withdraws or commits them. A nested check must still see its own errors when an outer check has more than the diagnostic budget. Charge diagnostics only on the outermost commit or when reported outside a trial. A refusal survives every discard. A zero debit and an exact fit succeed.

Order findings by the span shown in the source, then by their span inside any generated text, then by code priority. For equal findings at that point, show one without a related place first, then order by the first related span. Preserve arrival order on a tie. Show the related place and its trail before the requests for an instance. Skip the first request if the primary or first related span already names it. This leaves each later step of the request chain intact.

## 4. Syntax

| File | Data and work | Excludes |
| --- | --- | --- |
| syntax/tokens/terminals | Unique terminal labels for token tests and diagnostics | decoded text |
| syntax/tokens/token | Terminal, escaped name or quoted string | interning |
| syntax/tokens/escapes | Escape decoding and first invalid range | accepting an invalid name |
| syntax/tokens/numbers | Radix digits, separators, fractions and exponents | rounding |
| syntax/tokens/punctuation | Punctuation and contextual angle splitting | expression precedence |
| syntax/tokens/characters | Which characters begin a name or stand in one | the table |
| syntax/tokens/name-rows | The table of these characters, written by `scripts/letters.mjs` | deciding |
| syntax/tokens/scan | `Scanner` with current token, its start and end, trivia line break, the number of open braces and restorable cursor | grammar recovery |
| syntax/grammar/grammar | Keyword, reserved name, binding and member rules, expected and unsupported diagnostics | selecting a declaration |
| syntax/grammar/left-out | What to write instead of a form of TypeScript that the language does not have. The expected token, the production and the token there decide | what follows, and names |
| syntax/grammar/lookahead | Preview of a parenthesized head, of `async` before an arrow, of a conditional colon, of an extent after `new`, of an assignment to parts, and of a loop over items | keeping speculative events |
| syntax/grammar/precedence | Prefix and binary choices, open delimiters, reduction and coalescing restrictions | value semantics |
| syntax/tokens/assignment | Assignment token to assignment operator | desugaring |
| syntax/tokens/operators | Numeric operations and the overloadable subset. The integer-only set is the shifts, bitwise AND, OR, XOR and complement | resolving overloads |
| syntax/tokens/modifier | The places of `async` and `*` | validating the result type |
| syntax/tokens/leaves | Name roles, primitives, static atoms, modifiers, literals, loop exits, and the cases `null` and `default` | universal form tags |
| syntax/tokens/declaration-roles | Routine, contract, parameter, list, link and sequence choices | type lookup |
| syntax/tokens/operation-roles | Separate unary, binary, assignment, evaluation and local choices | precedence or checking |
| syntax/nodes/children | `Child(offset).of(parent)` and `Siblings(first, count)` | absolute file placement |
| syntax/nodes/node | Node and name identities | storing a row, type or binding |
| syntax/nodes/production | `Production` union, module, identifier with name id, quoted text and path, and the modifier of a function | reverse projection to a tag |
| syntax/nodes/declaration | Routines, fields, constructors, classes, interfaces, aliases, module constants, parameters, links and decorators | inferred declarations |
| syntax/nodes/type-syntax | Application, array, signature, union, group, sequence, binder and negative argument | normalization |
| syntax/nodes/expression | Operand edges for unary, binary, conditional, member, index, call, construction, array literal, spread, record literal, field value, template and arrow | selected operations |
| syntax/nodes/statement | Local, assignment, branch, `switch`, loop, protection, handler, exit and block edges | control-flow facts |
| syntax/events/events | Postorder `Completion(data, span, width)`, pending roots and child view | translating a tag to a production |
| syntax/events/declaration-data | Place declaration edges using slots supplied by the grammar | recovering roles from child cases |
| syntax/events/type-data | Place type edges and ordered argument runs | interpreting children or binding |
| syntax/tree/expression-data | Place operand edges and summarize literal operands | inferring operand roles or folding constants |
| syntax/events/statement-data | Place local and assignment edges | recognizing a clause by its child case |
| syntax/grammar/modules | Import and export lists, aliases, type markers and paths | forwarding |
| syntax/declarations/declarations | Top-level grammar and brace-aware recovery | following imports |
| syntax/declarations/members | Callable headers, bodies, decorators and class members | validating conformance |
| syntax/grammar/types | Type grammar, constraints, record types, which are also the maps of origins, and static arguments | deciding whether a type is permitted |
| syntax/expressions/operands | Primary values, arrow inputs, call-angle trials and constructor targets | ranking candidates |
| syntax/expressions/expressions | Iterate pending operators and questions. Resume after a block arrow | recursive descent along a flat chain |
| syntax/declarations/statements | Statement grammar, loop and protected edges, line breaks and the reader for a complete expression | reachability |
| syntax/events/builder | Commit complete items in preorder, intern spellings, record child offsets | guessing a production from its children |
| syntax/events/file-tree | File-local columns of the nodes, keyed production table, path offsets and spellings | assigning global ids |
| syntax/events/file | Parsed file and its placement with node and name bases | resolution |
| syntax/tree/tree | Global traversal, spans, definitions and typed production lookup | projecting a form for new consumers |

Discovery orders the files in force by module key, then the common forms they replace by key, then the source of the language. Binding can withdraw the last file if unused without renumbering any other file. Computed texts follow in order of creation. Each belongs to the module of its `code`.

A node has no object of its own. `FileTree` keeps the start and end of its text, the width of its subtree, its first child and its number of children in five columns of `uint32`. All nodes of a file have the same module, so `span(index)` makes a `Span` from the module of the file and two columns. The tree lives until the program is complete, because every later finding needs its spans. With one object for each node and one for its span, it was the largest part of the front end's memory after the bodies.

Closing a production consumes a suffix of roots. For a child ending at postorder position `end`, its relative preorder offset is `end + 1 - width - first + 1`, where `first` starts the parent's child forest. The grammar records optional slots as it consumes them. For a loop it records the initializer, test and update slots independently, including absence. For a call it records the type-argument slot before scanning ordinary arguments. A single-child body of `for (;;) work()` has no initializer. The last child is always the body. No earlier production gets renumbered when a preview is discarded.

`source/cursor` recognizes LF, CR, U+2028 and U+2029 as line breaks. CR followed by LF counts once. The scanner uses the same test in trivia and patterns, and the escape reader uses it for continuations and [templates](18-text-and-maps.md). A physical line break in a template gives one LF. An escape such as `\u2028` gives the scalar it spells.

Before a call trial, the scanner skips a run of comparisons that cannot close with `>` followed by `(`. It restores the cursor after this preview. The grammar commits only if a type argument list parses and `(` follows it.

A member modifier chosen by a same-line preview has a readable token after it. The same holds for the first token inside the parentheses of an arrow. A lexical error there prevents that choice in the first place. Preview makes no claim about later tokens, for example the token after the star of a generator method.

When a routine needs a body, a semicolon or the end of the file in place of the opening brace gives SYN04 there, with the name of the routine as the related place.

After a syntax error, resume at a declaration start outside the braces of the failed item, or after a semicolon there. A closing brace can belong to a list whose path still follows. A word after it need not begin another declaration. In recovery a contextual start such as `type` or `async` needs the following word on the same line. A parameter called `type` before a colon, or an argument `async` before a closing angle, cannot start a declaration. Unsupported punctuation is a token with an end, so recovery can pass it too. Continue reporting lexical errors until the input ends or a limit stops the scanner. Advice belongs to the production that can use it. For a colon or assignment in place of a parameter list, suggest a method in an interface. Only an ordinary static member of a source class may suggest a class constant instead. In particular, `private` for `#` applies at a class member. The expression reader recognizes an unsupported comparison sign after its left operand. A closing token expected by a caller cannot decide this, since the same token can follow a type or a field name. Advice about a statement at module level must also be true for a stray closing brace. A lexical error gives no token for a second grammatical finding at that place. In particular a label followed by such an error gives no LOOP04 for a missing loop.

## 5. Names

| File | Data and work | Excludes |
| --- | --- | --- |
| names/modules/paths | An address for each path and library name, its answer (already final for a reserved name), and what a missing answer reports | filesystem probing |
| names/modules/relative | Logical segments and relative source suffix | crossing a package root |
| names/declarations/language | The text of the source of the language in its parts, its module, and the contract of its functions | which programs have it |
| names/declarations/standard | The number types, library types and capabilities of the language | type interning |
| names/declarations/core | Index the names of the language by spelling with their home module, type and value roles | inferring a standard operation from a user name |
| names/modules/discovery | Reached modules, parsed files, their requests, and the order of the files at the end | reading rows of the caller |
| names/bindings/closure | The files of the roots and the file behind each import. Lend the one core catalog to discovery and transfer it once to the bound declarations. | finding the files |
| names/modules/components | Iterative visit, low links, component order and limits | resolving symbols |
| names/declarations/declaration | Declaration rows, ids, lists and name queries | type information |
| names/declarations/symbol | Closed type and value targets, families and static input alternatives | candidate choice |
| names/bindings/heads | Record declaration names, namespace heads and overload membership | comparing signature domains |
| names/bindings/members | Fields and slots, instance and static members, [constants of a class](13-modules.md#constants-of-a-class), operator groups, and the families of constructors, methods, static functions and of members without a body, also without the private ones | receiver typing |
| names/modules/links | Collect requests and resolve forwarding groups by component | per-use lexical shadowing |
| names/bindings/locals | Visible heads, shadow log, scope exit, and names that are declared twice in one region | flow liveness |
| names/declarations/captures | Ordered uses through intervening arrows and lexical receivers | deciding copy, borrow or escape |
| names/bindings/arguments | The bounds and the default of a type parameter, how many arguments a use writes, and how many it needs | forming a type |
| names/bindings/inputs | Bind type parameters, static inputs, origin names and wildcard sites | evaluating an extent |
| names/bindings/selectors | A function name with the types of its inputs as written, without blanks, for a selector in a statement about native code | Which overload a call takes |
| names/modules/resolution | The answers of the resolver for each occurrence, and the expression inside its parentheses | finding them |
| names/resolution/resolve-names | Walk occurrences in source order and record type and value answers | skipping unreachable code |
| names/resolution/type-order | Iterative dependency order for aliases, constraints and default types, with their circles, and which names leave arguments out | rejecting a recursive function |
| names/resolution/scopes | `bindProject`, immutable queries over the finished tables, pairing resolved types by export then local name for form comparison and AST order | modifying a declaration in a later stage |

- `DeclarationId = Id<Declaration>`. A row identifies its definition, name, optional parent and extent. A field's slot belongs to its containing class. During resolution, `Region(owner, root)` pairs the declaration with its lexical root. `LexicalNames` restores shadowed names at the end of each region. Each occurrence indexes its enclosing declaration in `Resolution.owners` and keeps its resolved binding. The lexical stack ends with resolution. The `ScopeId` of part 0 belongs to a lowered body.
- A value symbol is a function family, class value, module constant, standard declaration, absence, local site, parameter slot or static binder. Each case carries just its target. A family retains source order and a distinct exported subset. A type target denotes a declaration, a binder with owner and slot, or a standard declaration. A name can have both targets. Unresolved, failed and resolved forwarding groups are distinct.
- A core declaration has an identity, spelling and meaning. A numeric name carries its domain. A library constructor names its family. A capability carries its requirement. Operations, decorators and access words have their own choices. Standard lookup decides identity. Types decides what is legal for that identity.
- The catalog supplies the exports of each [language module](../../../../../docs/language/LANGUAGE.md#names-of-the-language). Export `Task` for the task type. A missing named export still gives LINK03. The JavaScript declaration reader owns platform conversion.
- A decorator must denote the language’s `reference` on a class or `drop` or `finish` on a method — otherwise the name gets BIND05 unless a broken link already accounts for it.
- Resolve edges before walking bodies. A type-only edge drops the value and retains the site for a later value-use error. An unresolved cycle keeps its ordered evidence. Do not look for a broken edge among the names of the language. For a list without a path, look for a declaration or import in the file, then an automatic import ([part 16](16-our-libraries.md#3-ambient-modules), M3 and M10). Only a name that needs an ambient export can wait for it.
- A file that passes on exports through a star assigns each spelling the number returned by interning it. A failure to store the spelling cannot silently remove an export. Only a value can lead to the function `ast` in a computed body. Its declaration in the source of the language identifies it even under another name.
- Collect all links of a component before resolving its groups. The stack contains exactly the active groups. A request for a waiting group starts it and leaves the request in place. A request for an active group closes a cycle (LINK04 at the request, related to the first binding of the group). This holds also for a request through an ambient module. A group leaves the stack once all its links have answers or findings.
- A potential static argument retains both its type binding and its value source until the selected binder decides which it wants. Names binds a literal, a static parameter, a constant declaration or an immutable local and retains any field path. Preserve ordinary namespace resolution. In `new T[expr]()` parse each extent as a value expression with its source range and bind its reads like those in `comptime(expr)`. Keep the type grammar in annotations and angle brackets.
- A missing name keeps its binding finding. KIND03 is for a place with no possible static value of the required kind, including an invalid binder domain. A value that cannot be calculated or does not fit follows [part 7](07-evaluation.md#values-required-by-types). An unbound underscore outside a wildcard position has BIND02 alone. Each capture records the occurrence, root and intervening arrow if present.

## 6. Types

| File | Data and work | Excludes |
| --- | --- | --- |
| types/domains/integers | Exact decimal digits for integer text and out-of-domain findings | deciding the destination type |
| types/domains/domains | Numeric and primitive domains, library arity, atomics and conversions | resolving a spelling |
| types/relations/keys | which types are keys of a map, how a key is passed, and whether an operation exists for a type | reporting a wrong key |
| types/domains/operators | Arithmetic policy, scalar faults and selected numeric and comparison descriptors, and the operator behind an order | syntax lookup |
| types/builtins/orders | Atomic element domains and legal order combinations | target capabilities |
| types/builtins/operations | One constant for each operation of a type of the library: how inputs are passed, whether it fails, what it does with elements | names of members |
| types/rows/type-names | Display names for types and scalar domains | equality by display name |
| types/relations/type-text | the text of a whole type for people, also of an open one; it asks for the names of declarations | identity |
| signatures/relations/declared-text | the text of a type before there is a program, for a finding | identity |
| types/rows/carrier | Storage, cell and word kind with element id | wrapper recognition |
| types/rows/type-rows | Type cases, interned row, typed ids, argument ranges, access and partition | constructing a second identity from an ordinal |
| types/rows/sequences | Intern ordered runs of type ids and parameter modes | sorting callable inputs |
| types/formation/static | Fits known integers into the required domain of a static input and retains open conversions | ordinary conversion or overload selection |
| types/formation/formation | `Types` owns the arena, canonical keys and primitive identities, and gives the members of a union | interpreting annotations |
| types/rows/unions | Flatten, remove bottom, order and deduplicate arms | permitting void in a written union |
| types/rows/environments | Substitution environments keyed by owner, self and ordered actuals | lexical scopes |
| types/relations/requirements | Value-position obligations, pending forwarding edges and rollback of speculative obligations | type construction |
| types/relations/substitution | Bind, expand, specialize and rename domains with an explicit work list | reranking a selected function |
| types/formation/bounds | Binder constraints and implication | collecting source claims |
| types/builtins/open-numbers | `NumberSet`, the numeric types of a bound in their fixed order; `OpenNumber`, a written number with the bits for each member; `OpenOperation`, an operation whose numeric type is a parameter, and its closed form | forming the set from a declaration, the rules of typing |
| types/rows/origins | Result modes, source terms and interned result bindings | guessing a caller's place |
| types/relations/origin-projection | Project paths through actuals, fields and union arms | flow checks |
| types/relations/relations | Identity, bottom, inclusion, compatible absence, copy and plain storage requirements. A copy query walks only records and unions, charging each distinct composite once in field or arm order. Other types answer directly. | implicit numeric promotion |
| types/relations/patterns | Possible and certain matches, matched and residual partitions | flow updates |
| types/domains/literals | Read the unsigned magnitude, radix and signed exponent | choosing an expected type |
| types/domains/numbers | Read signed decimal text. Apply the sign and encode literal bits at the destination width with ties to even; the width of a number type, and whether one integer type has every number of another. A backend uses these answers too | host-number coercion |
| types/domains/arithmetic | Calculate, compare or convert in the selected domain, return value or fault | target-specific operations |
| types/domains/value | Exact scalar values and their domains | closed constants, which are in `core/storage/constant` because one can be a function; mutable evaluation frames |

A type classification (`Kind`) is a typed position in one fixed vocabulary. Its first
rows are the numeric domains in the order used by number sets, followed by
the library families and then the builtins. The two open forms, a variable
and an application, are together at the end. The standard declarations own
the numbers and library families. The type domains own the builtins and the
classification queries. Compare positions, use the numeric position as the
bit index, and use the family position directly for interning. Look up a
spelling or a label only when needed. A position is internal to the compiler.
It does not replace any part of an interned type or appear in output.

The text of a static argument shows the boolean or the whole decimal integer in its domain. For example, the bits `0xff` mean `-1` in an `int8` argument and `255` in a `uint8` argument. To give the same text for every file order, `settledType` shares the remaining budget equally between union arms and sorts their texts once by scalar order with `OrderedPositions`. Both writers put `null` last.

A binary64 midpoint needs at most 768 significant decimal digits. Even in the smallest binade, its numerator has at most 54 bits and its denominator is at most 2 to the power 1075. Converting to decimal multiplies the numerator by at most 5 to the power 1075. Thus 800 significant digits and a bit saying whether any omitted digit is nonzero suffice for all four formats. Beyond a decimal scale of 1200 in either direction, a nonzero retained magnitude must overflow or round to zero.

`types/domains/numbers` selects the fraction length and exponent bias by domain. These pairs are 10 and 15 for `float16`, 7 and 127 for `bfloat16`, 23 and 127 for `float32` and 52 and 1023 for `float64`. Literals and integer sources use the exact ratio once. For arithmetic, `widen16` preserves every finite value in a binary32 encoding. The evaluator uses its existing binary64 operation and passes the original result bits to `narrow16`. The high word contains every retained digit and the first omitted bit. The other bits, including the low word, distinguish a tie from a value above it. This also handles subnormal carry and conversion from `float64` without an intermediate rounding.

`TypeId = Id<TypeRow>` indexes an interned row with its shape and derived facts about open variables and patterns. The row stores the shape directly. Static values keep the domain id and the exact bits. Class and interface applications have separate keys. A callable's input types determine its overload domain. Passing modes also enter the callable's identity. The parameter mode uses the corresponding access of a local. A result binding has a typed id and an ordered set of providers. Each provider names a parameter or receiver, whether the loan is carried, and the input depth. `Type` is the union of the following shapes.

| Shape | Identity |
| --- | --- |
| Primitive or wildcard | Named primitive or the pattern hole |
| Self, variable, constructor | Owner, with arity for a constructor. A variable adds the binder slot and whether it stands for a missing argument of a call |
| Static value | Domain and exact scalar bits |
| Open calculation | Request site and required domain, also the receiver if projected. For a conversion, the original term and destination domain |
| Class or interface application | Declaration and ordered actuals, preserving nominal identity |
| Library application | Constructor and ordered arguments including static extents |
| Open application | Head and ordered actuals |
| Callable | Ordered input type and passing-mode pairs, result type and result binding |
| Union | Ordered distinct non-bottom alternatives |
| Record | The set of the names of its fields, and the types of the fields in the order of the names |

In a recursive call `swap(b, a)` inside `swap<A, B>(a: A, b: B)`, the caller knows `A` and `B`. What the call asks for at these two slots can be `B` and `A`. Answering the call must leave the caller’s parameters alone.

For a given owner and ordered arguments, `Environments` keeps separate substitutions for declared parameters, claims with their self type, answers to a call and local calculations of a body. The last have slots of their own starting at zero. Look up the substitution before retaining its argument range. A hit adds no slots.

`Types` returns an existing id on an equal key. Exact pair indices and interned prefixes are implementation details. A storage index never selects a type case. A singleton union returns its member. Reject invalid written constituents before simplifying. Substituting two variables to one type can collapse two arms. Keep the original occurrence and its source span for checks in part 5.

`signatures/inputs/origin-paths` lists for each class the paths at which a value of it can hold a loan. It reads the written types of the fields. A path ends in one of two ways:

- *At a loan*: a borrow, a function or an interface value. Every value of the class can have one there, whatever its type arguments are.
- *At a type parameter.* Then the actual type answers. `Box<T>` with a field `T` holds a loan if `T` does.

Below a list, an array, a map or a union the path is **opaque**: no step says which element or arm it is, so everything there shares the path of the container. `types/domains/domains.insideAt` says for both readers, this one and the one for closed types, which library types have values inside and where their type stands. An opaque path keeps what is below it apart by these two ends. If there is a loan, the path ends at a loan. If there are only type parameters, the class has one row with this path for each parameter, and each row names its parameter. So `Stack<T>` with a field `T[]` holds a loan as `Stack<() => int32>`, and `Stack<int32>` holds none. For `(T | (() => int32))[]` there is always one.

```ts
class Stack<T> { items: T[]; constructor() { this.items = []; } }
function same(s: owned<Stack<int32>>): Stack<int32> { return move(s); }                    // no loan in it
function late(s: owned<Stack<() => int32>>): Stack<() => int32> { return move(s); }        // the result has the loans of s
```

A field of type `F<T>` has a row without the name of a parameter, because only the applied field type answers ([part 5](05-generics.md#2-bindings-and-identity)).

Below a container the walk does not enter the classes that it meets. It asks `signatures/inputs/loan-contents`, which knows for each class and each alias what a value can have inside, at whatever depth: a loan, a value of which type parameters, or a value of a type like `F<T>`. These answers depend on each other, because a class can contain itself through a container, also with other type arguments. So they are found together, before the layouts, and grow until nothing changes. A type that is used with arguments passes on the arguments whose parameters it has inside.

```ts
class Tree<T> { value: T; kids: Tree<T>[]; }                    // has a T inside, so `kids` has one too
class Mixed<T> { value: T; next: Mixed<() => int32>[]; }        // has a loan inside, even as Mixed<int32>
class Turn<T, U> { value: T | null; next: Turn<U, T>[]; }       // has a T and a U inside
```

A class whose answer is nothing has no paths at all.

`types/relations/origin-projection` expands the paths of a closed type. The fields of a record have a step each, as those of a class. An opaque part expands each type once, and a second time would add nothing. That is also why the expansion ends. A class that contains itself by value is SIG06, and a `@reference` class has no paths. A class can still contain itself through an array of length 0, as `Tree<None>` does with `type None<T> = T[0]` and a field `F<Tree<F>>`. Such a way back goes through the array, so it is opaque.

`ResultBinding` records result access and ordered origins. Each origin names receiver or parameter, access, path extent, and any carried projection. Substitution projects both type and binding. Failed speculative obligations rewind to their mark without deleting canonical types used by other headers.

A scalar carries its domain and exact bits. Constants distinguish scalar, text, bounded index and aggregates with typed component identities. A source literal can await an expected type. Its syntax node already provides a stable identity. A static argument is interned in the type store with its domain. An ordinary typed value goes into the core constant pool during lowering. A runtime location or an unfinished aggregate cannot become a published constant. Interpreter frames, unfinished aggregates and runtime locations do not exist in the type store. Part 7 defines the evaluator over core constants.

Whether a type can be copied, holds a loan or can go to another thread is asked where the compiler needs it, by `signatures/types/capabilities`, `signatures/types/storage` and `signatures/types/threads`. There is no table with the answers for a backend. A backend that needs one builds it from the layouts of `Program`, because what counts as a plain copy depends on its representation.

**Absence.** Only `null` denotes absence. The scanner checks reserved
identifiers after decoding escapes. Report SYN14 on a reserved name.

**Qualified value types.** Parse a sequence joined by `&` before `|`.
Array suffixes bind within each part. A function's result extends to
the right, so parentheses enclose a function before a qualifier. Keep
the existing separate list for bounds on type parameters. Resolve
the markers by declaration identity. Apply [part 9](09-concurrency.md#qualified-values)
to the resolved operands. Report BOUND01 on an invalid qualifier or base
including `void & Send`. In the latter case explain how to parenthesize
the function. Resolve `ThreadBound` only as a class marker from `lang:capabilities`.

**Thread claims.** Resolve `Unsafe` as a type-only marker of `lang:unsafe`
by declaration identity. Only a class claim may apply it, to an unadorned
thread capability followed by zero or more [conditions](09-concurrency.md#class-claims).
Each condition binds one thread capability to one type binder of the owner.
Resolve both by identity. Reject a static or constructor parameter, a concrete
type and a nested application with CAP01. A repeated condition is idempotent. The ordinary claim and its wrapped form have the same
duplicate key, the class and the inner core identity (BIND01). A wrong
marker argument or missing argument in a claim is CAP01. A user interface
of the same spelling keeps its ordinary meaning. No interface conformance
entry or runtime expression results from a core claim. Collect trusted
facts in the type bounds by class and capability before checking any
application. After field annotations and bounds are available check plain
claims as specified in [part 9](09-concurrency.md#class-claims).

**Plain storage.** The core declaration `Plain` names a capability of its
own. `types/formation/bounds` records it on a parameter or a class. A
numeric bound supplies it too. `types/relations/relations` checks a number
directly, a parameter or class by its grant, a record by its fields, and
a fixed array by its element type. Use the same charged, nonrecursive walk
as for copy requirements, visiting each distinct composite once. A union
does not satisfy this property. No transfer permission follows from it.
Before origin inference, `signatures/inputs/numeric-bounds` marks every
parameter with this requirement, including in an intersection, as unable
to carry a loan. The same fact applies after formation. An open Plain
parameter cannot denote absence, a union or a value containing loans.
Its release cannot run a hook or fail.

`signatures/types/capabilities` collects the class claim before checking
the fields, independently of any copy claim. Identity and release hooks
give CAP02. A stored loan or a field that is not plain gives CAP03 at its
type with the claim as the related site. For an external class,
`signatures/inputs/categories` also requires a device value without encoding
and plain bounds on every nonstatic parameter. A mismatch gives EXTERNAL02.
Applications, calls and type constructor entries use the same argument
check. Matching a method forbids adding the bound and comparing two
module forms requires it on both sides.

## 7. Signatures

| File | Data and work | Excludes |
| --- | --- | --- |
| signatures/headers/headers | `Headers` construction, declaration order and pass boundaries | checking a function body |
| signatures/inputs/inputs | Typed task identities, states, ordered prerequisites and validated answers | evaluating a constant |
| signatures/types/publication | Declaration records and member evidence | queue operations and pending state |
| signatures/types/named-types | Constructor arguments, built-in and declared type applications from a resolved head | scheduling annotation ranges |
| signatures/types/annotations | Form annotations from resolved sites under an owner, receiver and allowed role | inferring a call |
| signatures/types/ranges | Form one prepared annotation in its written context, before publication or on a delayed body request | Resolving the value of a local |
| signatures/contracts/completed | Queries over completed headers, instance formation and completion of prepared body types | Building declaration records |
| signatures/types/requests | A written range, its context, its delayed static arguments and their active trial | classifying a named application |
| signatures/inputs/type-syntax | Translate primitive, named, grouped, union and callable syntax | looking up raw names |
| signatures/inputs/kinds | Constructor arity, binder sorts, shape and restrictions | value argument inference, forming a default |
| signatures/contracts/defaults | The default of each type parameter once, formed in its declaration, and which names it can use | which arguments a use has written, circles |
| signatures/inputs/static | Typed static literal or a prerequisite | reading runtime values |
| signatures/inputs/loan-contents | What a value of each class and alias can have inside: a loan, or values of its type parameters | paths of fields |
| signatures/inputs/origin-paths | Discover loan leaves in ordered stored paths and actuals | deciding a flow origin |
| signatures/inputs/origins | Eligible source positions, which of them count, complete maps and result bindings | inferring an ambiguous source |
| signatures/types/storage | Inline field dependencies under actuals and positive extents. A type constructor can change a field and a zero extent can remove it, so `Types` queues those applications for a separate check | rejecting indirection as inline recursion |
| signatures/relations/growth | Classes and interfaces that need themselves with a larger type argument each time | functions, whose instances have a limit of their own |
| signatures/types/capabilities | Declared capabilities, plain storage, copy, drop and finish eligibility | computing cleanup |
| signatures/contracts/contracts | Claims, groups and bound entailment | implicit structural opt-in |
| signatures/contracts/scalar-calls | The proved winner for each choice of a finite parameter, by call and open signature ([coverage](details/05-numeric-bounds.md#coverage-of-an-open-call)) | Finding the winner |
| signatures/inputs/numeric-bounds | Before forming layouts, find numeric bounds and Plain requirements and mark these parameters as having no loans | reporting a union that is no such bound |
| signatures/contracts/applications | Validate applications under the required claims and thread bounds | collecting claims or selecting an overload |
| signatures/contracts/interfaces | Required and supplied member pairs, receiver convention, inputs and result after substitution | overload selection at a call |
| signatures/contracts/overloads | Rename binder domains, detect duplicates and validate operator slots | ranking candidates |
| signatures/types/threads | Collect declaration requirements and propagate demands through fields | a second closed-type transfer algorithm |
| signatures/inputs/external | Match operation offsets and validate modes, writes, retention and conditions | loading providers |

### Construction and queries

Within signatures, each arrow points from the importer to its dependency. The structure check enforces this order for type imports as well as runtime imports.

```text
applications -> contracts -> annotations -> ranges -> named-types, requests
named-types -> kinds, types/relations/substitution
completed -> applications, threads, annotations, publication
```

Publication is below all of these files and imports none of them. Annotations keeps the two passes that prepare written positions and form their types. Named types check binder sorts and value requirements while resolving the application. Applications checks claims after collection. Reversing this order would require the complete set of claims to form the types from which the claims are collected.

A declaration, its binder domains and its defaults are different subjects of a header task. A task id indexes a single row. The current state owns the position of the next prerequisite or the terminal answer. Each request identifies the task, the input position, the source site and one prerequisite. An answer to a constant request supplies a static term of the required domain. An answer to a header dependency refers to the completed prerequisite. A failed answer propagates the original cause. The driver retains the active demand stack and gives a cycle its diagnostic. It cannot edit a task row. Completing a task validates the current request first. Compare the task id, position, site and prerequisite itself, including its kind and the requested header id or constant declaration. This applies even when the reply reports failure. A stale answer, a mismatched prerequisite or an attempt to publish twice is an internal error.

Header construction owns the type store, open annotation work, declarations and the task queue. The capabilities pass checks the hook against the completed candidate signature before publication. A completed record refers to its declaration and its type facts by identity. A building header cannot be read as a completed record. The same table backs reads during construction and after publication. Closing construction checks that every required task has an answer and every trial has closed. The completed set gives access to the finished records and canonical types. A query never restarts construction.

A published `Headers` borrows the sealed signature data and exposes queries over the annotation table, substitutions and delayed body requests. It exposes no way to start a declaration task. If no body request remains, discard the working tables at publication. Otherwise keep the prepared kinds, scratch list and requests for the body pass. A later call may still name a type constructor. Whether all its parameters take types belongs to the binder constraints in `types/formation/bounds` and survives either way. A body supplies an ordered list of terms for a prepared range. Check each term against its static domain before assigning any of them. Resolve the range with the original reader. A retry forgets only the ranges completed since its mark, including their closed origin paths. Earlier paths stay available.

An annotation request records a range, the self type in scope, and the use that decides its value restrictions. A delayed request retains the same range and an ordered run of static inputs. A [default type](../../../../../docs/language/GENERICS.md#default-types) is an annotation of its declaration. `signatures/contracts/defaults` forms it once. It adds a row to the applications, and `signatures/contracts/applications` checks it against the bound with the parameters before it as open types. `names/resolution/type-order` has two steps for a declaration: its constraints and the target of an alias, and its defaults. A use always needs the first step. If this step is on the active path, the use closes a circle (BIND03), also when it omits an argument. Otherwise the use needs the second step only when it omits an argument. Defaults on a circle are not formed. A default can use its own declaration with all arguments after the first step has finished. `types/relations/substitution` completes a shorter list: it puts the arguments so far into each default that is left, from the left to the right. `signatures/types/named-types` asks it before a type gets a row, so no later stage knows whether an argument was written, and the site of a finding about such an argument is the application. What reads the written types before any type is formed (`signatures/inputs/numeric-bounds`, `signatures/inputs/loan-contents`, `signatures/inputs/origin-paths`) reads the written default instead, in the frame of the use that leaves the argument out. An application whose place asks for a type constructor is not completed. Typing asks the same operation for the arguments of `new`, a pattern and a claim. A bound [`typefn<[A, B]>`](../../../../../docs/language/GENERICS.md#bounds-for-the-arguments-of-a-type-constructor) declares one hidden parameter for each entry, with the bounds of the entry. It belongs to the declaration of `F` and has a position behind the parameters that are written, and no source can name it. All entries of `typefn<N>` are one hidden parameter without bounds. An entry names no type parameter, so its bounds are the same in every use, and no environment is needed to read them. The three questions about entries are then questions that exist. `F<X>` binds the hidden parameter to `X` and checks its bounds, as an application of a class does. A class fits if the hidden parameter itself fulfils the bounds of the parameter of the class. For numeric types this is the comparison of two sets that every bound uses ([part 5](details/05-numeric-bounds.md#9-bounds-of-numeric-types)). A method takes every constructor that the method of its interface permits if the entries go the other way: each hidden parameter of the method fulfils the bounds of the entry in the interface. `signatures/inputs/kinds` reads the entries and gives them their bounds, and `signatures/contracts/contracts` adds the claims and the shape, as for every parameter. `signatures/relations/constructor-bounds` asks the first two questions when all headers are there, and `signatures/contracts/interfaces` the third one. In a text of `code` the name `F` stands for a class already, so `F<X>` is checked as an application of this class. Forming a named application has its own owner because the same binder checks apply after a delay. Applying arguments to a type that takes none gives SIG04 at the name, also for an ordinary type parameter, an interface in a claim or a transfer capability. A callable groups its parameter list, receiver and result at the written signature. Origin selection uses that group and one path at a time. Conformance compares a required and supplied member under a particular pair of environments. Application checks consume these facts after collection. Helpers that take bindings obtain syntax from those bindings.

When several inputs can supply a loan in the result, `signatures/inputs/origins` gives ORIGIN01 with the forms for naming its origin. For a function or interface value, including one inside the result, add “If it keeps the value, take the input as `owned<T>`.” if an input is only read. The loan path of section 6 identifies that value. A direct borrow or a type parameter alone gives no such advice. The hint does not change which inputs count.

### Task protocol

A header task has a declaration and a list of prerequisites. Resolve declaration heads before their applications. Schedule alias dependencies before expansion. Keep header and domain completion separate when a constant is required. Complete a task once. An unavailable prerequisite has a source site and a reason. It never silently substitutes a default value.

Open work lives in `HeaderTasks`. Asking for a task yields `Finished(header)`, `Pending(task, position, input)` or `Failed(reason, site)`. The prerequisite names an earlier header or a constant request and the source that caused it. The failure keeps the originating diagnostic or refusal. The program driver obtains the answer and calls

```text
complete(this: mut<HeaderTasks>, bindings: Bindings, key: HeaderId,
         reply: PrerequisiteAnswer, reports: mut<Reports>) -> HeaderState
```

Only the currently requested prerequisite can advance a pending task. Another unresolved input yields a new pending state. A finished or failed task is terminal. A completed record is made once and never changes. `Headers` is a loan of the set of these records. The driver owns the remaining tasks and takes the next loan after new results. The working data beside the records, such as substitutions, delayed requests and claims, belongs to the tasks, can change through a mutable loan, and lives as long as the tasks. The program driver schedules `NeedHeader` for an outstanding declaration and `NeedResult` for an inferred result before typing the dependent use. A cycle in demand for an inferred type is CONST01. A request for the same unfinished value during evaluation is CONST02. The driver reports the request chain once. No consumer of the query can observe the pending state.

The result maps each declaration to its applicable header. A callable records its binder shape, receiver if present, ordered inputs with read, mutable or owned modes, result and origin binding. An aggregate records its type, field slots, claims and hooks. A field has its declaring class, declared type and access. The header of a field says whether the field is `readonly`; typing and `program/types/layouts` read it there. The header of a function has the marks `async` and `*` that its result was checked with, and `program` makes the `BodyForm` from them. Component lookup checks that the field belongs to the receiver before reading a type. Supplying a non-class receiver, a non-field declaration or a field of another class is an internal caller error. A grouped access annotation and its application use the same convention, recorded during authorization. The published lookup needs only the annotation id. An alias retains its binders and translated target. A constant has a declared or pending type. A method match retains both declaration ids and the substituted requirement. A provider binding retains its external slot.

First form the headers and their origin layouts. Check applications and inline storage under substitution. Check the public requirement against the complete candidate set. Reject duplicate domains after binder renaming, invalid operator ownership and incompatible hooks. Validate `Task` and `Sequence` returns and the input ownership required by a generator. Resolve each external against the exact admitted operation.

## 8. Queries for later parts

These queries belong to compilation. A query on a mutable type store may intern a canonical primitive or receiver environment. Grouped names share the stated input or result. A question mark means optional. Collections are read-only and indexed in source order unless the type defines a canonical order. Construction and task management stay private to their stages.

| Owner | Query | Result |
| --- | --- | --- |
| Syntax | `count(), nameCount(), fileCount(), definitionCount()` | Number of rows in each domain |
| | `file(position), fileOf(node)` | Placed file |
| | `production(node)` | Production with relative edges |
| | `span(node)` | Source span. `project/places` resolves a diagnostic location with `Places.location(span)` |
| | `subtreeEnd(node), childCount(node)` | Exclusive end or number of direct children |
| | `child(node, position)` | Child node id |
| | `definition(position), definitionEnd(position)` | Definition node or exclusive end |
| | `containingDeclaration(position)` | Parent declaration position? |
| | `nameId(node, identifier), spelling(node, identifier)` | Project name id or decoded spelling |
| | `items.placed(definition), items.at(position)` | Optional position of a described item and its admitted row |
| Bindings | `syntax(), coreType(site)` | Syntax and the optional standard declaration of a type use |
| | `count(), declarationAt(position), declaration(id)` | Declaration count, id or row |
| | `ownerOf(node)` | Enclosing declaration? Lexical scopes are local to name resolution |
| | `typeTarget(node), value(node)` | Resolved type target? or value symbol? |
| | `staticInput(node), originTerm(node)` | Static source? or whether this use names an origin |
| | `instanceMember(owner, site), staticMember(owner, site)` | Declaration id? |
| | `fieldCount(owner), fieldAt(owner, slot)` | Field count or declaration id |
| | `operatorFamily(owner, operator), overload(family, position)` | Family? or declaration id |
| | `captureCount(arrow), capture(arrow, position)` | Count or capture use |
| | `exportSite(name), exportedValue(name), decorator(id)` | Export site?, value symbol? or standard decorator? |
| | `exportValueSite(name)` | Name of the value export or its star in this module. With no separate export, use the declaration name. |
| Types | `count(), at(type)` | Row count or interned row |
| | `primitive(domain)` | Canonical primitive id |
| | `argument(type or range, slot)` | Actual type id |
| | `input(signature, slot)` | Input type and passing mode |
| | `resultBinding(id)` | Access and origins |
| | `alternative(union, slot)` | Member type id |
| | `receiverEnvironment(receiver), substitutionArgument(environment, slot)` | Substitution environment or actual type |
| | `open(type), patterned(type)` | Presence of variables or holes |
| | `bounds` | Declared requirements indexed by owner and binder |
| | `staticDomain(term), staticValue(term)` | Domain id if static, exact scalar for a closed argument |
| Headers | `types()` | Type store for the published signatures |
| | `at(declaration)` | Published header? |
| | `typeAt(annotation)` | Formed type id? |
| | `receiverAccess(declaration)` | Passing mode? |
| | `loanAccess(annotation)` | Access convention |
| | `bodyResult(declaration)` | Expected body result type? |
| | `implementation(head, member), requirement(head, member)` | Selected method for a class? or substituted signature for a bound? |
| | `dropHook(declaration), requiresFinish(declaration)` | Hook declaration? or obligation |
| | `rules(id)` | Rules identified by the optional `CallableHeader.external` slot |
| | `at(declaration)` for a `CallableHeader` | Read `signature`, then `Types.parameterCount` and `Types.input` for the callable domain |
| | `component(type, field)` | Declared field type or its closed projection, if available |

## 9. Rules and tests

| Decision | Tested with |
| --- | --- |
| Stable order, pair identity and source position | Collisions, replacement, tied keys, supplementary characters, CRLF and restoration |
| Ordering, trials, work, nesting, capacity and evaluation trail | Exact fit, one past, first refusal and inducing site for each dimension |
| Tokens and recovery, SYN01–03 and SYN05–11 | Escaped names, invalid literals, mixed line endings and the next declaration after an error |
| Declarations, SYN03–06 and BIND01 | Type-only aliases, computed keys, duplicate decorators, starred forms and missing bodies |
| Expressions and statements, SYN03, SYN06 and SYN12 | Ambiguous arrows, discarded type arguments, line breaks after return, throw and yield, all eight optional for-header combinations, deep and flat inputs |
| Reachability, components and forwarding, LINK01–06 | Package escape, conflicting routes, cycles, concealed exports and type-only value use |
| Names, BIND01–05 | Shadowing, receiver and arrow captures, overload heads, alias cycles, unresolved sites and core identity |
| Type equality, substitution and partitions, SIG01, SIG02, SIG05, SIG10, SIG11 and SIG12 | Ordered modes, context-renamed binders, union normalization, absence, wildcard and storage restrictions |
| Numeric semantics | Signed minima, exact rounding, checked and wrapping arithmetic, conversion and comparison |
| Binder sorts, arity and storage, KIND01–03, SIG03–04, SIG06–10, RESOURCE01 and BIND01 | Wrong atomic domain, a default in the wrong place, for a wrong bound or in a circle, forbidden wrappers, invalid self, recursive fields and equal overload domains |
| Publication of headers | A declaration with no delayed body input releases its working tables. A local type with a computed extent keeps them. Both retain the binder constraints. |
| Origins, claims and operators, ORIGIN01, CAP01–03, BOUND01, BIND01, IMPL01–02 and OP01–03 | Nested origins, exclusive views, forwarded constraints, member matching and operand ownership |
| Hooks, suspension, providers and storage, DROP01, FINISH01, SUSPEND01, EXTERNAL01–03 and SIG06 | Invalid hook shapes, generator inputs, provider modes, zero extents and substituted conventions |
| Project boundary, IN01–08 and IN10 | Admission checks, and every double, unknown or contradicting row of a description |

## 10. Limits of depth

The written nesting ceiling is 128. A smaller project depth wins. On default Node and with a 1 MiB process stack and a 512 KiB V8 stack, type applications, grouped types, function types, both arrow bodies, controls, groups, blocks, indices and mixed paths accepted 128 and refused 129 at the inducing token. The refusal reports depth, used 128 and ceiling 128 even when the project requests a larger budget. Flat lists and long left spines do not consume a level per item. Repeat this measurement with each new target.

**Types without an end.** `class Node<T> { next: Rc<Node<T[]>> | null }` needs `Node<T[]>`, then `Node<T[][]>`, and so on. A closed `Node<int32>` never has all its types. Every step costs work and some memory, so the limit `work` came after many gigabytes. `signatures/relations/growth` refuses the declaration with SIG12 at the member, before a type is closed, also if nobody uses it.

- A closed class needs the types of its fields, also those behind a `Arc`, in a list or in a function type. A closed interface needs the signatures of its methods. A method of a class is needed only where it is called, so `parts(): Seq<T[]>` in `class Seq<T>` is allowed.
- Each type parameter of a class or an interface is a node. If one of these types is `G<A>`, every type parameter in `A` has an edge to the parameter of `G` for which `A` stands. The edge grows if the type parameter stands in `A` below something that is not a union. A union has each member once, so `Node<T | null>` gives `Node<int32 | null>` and then the same type again. In `T | T[]` the parameter has both edges. A circle with a growing edge has no end. Without one, only finitely many types can arise.
- A type made by applying a type parameter, such as `F<T>`, gives edges for its parts only. What a chosen `F` adds is not seen, and `work` ends it.
- A generic function that calls itself with a larger type argument is no type. The limit `instances` ends it, at the call. One instance of a small function costs about 14 KB.

## 11. Origins and restrictions after substitution

A shared origin of a union or fixed array can come from an open type. Project it when the result gets a type that is not a type parameter itself. If this type is still open, as `Box<T>` for `U`, its open parts keep the origin, and the next application projects them. For example, the result of `next(): T | null` keeps no provider for `int32 | null`. It still carries a shared origin if the non-null arm contains a loan. Compare the applied signature with the signature of the implementation after projecting both the result and its origins.

Retain each pair of a generic requirement and its implementation. Check the relation between their value domains once the headers are complete and again when the proofs have propagated restrictions through calls. An implementation that now needs a value where the requirement permits `void` receives IMPL02 at its method name, related to the interface method.

## Required results

- `...` is one token, so a finding at it covers all three points.
- After an error in the head of a declaration and the braces that follow it, the frontend goes on at the next word.
- `return` with its value on the next line (SYN12) and an unknown escape in a text (SYN11) are refused.
- FIELD04 names the member and the type of the value. A finding about two types has their written form beside the word of the kind.
- After a refused declaration, a body that mentions it, also through other declarations, is not checked until the declaration is right. All other bodies still get their type findings.
- A refused expression gives one finding.
