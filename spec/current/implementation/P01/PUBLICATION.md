# P01 | Closing a program and reading it

The [LLD reader](../../LLD.md#5-read-surface) is the client contract.
This slice makes it concrete for actual empty functions. No SDK, target
service, second AST, serialization or read-time checking is involved.

## 1. The root and the four outcomes

Only `src/index.ts` supplies the public package entry. Export `checkSource`,
the four [input constructors](PROJECT.md), the four outcome constants
`Accepted`, `Rejected`, `Invalid`, `Limited` and the public result, range,
reference, issue and observation **types** used below. Do not export
builder or reader constructors, a checker object, a mint for references,
a file launcher, or deep paths. Compile the package client against actual
declarations, without path aliases into `src`.

`checkSource(project: SourceProject): Outcome` returns an owned nominal
value. `kind()` selects **one** arm. The projections below are typed
reads of that arm, valid only after testing the corresponding constant:

| Kind | Read | Guaranteed fact |
| --- | --- | --- |
| Accepted | `program()` | One complete `CheckedProgram` |
| Rejected | `diagnostics()` | Nonempty ordered source diagnostics |
| Invalid | `inputIssues()` | Nonempty input issues with no invented source |
| Limited | `limit()` | The original first refused operation |

```ts
import { Accepted, Rejected, Invalid, Limited, type Outcome } from "@tsonic/host";

function observe(result: Outcome): string {
    const kind = result.kind();
    if (kind === Accepted) {
        const program = result.program();
        const selected = program.entry(program.root().entry());
        if (!selected.ok()) return selected.issue().code();
        return selected.value().name();
    }
    if (kind === Rejected) return result.diagnostics().at(0).code();
    if (kind === Invalid) return result.inputIssues().at(0).code();
    if (kind === Limited) return result.limit().dimension();
    throw new Error("unreachable outcome");
}
```

This is a seed **test client**, not an alternative entry. The owning
object remains live while it lends any payload. In the portable contract
access to noncopyable payloads is a shared loan from the result. A
projection of a known wrong arm is a client contract violation and
must never return data. Ordinary failure paths use result selection,
not trapping projections or exception handling.

### Physical choice at the bootstrap boundary

The parent owns one small two-arm library operation `Choice<Left, Right>`
in `platform/choice`. `chooseLeft` and `chooseRight` take ownership of
exactly one value. `isLeft` observes the arm. `leftValue` and `rightValue`
borrow the matching value from the supplied choice. The seed uses a private closed
discriminated union of two typed cells with the same value field.
No absent slot, sentinel, unknown data, type argument reflection, public
tag mutation, cast or shape inspection. Nonmatching projection is an
invariant violation. The native shape is a concrete sum owning only the
active payload, not both payloads or a dynamic object container.
Name both type arguments when constructing one arm. The absent arm has
no input equation. Likewise specify the successful type at a failed or
crossed `Read` construction.

Use `Choice<CheckedProgram, Failure>` with the failure cases represented
as `Choice<Diagnostics, Choice<InputIssues, LimitIssue>>`. Derive the four
public constants from the actual arms; don't maintain a second tag. No
failure storage on success. The nesting is confined to `checked/outcome`,
not mirrored by every producer. `Read<T>` uses the same two-way operation
for a value or `ReferenceIssue`. Verify a scalar zero and an absent lookup
through this real operation before using it for owned data. No generic
`is<T>` check under the seed. No eager deep clone on choice construction,
projection or release. The one-shot transition is from owned builder
storage to a closed program; an outcome may be read repeatedly.

## 2. Publication is a transfer, not another checker

Discovery produces a source closure and a separate ordered root
vector. Binding consumes the closure. Once linking finishes, `Bindings`
owns the syntax tree and its source units. The temporary dependency
edges can be released. Headers read that tree during formation and
subsequent queries without retaining it.

`checked/finalize.finish` takes ownership of the completed `Bindings`,
`Headers`, `Bodies` and the sole ordered root vector, plus the selected
application `DeclarationId` or absence for a library. Publication checks
every library root position or resolves the application entry before
transferring the tables to the program. Readers consult the tree through
the completed bindings. No sink, filesystem or resolution callback.
The session alone may invoke it, after it has checked both the stop and
error states. Check these relations at closure:

1. Exactly one selected source in this grammar. Complete syntax and EOF.
   Module's ordered function children and definition inventory agree
   one-to-one, with the same owner, binding names, result and block nodes.
2. Each declaration has its actual resolved header and a concrete checked
   entry. The entry names that declaration, context, function, block,
   scope and callable type. Distinct definitions cannot share an entry.
3. All four required use associations and the single normal fallthrough
   per function are complete and linked to that entry. The module has no
   execution. Every relationship can be checked by the producing indices,
   without selecting symbols again or rescanning input.
4. The selected declaration links to its own completed entry. It is not
   necessarily the first. No failed body, recovery row, pending demand or
   trial data participates. An inconsistent internal link fails the
   implementation, never returns a source diagnostic or an accepted prefix.

For a call with a selected target, check the action at the ungrouped
callee against the recorded signature and role. Compare source targets by
declaration, family slot and argument environment. For methods check the
base, receiver access, requirement head and arguments on the name, member
and call. A library value uses its role and unique catalog position.
Include any selected operation, pattern or conversion rule. These decisions
are immutable values. Copying a decision preserves all its links.

Check relationships linearly using existing indices. Move the actual
owners once. Release scan scratch, mutable lookup-only builders and the
rest of the inventory. Never publish writable table operations. The
reader's only dependencies are completed data and typed access operations.
The original caller can release the input and start a second check.

For a declaration with a checked body or a module initializer, commit
its lexical scope inventory once, after the complete attempt succeeds.
The definition and all its contexts name that inventory with the same
typed position. Each body records the source declaration, function and
block identities and the selected signature and result. Verify the root
scope against the binding and its range against the block. A concrete
instance selects its own release image within that inventory. Never
copy lexical terminal streams or cleanup lists into specialized bodies.

Validate body results and static inputs without interning
types. Compare a generator's body result against the existing Void
domain and an extent against the existing unsigned 32-bit domain.
For ordinary and async bodies and declared static parameters, use the
same signature and binder projections as formation. A missing decision
cannot be repaired during publication.

## 3. References and ranges

`checked/references` defines distinct nominal `CoreRef`, `ModuleRef`, `NodeRef`,
`DeclarationRef`, `TypeRef`, `EntryRef`, `ScopeRef` and `ContextRef`.
A private, unique owner identity per **completed program**, domain and
bounded owner-local position distinguish them. No process-wide integer
counter, serialized session UUID, public ID constructor or table keyed
by a display name. Never use public reference objects as internal row
storage. Issue a small reference only when a client requests one.

At the seed boundary the identity primitive in `platform/identity`
creates one opaque authority for each domain of a completed program.
Bind its invariant key to the corresponding model ID or core catalog
declaration at construction. Issuance and validation both select this
same authority. No call site can supply a free domain name or widen the
key to fit an unrelated reference. The authority carries the domain.
The credential has only a private authority and ordinal. The
self-build models the authority as an owned reference and each credential
as an implicitly copyable value borrowing that issuer. The position is
an owned scalar. It contributes no origin. Use `createAuthority` once per
domain, `issueCredential` for a requested position and `inspectCredential`
for validation. Its left arm holds the position. Its right arm reports
whether a genuine credential had the expected domain but a different
owner. Neither the supplied credential nor an exposed constructor may
intercept the validating authority. A copied set
of public properties cannot authenticate a JS argument. Keep issuance
unreachable through the public reader. A credential supplies **identity
only**. All bounds and relationship checks belong to `checked/references` and the relevant
table. Native hosts may use an owner-bound identity and compact ordinal.
Do not use JS object addresses of table elements or a weak mapping per
syntax row. No global registry retaining prior programs.

Supply the key type at each generic range construction, including an
empty range. The same domain selects the authority, the range and its
issued credentials. The constructor requires explicit class arguments.
Keep the domain type invariant in the seed's emitted declarations. A
private field alone can disappear behind a single private brand at
declaration emit, making two unrelated domains type-compatible. Verify
the declaration client separately from the runtime brand checks.
Use `same(other)` on two references **of the same domain** to compare
their genuine owner and position, not wrapper identity. A foreign owner
is unequal even at the same position. The method is not a substitute for
validation at readers. Check seed credentials by the issuer's private
brand, including that of the reference itself. Do not forward an
authority, token or raw ordinal through any public accessor.

`Read<T>` has `ok()` and branch-specific `value()` or `issue()`. Returned
views borrow the completed program. Source views select their file from
its bindings. After validation, keep the appropriate typed positions for
uses and exits. Issue the requested references from that same program
when the client reads them. Read shared tables and capture plans through
loans. Select the actual method or pattern payload before projecting it.
For move validation advance a node position and borrow the operation at
that position for one step. No caller-supplied wrapper needs to survive
the lookup. Indexed range operations
use `count()` and `at(position)` with a checked position in `[0,count)`.
Invalid indices cannot access backing storage; they violate the index
precondition. Reference-taking operations instead report ordinary
`ReferenceIssue` as follows, checking arguments left to right:

1. REF01: no genuine credential or wrong domain, including a fabricated
   JS object. Do not ask the supplied object to authenticate itself.
2. REF02: valid domain but another owner, even for the same original file.
3. REF03: position not admitted by the owning table.
4. REF04: individually valid references but wrong relation, e.g. a block
   from helper A and the entry context of B, or a module supplied for
   `use` when it has no context.

Only then read the requested payload. Never use the first available
context, rerun checking or change an earlier result. Use an actual
crossed pair to test REF04. Do not export a forging operation just to
manufacture REF03.

## 4. Minimum successful observations

The following calls are fixed. Names in parentheses denote parameter
types. `Read` always carries the declared success type or a ReferenceIssue.

| Program operation | Exact success surface |
| --- | --- |
| `root()` | `CheckedRoot.kind()` selects the arm. For an application, `module()` and `entry()` return the selected ModuleRef and EntryRef. For a library, see [library roots](../P02/MODULES.md). |
| `modules()` | Range of ModuleRef in canonical source order |
| `nodeAt(uint32, uint32)` | NodeRef borrowed from this program for a position in `modules()` and a position in the corresponding source's `nodes()`. Check both public range bounds as for `at`. The result has the same identity without depending on an intermediate reader. |
| `source(ModuleRef)` | `Read<SourceUnit>` with key, logical and diagnostic paths, exact text, line/column, `root()` NodeRef, `nodes()` range of NodeRef and `node(NodeRef)` checked read |
| `declaration(DeclarationRef)` | `Read<CheckedDeclaration>`: defining module, definition and name nodes, spelling, export bit, declared type and function result |
| `type(TypeRef)` | `Read<CheckedType>`: Void or callable with zero parameters and actual result TypeRef on accepted inputs |
| `entries()` | Range of EntryRef in authored order, including private definitions |
| `entry(EntryRef)` | `Read<CheckedEntry>`: `name()`, `declaration()`, `functionNode()`, `body()`, `scope()`, `context()`, `callableType()` and `resultType()` |
| `contexts(NodeRef)` | `Read<ContextRange>`: actual applicable contexts, including a valid empty range for the module |
| `use(NodeRef, ContextRef)` | `Read<CheckedUse>` with the exact [role and payload](CHECKING.md#3-bodies-and-execution) |
| `exits(ScopeRef, ContextRef)` | `Read<ExitRange>` for this exact body and context; a plain empty block has normal fallthrough, no result and no cleanup |

`SourceUnit` exposes `key()`, `logicalPath()`, `diagnosticPath()`,
`text()` (the exact immutable string), `lineAt(offset)` and
`columnAt(offset)` for covered positions including EOF. `node` checks
the unit as well as the program. The resulting node exposes `kind()`,
`span()`, `children()`, `exported()` for functions and `name()` for
bindings. `nodes()` is preorder. The declaration exposes `module()`,
`functionNode()`, `nameNode()`, `name()`, `exported()`, `callableType()`
and `resultType()`.

Use `kind()` and typed role-specific access for types, uses and exits:

| Observation | Reads valid for that arm |
| --- | --- |
| Callable type | `parameterCount()` (zero) and `resultType()`; Void is a leaf |
| Every checked use | `node()` and `context()`, exactly the requested references |
| Function declaration use | `declaration()`, `callableType()`, `entry()` |
| Defining name use | `declaration()` |
| Type annotation use | `type()`; see [positional signatures](../P02/SIGNATURES.md) |
| Block use | `scope()`; pass this and `context()` to `exits` |
| Normal exit | `block()`, `scope()`, `context()`; no result operand. Read cleanup on the owning [exit range](../P07/UNWIND.md), not on each exit. |

`Diagnostic` exposes `code()`, `key()`, `diagnosticPath()`, `span()`,
`line()`, `column()`, `related()` and the typed facts in
[Diagnostics](DIAGNOSTICS.md). Spans have `start()` and `end()`.
Related sites carry the same source coordinates. `InputIssue` and
`ReferenceIssue` expose `code()` and their own typed facts, not a
pretend span. `LimitIssue` distinguishes configured and physical refusal;
`dimension()`, `site()` and the corresponding exact counts or capacity
cause are readable without a program.

A reader needs no internal indices to navigate
from a root to every checked fact. The source view is **not** the mutable
input descriptor. Issue public types by re-export, not a hand-maintained
second set of declarations. No emission, runtime target or P02 shape is
needed to pass [the client tests](VERIFICATION.md).

A checked context retains an optional specialization key. Resolve a
present key by borrowing the registered instance. A query in a context
without a key observes the original type. Validation and publication
apply the same projection to signatures, arguments and receivers. A
required concrete specialization missing from a generic executable is
an internal error.
