# Loans, origin contracts and last use

Implement [ownership](../../OWNERSHIP.md#provenance-in-signatures),
[resource lifetime](../../RESOURCES.md) and the [checked boundary](../../LLD.md)
as one relation. Syntax selects neither authority nor a runtime representation.
Every entry below is relative to an actual checked signature or occurrence.

## Formation

Resolve the outer head by the same type binding as other core applications.
A local alias spelled `borrow` is ordinary; a renamed core import has the core
meaning. Groups do not hide position. `borrow<T>` is not a read parameter:
ordinary `T` already grants that access. `mut<T>` in an input grants exclusive
access during the invocation. In a result or initialized local these two
heads denote an actual read or exclusive loan. They do not make an owned
type, allow arbitrary nesting or escape through a type argument. Reject
conventions in illegal positions (SIG08), non-value referents (SIG01) and
loans with no initializer. A named local loan binds a place once; assigning
through it updates storage, not the origin. A `const` binding can read its
exclusive referent but cannot write or regrant exclusive access.

```ts
function choose(flag: boolean, first: mut<int32>, second: mut<int32>): mut<int32, first | second> {
    return flag ? first : second;
}
function read(token: Token): borrow<int32> { return token.count; }
```

The last argument of a qualified loan result is a signature-origin term.
For `origins<T, map>` it is a field map or carried origin term, never a
structural object type. Keep ordinary TypeApplication, TypeHead, TypeName,
SelfType, GroupedType and UnionType syntax. An OriginMap contains ordered
OriginField nodes with a BindingName and a term. A nested map has that same
shape. Only the resolved core head establishes this namespace. Inside it,
resolve names in the immediate signature, including function types with
their own slots. Resolve SelfType to that signature's receiver, not the
enclosing class's type. Class loan fields see the class's constructor
signature. Preserve the exact syntax occurrence for diagnostics and checked
observations. No fallback to an import, type binder or surrounding value.

An origin leaf identifies a formal position or the receiver. Represent
every bound at a result path as a unique ordered set, receiver first then
numbered parameters. The empty path means the entire result. A field
path is ordered actual declaration identity, not text, and alternatives
at the same path share the conservative bound specified by ownership.
Checked origin entries expose the path, the formal and, for an actual
invocation, the corresponding use. Distinguish no such entry from a
receiver entry; an invalid entry index is out of range. Keep the access
and origin relation in callable identity and preserve through substitution,
requirements and callback matching, but do not overload by result or mode.
An origin name is not a runtime parameter or hidden tag.

For a direct result, enumerate eligible roots by convention, not type
similarity: shared accepts read or exclusive, exclusive accepts exclusive.
An ordinary consumed owner cannot lend its own storage on return. A
storage projection and a dependency carried by a view are distinct;
substitute the latter through the view's real field map. Only an owned
input can transfer an exclusive carried loan outright. A borrowed view
can supply a child only with its parent dependency. Omit a term only when
there is exactly one eligible root for that path. An explicit set may be
larger than the set of observed body returns. Every advertised name must
be eligible; do not infer from the body, including private fields. Reject
unresolved, ambiguous, ineligible, missing or extra contract entries
(ORIGIN01). For field maps require real loan-bearing paths and reject
duplicates; a single forwarder can stand for an intact carried subtree.

## Checking the body and substituting a call

An ordinary result expression supplies an owner. A loan result instead
requests storage; do not request an implicit copy from a noncopyable
referent. Check each result leaf, including alternatives, against both
the required access and the declaration's own origin set. Projection from
a root preserves that root. A local loan transmits its source, not its
own binding lifetime. Returning a local owner, an input owned by this
activation, a temporary, or a place outside the declared bound is ORIGIN02.
A non-place or an inexact exclusive location is not repaired by a
conversion. Plain reads, whole writable storage and proven writable payloads
retain the [ordinary access distinctions](../../OWNERSHIP.md#writable-storage-and-narrowed-payloads).
Reject unauthorized loan acquisition, taking ownership of a loan and
implicit copy from an exclusive result (LOAN01). An explicit copy creates
an independent result only with the actual copy capability.

Select the real endpoint once. Substitute each declared result dependency
with its prepared receiver or argument and the dependency chain of that
actual. A reborrow keeps the parent suspended for the overlapping portion.
For `choose(flag, a, b)`, the result can denote either writable input even
if the implementation always picks one. Do not discard a possibility from
the called body, insert a runtime origin test, or infer separation from
different parameter names. The same rule applies to function values. A
field selection appends actual stored projections. Preserve guard and
case dependencies and distinguish backing roots from storage of a view.
At a call, full-expression temporaries may support immediate use, not a
stored or escaping loan.

## Liveness and teardown

Inferred local binding of a returned loan preserves it. A use through a
derived loan also needs all its supporting origins. The deciding condition
is a reached path from grant to conflicting event to another demand for
that grant. Keep the dual of backwards demand in the existing forward
flow cells: acquisition installs validity, conflict removes validity on
that path, and a use (including a held argument at invocation) requires
validity through every parent. An invalidation alone is not an error.
This allows an owner access after last use, without guessing a last token
offset, rechecking the body or maintaining a second graph. A branch joins
validity over normal incoming paths, not unconditionally across siblings.
Back edges include the step and continue destination; break reaches only
its selected exit. Iterate changed loop inputs to stability. Preserve distinct handler, pending
return and finally continuations. Owing cleanup that reads a loan is a use;
dropping a trivial loan slot is not. Reject a conflict with a still-live
derived grant (LOAN02), including invalidating the payload or lifetime
on which it depends. Ordinary overlapping arguments remain ACCESS03.
A write through a child uses the child authority and reaches the actual
place even if an error is raised afterwards.

```ts
function edit(flag: boolean, left: mut<int32>, right: mut<int32>): void {
    let selected = choose(flag, left, right);
    selected += 1;
    left = 0;
}
```

The overwrite is legal here but not before the increment. A read of
`right` before that increment also conflicts. A read of a disjoint field
does not. A conditional last use on one branch does not impose a loan on
a disjoint branch; a read on the next iteration does keep its support
live across the back edge.

A returned view preserves separate field mappings; overwriting an
input/output slot cannot replace its backing with shorter storage.
Capture formation supplies ordered source places. A borrowed capture
inherits the actual read or exclusive support until last invocation or
escape. A moving arrow consumes eligible owners in first-use order and
retains carried origins. No transfer from a borrowed referent, inferred
copy due to escape, or lost exclusive invocation requirement. An invocation
must restore its environment on every exit. A guard or loan cannot cross
a suspension while live, including through cleanup.

## Closure criteria

Exercise [D03–D10](../../TESTING.md), including explicit and inferred
origins, aliases of core heads, same-spelled user declarations, nested
callable scopes, receiver plus backup, storage versus carried support,
reversed field assignments, precise last use at branches and backedges,
reborrows, abnormal exits and captured environment use. Inspect selected
origins and exact source relationships, not just acceptance. Check both
positive and crossed controls. At every reached work cut, no partial
program. Charge before inspecting input vectors, path components,
substitution and flow updates; no all-pairs combination of alternatives,
recursive host stack or runtime machinery for a static lifetime.
