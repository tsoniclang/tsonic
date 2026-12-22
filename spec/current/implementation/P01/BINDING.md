# P01 | Root, scope and declaration identity

The binder answers **which declaration**. It does not recognize keywords,
interpret types, decide return validity or publish an entry. See
[Language](../../LANGUAGE.md#project-and-names) and
[overloads](../../GENERICS.md#overloads).

## 1. Reachability is not entry selection

`binding/modules.selectRoots(input: AdmittedProject, issues: mut<Problems>): Uint32Vector | null`
uses the [admitted order](PROJECT.md#admission-order). Binary search on
both components of the requested key, followed by exact equality. Use
the overflow-safe integer midpoint from P00. Do not inspect source text,
file paths or the spelling `main`. A missing module is IN06, not ENTRY01.
No implicit imports or module initialization. In the application example, the entry module
is the only root. See [project closure](../P02/MODULES.md) for multiple units.

An application selecting `("app","a")` with no entry is rejected even
when `("app","b")` contains a perfect entry. The same key written with
fresh string values selects the same module. The same module name in
a second package does not conflict. Resolver extension to authored edges
belongs to P02, not a precomputed list of reached bindings in the input.

## 2. One definition table

`binding/scopes.bindProject(closure: Closure, reports: mut<Reports>): Bindings | null`.
Take syntax from the closed project. Get each module from `syntax.fileOf(definition).parsed.unit().id()`; do not accept a separately
supplied ID that could name a different tree. A stop returns null.
Otherwise keep bindings for every intact definition,
even on a rejecting path. The `Bindings` owner supplies:

| Operation | Result |
| --- | --- |
| `moduleScope(id)` | Owning module’s `ScopeId` |
| `count()` and `declarationAt(position)` | Definitions in source order as `DeclarationId` |
| `definition(id)` and `nameNode(id)` | The actual owning node IDs |
| `blockScope(id)`, `blockNode(scope)` | Exact function body scope and its block |
| `ownerOf(scope)` | Enclosing declaration for a body, absent for module scope |
| `family(name)` | Local value family with `count()`, `first` and ordered `bindings.overload(family, position)`, or absence |
| `exportedValue(name)` | Externally visible family for this spelling, or absence |
| `link(site)` | Source and original declaration targets for a named edge, or absence |
| `exported(id)` | Explicit export on the definition in the binding owner's syntax |
| `expressionValue(owner, node)` | Resolve the value in that owner's initializer or lexical block after checking the node kind and extent |

Allocate the module scope once. Visit the module's explicit function
children once in order. Allocate a declaration head and an empty child
scope for its block. Bind the name in the module **value** namespace.
The child has this module as parent. Do not insert a second symbol into
the child or create an implicit module execution. Keep each definition's
module, header, name and body link. The export relation points to that
same declaration, not a second declaration or chosen body by name.

While collecting class members assign consecutive positions to instance
fields in declaration order. Constructors, methods and requirements
occupy no field positions. Record the class width and each field's
position in the binding table. A projection must identify a field of the
requested class. All specializations share this ordering.

Use unit-qualified `NameId` for the dense family index. Store the first
`DeclarationId` and store the remaining IDs in order only for overloads.
No additional string-keyed table for exported names. The binder must
not decode the name again. Read the parser's exact name ID from the
binding child. Use `findName("main")` at application selection only;
an absent query does not intern a name. A real ID zero is never absence.

In the P01 example each definition has zero type, static and value
parameters. The normalized parameter shape is therefore identical. A later definition
of the same name conflicts **even if only one is exported or the return
types differ**. BIND01 names the later binding with the first binding as
related cause. Never select first/last as a successful overload. Keep the
first for diagnostics; a third duplicate also points to the first.
The [signature owner](../P02/SIGNATURES.md) compares the actual input
domains. Do not promote this fact about the zero-arity grammar into a
language ban on overloads.

Store the first declaration of each overload family directly. Only
families with additional declarations need a tail in the binder. A
copied descriptor identifies that tail and the exact visible width.
A named link, operator group or candidate reader never owns or extends
a tail. Use the same checked position for selection and observation.

Resolve named links with read access to the indexed heads. Links retain
the resulting descriptors and positions only. Transfer the collected
rows and links to the binding owner before the lexical pass. That pass
installs type parameters, operator slots, local names, static inputs and
captures through the owner, including checks against earlier rows.
Do not keep a second mutable route to an index or to its enclosing rows.

## 3. Downstream contract

Finish all declaration heads before any signature/body check. Each intact
declaration has exactly one linked function, name, result child and block
through the tree. An incomplete declaration supplies none of these. Check
intact siblings independently. Do not emit a second unknown name or missing
entry for a damaged prerequisite. The session passes the **same** syntax
and bindings on to [checking](CHECKING.md), not another tree walk that
chooses declarations again.

The first tests must include a private helper before the entry, duplicate
exports, duplicate private/exported pairs in both orders, a result-only
difference, identical-value keys from different allocations and equal
ordinals from different modules. Use the real parser and small typed inputs.
Never make a public program by fabricating a binder record. See
[Verification](VERIFICATION.md).
