# P05 — fixed storage and bounded indices

[Shapes](../../GENERICS.md#static-values-and-shapes) and
[trusted boundaries](../../BOUNDARIES.md) define the operations. This is a
source contract, not memory layout, an expansion into fields, or a target
library search.

## Declaration authority

Use explicit imports from the selected standard module
`"tsonic/collections"`. It supplies exactly these two typed families, with
both type and value roles. Neither is in the prelude. Use the same closed
catalog, named links, original references and project qualification as
`"tsonic/core"`, but disjoint exports. A route cannot replace either.
A type-only edge supplies no constructor or static member. Renaming and
re-export preserve the original identity. No synthetic source module,
dummy constructor body, or compiler rule for an arbitrary same-named class.

| Family | Type inputs | Construction | Storage |
| --- | --- | --- | --- |
| FixedArray | value type T, static uint32 N | `new FixedArray<T,N>(...)` | N inline owned T, in source order |
| Fin | static uint32 N | `Fin.from<N>(i)` only | a uint32 strictly below N |

Resolve a static input where the selected declaration places it. Use
the same exact integer, lexical static parameter, evaluated immutable
binding, and pending-header machinery as a declared uint32 static
parameter. No fictitious source binder. A wrong arity is SIG03. A
non-uint32 static term, including a literal outside that domain, is KIND03. Ordinary value arguments must be well formed
even when storage is empty. Do not treat these mixed-kind families
as unrestricted higher-kinded constructors.

## Identity and structure

Intern each applied family by its exact ordered arguments. Expose those
arguments in the ordinary checked type reader, including the original
symbolic static variable in an open definition. Substitution visits the
same ordered children; inference matches only equal heads. Matching
`FixedArray<_,4>` does not erase the extent. A distinct head, a changed
extent and a changed nested element are distinct tests. An alternative
with a wildcard remains a pattern, never a value.

A Fin is implicitly copyable. Transferring an array transfers the
elements; no aggregate implicit copy. A zero extent stores no T. In
storage-cycle checking, descend to T once for any positive or unconstrained
extent; never allocate proportional to N. Retain the difference between
zero and nonzero through generic storage projection. A size-dependent
obligation cannot be discarded when the declaring type is open.

## Value use

An empty argument vector is legal at zero length, or with a numeric,
boolean or absence-admitting element. Record zero fill separately from
explicit elements. Otherwise accept exactly N owning arguments, each
checked in T's context in source order. No user variadic callable and no
signature expanded to N parameters. Never create a Fin by defaulting,
casting a uint32, or calling a public constructor. Its sole factory takes
one uint32 and returns a bounded value or absence. It is not a bounds
fault when the factory fails, including for every input to Fin<0>.

An index selects base then subscript once. A uint32 index uses the
[constant boundary](../../GENERICS.md#constant-expressions) shared
with shifts. A proven invalid constant is a source error, even in
an untaken arm. Revisit a pending constant comparison with the selected
static arguments in every closed context. Dynamic uint32 indices require
a failing bounds check before any projection. A matching Fin authorizes
access without an additional check, not non-aliasing. Publish the actual
checked mode, input nodes, element type, and fixed extent, not a guessed
runtime representation.

### Constructing and observing values

Bind a constructor by its actual value and a factory by its value-qualified
receiver and member. A parameter called `Fin` shadows the library; a named
alias of the library still owns `from`. A bare reference to the factory is
not a first-class generic callable. Use ordinary extent formation on both
heads. In particular `Fin.from<size>(index)` and `new FixedArray<int32,size>()`
select the same term for the same lexical size. Width is not an operand.

* Publish `FixedArrayZero` or `FixedArrayElements` at the construction,
  according to the written argument vector. Both expose the actual target
  and library identity. Check the element as a value type even for zero
  extent. Check each supplied **owned** operand once in its element
  context; do not infer a default from a caller's element substitution.
  If the length is open, check only the outstanding length equality at
  each closed use. An empty list with no promised implicit element zero
  requires length zero. For example `new FixedArray<string,N>()` closes
  at 0, not at 1. A nonempty list must always match the extent.
* Publish `FinFrom` at the call with the selected library identity,
  a uint32 input and exact optional result. Thus `Fin.from<4>(4)` is
  a checked factory call, not a diagnosed subscript. Neither operation
  has a source initializer or executable entry. Read `callee()`,
  `argumentCount()` and `argumentAt(slot)` in source order, not a
  reconstructed signature of length N.
* Width work follows the actual argument list only. Reject nonconstructible
  heads with CALL05, wrong value counts with CALL02, and mismatched
  established inputs with CALL03. Keep failed specializations linked to
  the use requiring the exact length. No selected reader on failure.

Direct places use the owner's permission. Separate two constant indices
only on exact unequal values. A dynamic subscript may alias any element;
the same holds for two Fin values. No per-element analysis at declaration.
Whole-array use overlaps every element. Assignments must not duplicate
the base, subscript or right operand. Neither a successful bounds test nor
a local spelling grants write authority.

### Element operations

Publish IndexRead, IndexCopy or IndexPlace on the original Index and
ReplaceIndex on a plain write. Retain both the exact storage type and the
current read type. The selected context owns the bounds decision:
`indexMode()` is Constant for an established uint32, Bounded for a matching
Fin and Dynamic for an unresolved expression. A template without the
needed inputs must be examined again in each closed instance. Reject a
constant outside the width with INDEX01 (exclusive limit, actual index,
related base and, if present, specialization); reject incompatible inputs
with INDEX02. A readonly base cannot authorize a write.

Keep the exact ordinal as an optional unsigned word. Record a matching
Fin separately and only when there is no exact ordinal. Neither a Fin
proof nor an unknown integer identifies a particular element for
overlap or capture. A missing evaluation answer interrupts checking.
A completed dynamic answer keeps the ordinal absent.

Settle each deferred bound in the context that owns the proof, before
publication. For instance with `two(): uint32` returning 2, the module
initializer `new FixedArray<int32, 4>()[comptime(two())]` is initially
unresolved. Once mandatory requests settle, validate the subscript and
store 2 on that same module use. A value of 4 fails instead. A dynamic
call without the request remains dynamic; a Fin remains bounded. An
instance-specific proof belongs on the instance and must never modify
the template. Keep the instance key across evaluation. Read the closed
extent before querying the fact, then reopen the instance only to store
an established ordinal. When the index is already known but the extent was open,
check that index against the closed extent without duplicating it. Only
a module read or copy without a place may settle on the original use;
never revise a place, refinement or access grant after selection.
`constantIndex()` returns the exact uint32 (including zero) only for
Constant mode. It rejects Dynamic, Bounded and non-index uses. Both
readers consume the same fact; neither evaluates a source expression.

Intern a constant element by base, index and element type. Identical
source subscripts after different union tests can designate different
storage types. Do not treat an arbitrary index as a stable cell; retain
the last exact prefix for overlap and invalidation. Evaluate subscripts
inside-out along a direct path, under earlier argument loans. Protect the
base against replacement while resolving the address, then acquire the
selected grant. A mutable call inside the subscript cannot revoke its
own containing payload.

## Checks

Exercise [C03–C08 and D04](../../TESTING.md) with aliases, module and
local inputs, shadowing, zero/one/maximum extents, invalid storage cycles,
open and closed generic contexts, real publication and refusal at the
earlier work limits. Test index 4 into length 4 as an ordinary constant,
a dynamic integer and a failed factory. Pair a read-only selection with
a mutable one. Use 2 and 65000 of length 65536, the same cell twice,
dynamic pairs, whole/part and mismatched Fin. Runtime events, failures,
cleanup and cost need actual emitted execution at P11; no source-only
test closes that target gate.
