# Host: detailed design

This specifies the module boundaries, contracts and decision order.
[HLD](HLD.md) fixes ownership. [Language](LANGUAGE.md) fixes what may be
decided. Each requirement is exercised by [Host cases](TESTING.md).

## Module contracts

One strict ESM library. Only `src/index.ts` is a package entry. Export
`checkSource(project: SourceProject): CheckResult` and the named types
SourceProject, CheckResult and CheckedSource. Neither source declarations
nor an extension host are public request options in the skeleton.

| Owner in src | Responsibility | Direct dependencies |
| --- | --- | --- |
| index.ts | Package exports only | check and both project modules |
| check.ts | One session, one final check | project/request, project/outcome, SDK |
| project/request.ts | Validate shape; construct only the chosen options | SDK types |
| project/outcome.ts | Original diagnostic streams, effective checking and acceptance | SDK types |
| source/declarations.ts | Common SDK constraints for marker roles, imports and provider signatures | SDK types |
| source/modules.ts | Compose the families by module role; check the complete input before SDK registration | Family declarations, common declarations and SDK types |

Each following row owns a directory with one declarations.ts. Only SDK
types and common source declaration types are allowed dependencies there.
The last column assigns the future source work. It is not an instruction to
create a parallel handler for each row. The compiler remains the only owner
of parsing, checking, storage queries and overload/alias/member selection.

| Family | Declaration distinction | Required source observation when connected |
| --- | --- | --- |
| primitives | Kind, base, width and sign together | Actual type reference, original literal and compiler primitive fact |
| values | Struct, field, default | Complete shape, ordered effective keys, checked property vs contextual destination |
| references | Readonly, read/write and write-only | Formal vs argument, matching passing mode and exact storage expression |
| ownership | Shared/mutable borrow and move | Actual operation and matching flow fact at that use, no lifetime inference |
| attributes | Root and signature-bearing builder methods | Exact receiver chain, quotation, selected overload and selector subject |
| compile-time | Operand vs value/type overloads | Actual condition or for-of iterable, not a subexpression |
| safety | Context directive vs expression, safety subject and builder | First direct statement or actual marked value/type and selected member |
| pointers | Typed/raw/function markers and provider-only native and view forms | Exact selected call; distinguish projections, location views and element displacement |
| fixed-arrays | Type marker, element and extent parameters, index, length, iterator | Actual extent and selected members; L01/L02 remain decisions |
| memory | Layout, binding and measurement markers; explicit raw/address conversions and keep-alive | Exact descriptor and argument roles, byte displacement, no numeric layout |
| strings | Optional type and call markers | Explicit conversion vs plain string |

The declaration types constrain **SDK inputs**, not generic Host facts.
Use the SDK's provider model for virtual declarations, including its
module ID, type-only imports, export IDs, members and overload lists.
A marker is not a provider declaration. Provider-only calls need no
invented marker. Do not instantiate any vocabulary or provider until
the related source checkpoint. There is no registration in the skeleton.

### Declaration admission

Internal module preparation requires the complete list of typed module
candidates and the actual virtual library declarations (empty if none).
A candidate array is not proof of uniqueness.
Check in input order and fail at the first conflict, with no prepared
prefix. Return the original list on success. A module is the complete
definition for that identity, not one fragment per family.

- For file resolution two entries overlap if the specifier matches and the package-name
  and version constraints can both hold. An omitted constraint is
  unrestricted. The compiler does not use subpath as a lookup filter;
  a changed subpath alone cannot disambiguate. Distinct exact versions
  or different exact package names remain legal for file resolution.
- A virtual library at the same specifier also uses the compiler's
  unversioned provider lookup. It ignores package name and subpath.
  Two unversioned candidates would be ambiguous there even with distinct
  names. Test that pair both with and without its library. Do not infer
  that a versioned entry supplies provider evidence.
- Within each module a primitive or type marker occupies the type
  namespace. A call marker occupies the value namespace. Permit one
  of each at the same spelling; reject any second entry in one
  namespace. Multiple signatures belong to a single provider declaration.
  The compiler builds maps by name and can silently overwrite a row.
  Do not pass ambiguous rows to it. No persistent registry or merged copy.
- Module preparation is tested internally, independently of any language
  definitions. The registration checkpoint must consume its successful
  result inside the single check operation, not accept prevalidated
  objects from clients or introduce another route.

### Selection at use

Obtain the owning file from the actual checked program. After an applicable
acquisition use `selection.sourceCallee.selectedDeclaration` for the selected
callee when supplied, `getResolvedPropertyAccessInfo` or
`getResolvedElementAccessInfo` on the actual access, and `selection.selectedSignature` for the chosen signature. They answer
different questions. An alias path, where needed, is a separate SDK query.
Absence is not authorization to substitute a signature declaration. Keep
the entire original result, including refusal or unavailability. Do not
define a Host selection record, accept detached claims about which declaration
belongs to a call, or cache copied facts. A missing relationship requires
the source pair in section 5.

These boundaries are checked against actual source imports, including
type-only edges. Internal tests exercise each family through its emitted
types. Public end-to-end tests import Host only by its package entry.

## 1. Compiler boundary

The dependency is the public root of **@tsoniclang/tsts**. The SDK and
command-line compiler are separate entries into the same generated modules.
The TSTS revision, its Microsoft gitlink and assembly manifest identify a
build, not its workspace version. The SDK never invokes a CLI or opens
ambient project files. No private imports, substitute parser, secondary
checker or install-time dependency selection.

Project, Compilation, checkProject, CheckedSourceProgram, AstReader,
TypeCheckerQueries and SourceSemanticsModule belong to the SDK. The extended
queries and typed keys in sections 3–4 are migration obligations, not
evidence that every API already ships. Reference the SDK's actual types;
do not transcribe their fields into
parallel interfaces. The implementation must compile against the public
entry point. If a needed type is only available through a public field,
use that field's type, not an internal import.

### Input

The single check operation takes one project. No target identifier or
emission request is present. Compiler options are TSTS project inputs.

| Input | Contract |
| --- | --- |
| Current directory and files | Explicit absolute directory and a standard Map of file names to text, treated as read-only. Include required configuration, source files, declaration files and package metadata. No ambient checkout search. |
| Resolution environment | TSTS file-name case policy and explicit library selection. The same input includes the same libraries regardless of the machine. Do not append implicit Host declaration packages. |
| Project selection | Closed choice between a configuration file name and explicit roots with compiler options. Use the corresponding TSTS input fields, never both. Require roots for the explicit form; an empty vector stays empty. |
| Source extensions (declaration checkpoint) | Bind the approved source declaration inputs to their module identity. Supply actual declarations through TSTS and their matching SourceSemanticsModule exports. Do not accept arbitrary raw modules, plugins or callbacks from a project. |

Pass the library selection to TSTS unchanged. Omitting `selectedLibraries`
uses normal compiler library resolution. Supplying it, even empty, makes
the map authoritative for default, explicit and referenced library names.
Its values are source paths, not text to mount under another name. A
relative reference in a selected library resolves from that file. The
independent `includeBundledLibraries` setting controls visibility of the
bundled files; visibility does not fill gaps in an explicit selection.

These are values of one request, not two implementations. Derive the
project variants from the compiler's input types. The external file map
and compiler's own option input describe variable named data. Neither is
a precedent for an untyped extension bag. A caller cannot supply a second
extension host, a raw compiler program, an alternate fact resolver or a
post-check transformation. Use normal TypeScript project settings, including
their actual diagnostic scope. Do not let a request disabling semantic
checking masquerade as checked; reject a whole-project noCheck setting
using the resolved compiler configuration, not a scan of configuration
text. Do not undo compiler-owned file directives or claim they verified
suppressed statements.

### Output

One discriminated result. An accepted result contains the **actual**
CheckedSourceProgram by reference as CheckedSource, not a wrapper per file
or node. The ordinary view includes ast, sourceFiles,
getSourceFile, containsSourceFile, getSourceFileQueries,
getCheckedModulePackage and resolveModuleSourceFile. Its diagnostics
and extensionDiagnostics are authoritative, including warnings. A rejected
result contains the original available checker and extension diagnostic
sequences and, if needed, the specific Host input or source failures.
It has no consumable checked program. No error-as-value placeholder type.
A caller must be able to distinguish source rejection from a cancelled
or refused operation and from a compiler defect.

The ordinary result has four disjoint alternatives: invalid-request with
the field, rejected with both diagnostic sequences, checking-disabled
with both sequences, or accepted with program. No other arm has a program.
Introduce a specific source failure only when the corresponding declaration
or obligation exists. A non-source failure is never assigned a fabricated
source span. Do not
relabel a compiler error as a Host issue. Preserve related information,
diagnostic runs, file-less errors and extension identities. No sorting or
deduplication by message, code, file or source offset.

## 2. Single check operation

1. Validate the request's own shape. For configuration mode the entry is
   the actual absolute configuration file key in the supplied map. A
   missing entry is an invalid request, not an opportunity to discover a
   different configuration. TSTS resolves its contents and dependencies.
   Refuse contradictory project inputs,
   duplicate conflicting export meanings in the same identity and role,
   and ambiguous overlapping source selections. Do not reimplement module
   resolution. Different legitimately selected versions, type and value
   namespaces and overloaded declarations are not necessarily conflicts.
2. Supply the source environment directly to checkProject. At the extension
   checkpoint register one source semantics extension with the prepared
   sequence inside that operation. No user program code
   is loaded as a compiler extension. Do not enter a second parse or
   bind path for unextended projects.
3. Use the compiler's parsed options for the required-checking rule.
   TSTS converts its own NoCheck tristate to checkingEnabled by comparing
   with the compiler's true constant, never by truthiness. An invalid-config
   result has diagnostics but no program. Do not infer success from a list
   of files. TSTS owns any preparation and finalization it performs.
   Use **only the returned program** for source identities; no nodes or
   symbols captured before finalization may be joined to it.
4. Borrow diagnostics and extensionDiagnostics from this result. The pinned
   compiler's error category on Diagnostic is numeric 1; the extension
   category is the literal error. Give this SDK distinction one named
   interpretation at the outcome boundary and test it. Use an exported
   compiler discriminator if supplied by the pinned interface, never
   message matching. Do not request another all-diagnostics pass. A
   diagnostic with no file is still decisive. Preserve all compiler
   diagnostics already received even on rejection. When a configuration
   error leaves no usable options, report the compiler's failure; never
   infer a successful check from an absent configuration.
5. When the compiler reports errors, reject with both original sequences.
   Do not query missing semantic answers to explain the failure a second
   time. Otherwise apply only accepted residual **source** rules from
   section 5. Return the original checked object on success. A successful
   outcome does not force every possible query or enumerate every type.

Use ordinary typed results for expected failures. A compiler invariant
failure must remain distinguishable from user input failure. No retry with
different settings, catch-all diagnostic, incomplete success or second
session on failure.

## 3. Reading the checked source

| Question | Use | Prohibited inference |
| --- | --- | --- |
| Which files are published? | CheckedSourceProgram.sourceFiles; use getSourceFile for a compiler-resolved name | Treat all input keys, all programSourceFiles or files selected for emit as the published set |
| What was written? | ast, its typed node accessors, forEachChild, getSourceText and authoredRange; sourceRange for compiler byte ranges | Reparse text, invent synthetic offsets, index a string with byte offsets or sort children by location |
| Which declaration? | getSourceFileQueries on the exact file, then the checker for the exact name; getAliasStep for a path or getAliasedSymbol for its endpoint | Compare printed or structural types, assume all aliases share a symbol pointer, or pick the first declaration |
| Which module? | resolveModuleSourceFile and getCheckedModulePackage at the original specifier node | Strip extensions, guess an index file or infer package identity from its folder |
| Which type? | Preserve authored syntax, use getTypeAtLocation or the compiler's specific source-type request and typeShape for the question actually asked | Reconstruct types from their printer output or convert an unobserved answer to any |
| Which operation? | Exact application, property, element, storage or iteration answer for the original use; distinguish receiver and selected declaration | Substitute the receiver's apparent type, a nearby call, a declaration signature or a same-name member |
| Which extension? | Inside the owning source relation use the compiler's sourceFacts.getFact with the documented subject and exported typed key | Publish a generic resolver, enumerate unknown facts, dispatch on text or raw strings, invent fields on the AST |

The original checked program is the identity and lifetime boundary. A
same-path file from a different check is not a member. containsSourceFile
answers membership, not necessarily publication; use the actual published
files for enumeration. Enter getSourceFileQueries only with a file of this
program. Do not expose a Host query accepting detached node IDs or arbitrary
pairs of file and node. For a cross-file relation follow the compiler's
reference and switch to the owning file's queries. Retain all contributing
declarations when the compiler supplies a group. Alias endpoints are
compared by the selected declarations according to the compiler contract;
an alias step may be unavailable or cyclic. Do not walk an alias path
unless the question needs the path. Bound a path by detecting revisits
within that query, not by an arbitrary depth cutoff.

The public checker distinguishes ordinary queries and acquisition of
particular evidence through the same operation. For instance,
`getResolvedCallInfo(call, admit)` has an outer result:
complete with a value, unavailable, or refused with the supplied stop.
Inspect the inner application's applicability separately. Use the same
discipline for property and element access, resolved storage, iteration,
async functions, generators, await and yield. Do not promote a completed
negative answer into a positive one. Do not call a second API to make a
missing answer appear. An acquisition requiring admission uses its caller's
actual admission function and returns the original refusal, without a
second attempt. No new Host-wide work simulator or per-node accounting
layer is part of the check.

## 4. Typed extensions: existing authority first

This is the required subject matrix for the extension transfer. It specifies reads
when required, not a pass that copies every result. A key is typed but
its mere existence does not guarantee that a fact was produced.

| Subject | Typed key | Meaning and limits |
| --- | --- | --- |
| Selected name, import or reference where recorded | canonicalIdentityFactKey | Preserve source identity including the selected declaration context. Not proof of a call. |
| Primitive type reference or its selected name | sourcePrimitiveFactKey | Kind, runtimeBase and declared signedness and width. Optional fields stay optional. Preserve the authored literal separately. |
| Selected callee reference or type reference | sourceMarkerFactKey | Call marker versus type marker. Check the exact subject; not every call has a marker fact on the call itself. |
| Reference marker call | argumentPassingFactKey | Argument role, mode and actual storageExpression. For a declaration read the actual formal's declaration-role fact when supplied. Do not infer it from the argument. |
| Borrow or move call | flowStateFactKey | The explicit operation on that use. A symbol-level state is not a replacement for an occurrence or a lifetime proof. |
| Struct call; individual field initializer and owner | structFactKey, fieldFactKey | Struct intent and observed fields. Preserve original field syntax and order. A partial list is not proof that every property is a field. |
| Attribute entry call | attributeFactKey | Target syntax and recorded arguments. The name field is not the selected constructor. Inspect the checked chained operation and quotation for that. |
| Default request | defaultValueFactKey | The exact type syntax, not an evaluated value. |
| Pointer, raw pointer or function pointer type | pointerFactKey, rawPointerFactKey, functionPointerFactKey | Pointee and qualifiers, raw identity, or exact signature input and authored ABI. These are distinct. |
| Pointer operation call | pointerOperationFactKey, rawPointerOperationFactKey | Preserve the operation-specific arguments, result and explicit availability states. An unvisited pointee is not an inferred pointee. |
| Fixed-array type, memory operation, explicit string type or conversion | sourceMarkerFactKey at the corresponding selected type or operation | Use actual type arguments or call operands. A selected memory operation requires the compiler's applicable call. No computed sizes. |

Example: when a renamed reference marker wraps an indexed element in
argument two, start from the real outer call and its selected formal mapping.
Read the marker on the inner callee and the argument fact on the inner call.
The storage expression must be that indexed element. Its index expression
remains in place. The outer formal's declaration mode is a separate answer.
Neither the element type nor another use of the array authorizes this
argument. A similarly spelled local function is an ordinary call.

### Joining a source use

1. Start with the actual reference or callee. Resolve its symbol and
   authentic exported declaration, including type/value namespace,
   selected package and alias endpoints. A function typed like the
   export is not an alias. Provider identity and SDK marker answer
   different questions. For a provider-only declaration require that
   declaration, not a guessed marker. Never retry through another path.
2. For applications require the exact applicable acquisition. Keep the
   compiler's ordered source arguments and effective mapping: a spread
   may have one source index and multiple effective indices. Optional
   execution is distinct from selected signature. For builder members,
   use the selected callee access, declaration and preceding receiver.
3. For object literal properties use acquireResolvedObjectLiteralElement
   on the original element, getEffectivePropertyName for the key and the
   actual initializer call for field identity. Read a contextual destination
   separately if required. Enforce completeness and duplicate rules
   against authored properties, not the length of the SDK summary.
4. For references require the matching argument role, mode, actual storage
   expression and acquireResolvedStorage answer. Keep getter and setter
   selections separate, including both on a compound element assignment.
   Do not derive direct storage from writable alone.
5. For a quote inspect its own arrow body, selected call or construction
   and ordered arguments. For selectors compare the checked receiver to
   the actual parameter. Keep string and no-substitution template syntax
   distinct from an interpolated expression. For a position requirement
   compare the exact parent slot as specified in [Language](LANGUAGE.md).
6. For a memory operation use the exact selected call and corresponding
   SDK memory marker: value-layout, array-layout, field-layout, field-binding,
   record-binding, size, alignment, stride or field-offset (each prefixed
   with memory-). Resolve descriptor operands from that use. Do not add a
   second detector or a numerical layout table.

These are per-question requirements, not six passes. When the SDK already
provides the required answer do not reconstruct it.

## 5. Residual rules and evidence gaps

**Default: no extra walk.** Most required information already exists.
Before adding any rule, exhibit a source pair with a different required
outcome, a real compiler result that fails to distinguish it, and the
source declaration or policy making that distinction necessary. Missing
consumer convenience, target constraints and optional metadata fail this
test. Do not create a generic rule engine.

- When a read-only question can be answered by following existing checked
  relationships, use them directly. If a reusable relationship is genuinely
  missing, use one named typed function with a closed result for that
  question. Do not produce a second copy of its inputs or cache it globally.
- A mandatory source error must be decided before success, not lazily by
  the first consumer. Prefer the existing compiler extension hook when it
  owns the rule. If Host must check a relation, use the narrowest actual
  subjects, the compiler's own child order and no independent name lookup.
  If the public API exposes no narrower enumeration, one shared traversal
  for demonstrated mandatory checks is the ceiling, never one per family.
  No traversal for a plain program merely to republish compiler facts.
- Specifically test incomplete struct fields, an argument marker requiring
  writable storage, and a quoted selector with a mismatched declaration.
  Check the actual declaration first: if the source contract does not
  require the restriction, preserve syntax and report no invented error.
  A partial field summary or attribute entry alone cannot decide these.
- A required fact omitted by TSTS is not permission to synthesize it.
  Distinguish an unsupported source operation from a compiler defect;
  preserve the real site, record the gap and block acceptance of that
  capability. Correct a missing compiler decision in TSTS and verify it
  independently before allowing Host to rely on it.
- No new metadata schema is approved by this design. If the source meaning
  cannot be represented even by a typed relationship over the original
  program, present the minimal counterexample for design review first.

## 6. Lifetime and cost

One invocation owns one compiler session. Its checked result retains the
source and query relationships for as long as the consumer holds it. Treat
all returned data as borrowed and read-only. No object freezing, hidden
properties, rebinding, process-global state, transfer between revisions or
custom disposal registry. A change of input makes a new invocation.

For ordinary projects Host work beyond TSTS is request validation and
reading diagnostic categories. No per-node allocation, AST or source
copy, eager type expansion, or second resolution pass. Do not copy compiler
diagnostic payloads. Measure the cost of any additional check against the
same direct compiler invocation and the same requested answers. Preserve
source text and identities instead of inventing numeric serializers or
round-tripping through JSON.
