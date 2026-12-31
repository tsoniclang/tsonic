# Read-only compiler interface for programs

V1 contract for the [shared entry functions](../../src/index.ts).
The first client is the [design comparison](../../../../tools/design/src/compare.mjs).
The same functions and rows ship with each JavaScript, C#, Rust and Mojo
compiler package. The native entry calls the shared implementation directly.
An editor, a build tool and the design comparison get the same information.
No package identity, privileged lookup or writer-specific language rule is involved.

## Using a package

Each package root exports shared entry functions. Use one of the
following imports for the compiler you install. An import of the
development bootstrap is never necessary.

| Compiler | Import |
| --- | --- |
| JavaScript | `import * as c from "@tsonic/javascript"` |
| C# | `import * as c from "@tsonic/csharp"` |
| Rust | `import * as c from "@tsonic/rust"` |
| Mojo | `import * as c from "@tsonic/mojo"` |

For example, save `export function one(): int32 { return 1; }` in
`example.ts`. This client checks it, lists findings and prints the type
of the first typed expression. In the JavaScript binding a successful
read carries `value`, and a sequence is a read-only iterable.

```js
import { readFileSync } from "node:fs";
import * as c from "@tsonic/javascript";
const p = c.createProject(false);
c.limitSource(p, 10, 1000000, 100000, 100);
c.limitAnalysis(p, 128, 10000000, 1000);
c.limitEvaluation(p, 10000, 128, 100000);
c.beginAutoImports(p, "app", "tsonic.json", 0, 8);
c.useAmbient(p, "app", "lang:all", "tsonic.json", 0, 8);
c.addModule(p, "app", "example.ts", readFileSync("example.ts"));
c.addRoot(p, "app", "example.ts");
const v = c.inspectProject(p);
for (const f of c.findings(v)) console.log(f.site.line + 1, f.message);
const file = c.files(v).find(id => c.fileInfo(v, id).value.module === "example.ts");
const nodes = [c.rootNode(v, file).value];
for (const node of nodes) {
    const context = c.contexts(v, node).value?.[0];
    const type = context && c.expressionType(v, node, context).value;
    if (type) { console.log(c.printType(v, type).value); break; }
    for (const child of c.children(v, node).value) nodes.push(child.node);
}
```


## Ownership and availability

Use the existing project input, source limits, discovery questions, module
identities, roots and target choice. There are two ways to supply input.
A single in-memory file needs only its logical path and bytes. A project
uses the existing source project through completion of discovery. Both
return one owned inspection of an immutable revision. A query borrows it.
Dropping it releases the retained rows. An edit creates a new revision.

A file query runs the ordinary source reader, scanner and parser once and
answers syntax questions without imports. A project query takes the same
route as [checkProject](../../src/project/check.ts) and returns the same
diagnostics, input issue or limit, even if no checked program can be made.
For incremental discovery use `createInspectionProject(application)`
before the first discovery request so the scanner can retain tokens.
A single submission may use `createProject` and `inspectProject` directly.
If discovery already scanned a file without retention, its tokens are
unavailable. Do not scan the file twice. A project check never executes a produced program. It retains the existing
rules and limits for mandatory compiler evaluation. Inspection grants no
additional file access. A source that was never admitted has no syntax.

Keep successful observations from earlier stages on failure. Distinguish
an empty list, a missing optional fact, an unavailable stage and an
invalid query. In particular an unresolved name has no declaration, and
a name in a file where binding never ran has no binding answer at all.
Do not manufacture a type for a rejected expression or commit a tentative
overload. No query reruns a compiler stage or changes the reported outcome.

## Signatures

These are the public signatures. Each capitalized identity is an opaque typed handle
scoped to the inspection. Handles contain the owner identity and an existing
row reference. A file-local node retains its file identity. Hosts validate
kind, owner and bounds before access. A foreign or expired handle and an
out-of-range index give `InvalidQuery`. A program using a lifetime-aware
binding must hold the owner while using its handles. No process-global
table of handles is needed.

`Read<T>` is a value of T, `Unavailable(stage)` or `InvalidQuery`.
`T | null` inside a successful answer denotes an optional fact.
`Rows<T>` is a read-only view with `count(): uint32` and
`at(index: uint32): Read<T>`. It borrows the inspection. Row fields are
read-only. A host that cannot enforce borrows returns detached scalar
records and checked handles. A mutable host object never aliases compiler
storage. The host exposes no arena, resolver, mutable collections, setters,
native pointers or writer operations.

```ts
parseFile(path: string, bytes: owned<InputBytes>): Inspection
inspectProject(project: owned<SourceProject>): Inspection

outcome(view: Inspection): OutcomeRow
files(view: Inspection): Rows<File>
fileInfo(view: Inspection, file: File): Read<FileRow>
sourceText(view: Inspection, file: File, start: uint32, end: uint32): Read<string>
tokens(view: Inspection, file: File): Read<Rows<TokenRow>>
rootNode(view: Inspection, file: File): Read<Node | null>
nodeInfo(view: Inspection, node: Node): Read<NodeRow>
children(view: Inspection, node: Node): Read<Rows<ChildRow>>
findings(view: Inspection): Rows<FindingRow>

names(view: Inspection, node: Node): Read<Rows<NameUse>>
nameInfo(view: Inspection, use: NameUse): Read<NameRow>
declaration(view: Inspection, use: NameUse): Read<Declaration | null>
declarationInfo(view: Inspection, item: Declaration): Read<DeclarationRow>
references(view: Inspection, item: Declaration): Read<Rows<NameUse>>

contexts(view: Inspection, node: Node): Read<Rows<Context>>
contextInfo(view: Inspection, context: Context): Read<ContextRow>
expressionType(view: Inspection, node: Node, context: Context): Read<Type | null>
typeInfo(view: Inspection, type: Type): Read<TypeRow>
members(view: Inspection, type: Type): Read<Rows<MemberRow>>
callInfo(view: Inspection, node: Node, context: Context): Read<CallRow | null>
signatureInfo(view: Inspection, signature: Signature): Read<SignatureRow>
printType(view: Inspection, type: Type): Read<string>
printSignature(view: Inspection, signature: Signature): Read<string>
```

| Value | Public fields or alternatives |
| --- | --- |
| OutcomeRow | Parsed, checked, rejected, input issue with IssueRow, or limit with LimitRow. Preserve the stage that stopped. |
| FileRow | Module key including package instance, logical and diagnostic paths, source kind, UTF-16 length, parse completeness |
| SiteRow | Existing [location](../../src/public/diagnostic.ts) plus the file handle when present. Generated text retains its inner span, application chain and source location. |
| TokenRow | Token kind, exact site, preceding line break. Use sourceText for the original spelling. |
| NodeRow | Production kind, site and recovery state. Includes the production's scalar discriminants such as operator, modifiers and literal kind. The value is the scanner's decoded text for ModulePath and TextLiteral and null for other productions. |
| ChildRow | Grammar role, ordinal within that role and node |
| FindingRow | Existing DiagnosticRow including code, primary site, structured details, ordered related sites and applications, plus the rendered message |
| NameRow | Spelling, site, owning node, role and namespace. A single node may introduce several names. |
| DeclarationRow | Kind, declared name when present, declaration site and node when written, enclosing declaration when present, declared type and available signatures |
| ContextRow | The source definition or a checked specialization with its ordered actual types and values. The declaration identifies the owner. |
| TypeRow | Type kind, declaring identity when nominal, type arguments and constituent types in compiler order, including element, alternatives, callable signature and closed lengths where present |
| ConditionRow | The selected predicate's name and its fixed inputs as type handles in argument order |
| MemberRow | Name, member kind, declaration when present, access, instantiated type and ordered signatures |
| CallRow | Dispatch kind, selected declaration or requirement when static, receiver when present, actual type arguments, selected signature and concrete instance when known |
| SignatureRow | Generic parameters and constraints, receiver, ordered inputs with names, types, passing modes and optional or rest status, result type, result origins and call requirements |

For a named refinement, `typeInfo` returns kind `refinement`. Its
`base` is the scalar type after expanding aliases. Its `conditions`
are in declaration order. A named refinement currently has one check.
For `Between<1, 12>` with `where<inRange, _, Low, High>`, the condition
names `inRange` and refers to the static values `1` and `12`.
Omit every argument supplied by the value being checked. The predicate
name is for display. Only the checked type handle identifies the type.
Other kinds have a null `base` and no conditions. These fields leave
`parts` unchanged.

For `base(k)` in a generic definition where `k` has type `K`, an
unresolved `base(K)` has kind `base`. Its single entry in `parts`
is the existing type handle for `K`. A closed context exposes the
resolved scalar type. For example, a named `uint8` gives `uint8`,
and `base` on `uint16` gives `uint16`. A scalar identity stays the
same type even in the definition.

Each row uses the corresponding owner's alternatives. An absent property
of one alternative is not an inference from a spelling. For a call through
a value expose the checked signature and value dispatch. A call through
an interface names its requirement. Neither implies a unique runtime body.
For overloads keep the chosen declaration and substitution. A source
definition and its closed instances are separate contexts. Never use
whichever instance was checked last. An unrelated context is an invalid
query. An expression with no completed typing has no type answer.

## Host binding

Keep the owner and the original scalar positions private. The shared
entry functions project the rows declared by the public LLD. The
JavaScript package binding in `bootstrap/inspection.mjs` attaches opaque
owner-scoped identities and validates them against its private tables.
Each query returns detached records with read-only declarations. A caller
that mutates its copy cannot change another query or forge a handle.
It contains no lexer, type rules, candidate selection or name lookup by
spelling. Export the public declarations in `bootstrap/inspection.d.ts`
beside the existing program interface. Validate the private entry arities
during the same build that checks the program entry points. Only the
package root is the client entry. Use the sentence for each code from
`public/messages` in the command and every other client.

Use the same list of frontend functions for the seed compiler and for
a command that builds its own engine. Keep the private projection names
and arities in the shared builder. The command selects them along with
ordinary entry functions. Check the final engine against that list before
installing the binding. Exercise the same checking, refusal and owner
lifetime queries through every built package root.

## Implementations supplied by a native declaration

Resolve an authored function reference once in the selected module graph.
Check its open signature against the declaration, including the receiver
and position convention for a device method. A private evaluation request
follows the selected computation function and its dependencies with the
same type arguments. Use the verified instance at invocation, including
an indirect invocation. Preserve the external identity everywhere else.
Only device implementations become implementation edges of published
external rows. Neither interpreter nor writer searches by spelling, opens
a displaced portable file or attempts to establish semantic equivalence.

## How to retain the answers

1. [Scanner](../../src/syntax/tokens/scan.ts) records token boundaries and
   comment spans in source order when inspection requests them. Record
   line and block comments where the scanner consumes them. Preserve its
   template and contextual token decisions. Roll back observations with
   the scanner bookmark, including speculative lookahead. Emit a lexical
   error span once, keep comments even at EOF and report one end token.
   Whitespace between tokens remains available in the file text. A sourceText range must lie within its file.
2. Keep the original [parsed file](../../src/syntax/events/file.ts) and
   [syntax](../../src/syntax/tree/tree.ts) rows. Traverse the parser's child
   edges in grammar order. Get roles from the production fields. Keep
   the recovered root and completed children of a malformed file. Use the
   parser's own missing or skipped spans where recovery needs them.
   A null root means no root was produced. Do not build a parallel tree.
3. Use existing source locations. Offsets are zero-based UTF-16 code units
   with an exclusive end. Lines and columns start at zero when available.
   Preserve the original text across CRLF, supplementary characters and
   comments. Reject invalid spans. Use the diagnostic owner's message
   renderer in both the command and the interface. Terminal color, path
   display and source excerpts stay with the command. Input and limit
   issues keep their own kinds and details.
4. Keep [bindings](../../src/names/resolution/scopes.ts) and use their
   identities, including locals, member names, aliases, re-exports and
   shadowed declarations. Record the chosen member at typing when binding
   alone cannot choose. Enumerate references by matching those identities
   in file and source order. Report the declaration separately. Follow
   aliases by the resolved binding, retaining the written use site.
5. Expose the committed associations from source nodes to the existing
   typed expression, selected target, signature and type rows. Retain
   those original rows for the lifetime of an inspection at their normal
   retirement point. Discard abandoned candidates with their transactions.
   The [program assembler](../../src/program/assembly/compile.ts) still
   produces a closed program without syntax. Keep syntax at the inspecting
   owner. At publication move the completed header table into the inspection
   alongside the original type identities. Read declared types, receiver
   modes and written input nodes from those headers and their own binding.
   A selected signature uses the selected type and its declaration, since
   two functions with the same type can have different input names. Expose
   the result binding's ordered origin paths and access without inferring
   them again from the declaration. Never duplicate the symbol or type table. Normal compilation
   retains no tokens, syntax or inference arenas for inspection. The
   [executable structure](bodies.md) belongs to the closed program.
   For an inspection move the existing type relocation of a specialization
   with its projected group until verification. Keep only groups delivered
   to the program. Record their instance identities, selected keys and
   signatures, and link reached calls by operation origin to concrete
   instance targets. Include arrow bodies in that walk. Do not rerun
   specialization, infer an instance by name, or expose a trial or a
   private request. Keep one definition context for an ordinary body and
   a separate ordered context for each published generic application.
   A missing projection of an open type has no closed answer. The instance
   on the call and on the corresponding context is one identity.
6. Print from [TypeWriter](../../src/types/relations/type-text.ts) and
   the same signature formatting rules used for findings. Keep ownership,
   origins and generic parameters visible. A diagnostic abbreviation must
   never silently truncate the requested full text. Identity comparisons
   always use handles. Distinct declarations can print identically.

## Members of an applied type

Keep the type of a declaration open. For a field, constructor or method
read through a receiver, use that receiver's arguments to project the
original member type. For example, the declaration of Box<T>.get can
return T while the member read on Box<int32> returns int32. The signature
and the type of the same member use the same projection. Preserve the
declaration identity, order, access and the method's own type parameters.

After checking, transfer the type table from a successful program to the
private inspection and retain the original signature substitutions there.
The private host passes the uniquely owned source and the successful
program's type table to the checked inspection constructor and immediately
retires the original result. Only the final view builds offsets. A rejected
check keeps its existing evidence. A member query may intern a
projection in this private table. Use the type owner's substitution cache
keyed by receiver environment and template. Form only requested members
and apply the project's admitted analysis limits to the projection.
Return Unavailable for an incomplete projection. Do not publish trial
results, change the outcome, rerun selection or alter a writer's program.
The host maps checked identities and never substitutes a type by spelling.

## Acceptance

- Parse `/*a*/ const s = "😀"; //b` with CRLF and a missing closing
  delimiter in the following declaration. Check comment order, exact
  slices, the first declaration, recovery and related sites. Include a
  scanner rewind, an unterminated comment and a source limit.
- Check two imports with the same local spelling in separate modules, a
  shadowing parameter and a renamed export. References must distinguish
  them. Check a generic identity call on two types, an overloaded member,
  an indirect call, an interface requirement and a rejected candidate.
  Compare answers with the actual committed body and diagnostics.
  Query members on two applications of one class, including nested
  generic fields and a method without a call. Check that the original
  declarations and an earlier receiver retain their own answers.
- Query after a failed check, pass a handle from a different revision,
  read past the end and attempt to alter returned host records. The next
  valid read must return the original result.
- Run the same client through all four packages. Compare logical answers
  and spans for the same project inputs independent of native addresses.
  Run the design comparison through this surface on all declarations,
  imports, exports and retained steps. Keep its mismatched-contract,
  missing-file and changed-body refusals. Remove its superseded parser
  path only after parity is demonstrated.
- In an ordinary check retain zero token rows, syntax trees or typed
  bodies for inspection. Measure ordinary check wall time and peak
  resident memory on the same compiler sources, Node version, machine
  and limits, before and after the change. Alternate the two builds
  in seven fresh-process pairs after warmup. Neither median may grow
  by more than 2%. If repeated measurements of the unchanged build
  vary by more than 2% at the median, report an inconclusive measurement
  and repeat under controlled load. Record both medians and the input.
