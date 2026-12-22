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

The result interner owns each access mode and ordered origin list together.
Reserve result binding zero for a value with no carried origins. Signatures
and suspended statements retain a copyable result binding ID in that table.
Inspect the record by borrowing it during lookup. No row loan survives
further interning. Substitution preserves the ID when it changes types
without changing the signature's origin terms.

Use two separate closed, copyable domains. Result mode has value, read
and mutable at positions zero, one and two. Origin extent has leaf, common
and subtree at the same respective positions. Use the same mode codes for
a binding and its providers. Intern the codes directly. Compare modes
by value, including when validating a local use against its declaration.
Translate argument and receiver conventions at their own decision points.
Only the checked reader spells the public result modes and origin shapes.

The proposed binding owns a packed sequence of field declarations.
Append the fields for a selected path once, on its first provider.
Each provider at that path records the same range. An empty path needs
no field storage. Discard traversal storage after selection. Access a
field through the binding and the provider position, checking the depth
within that path before indexing the sequence. Intern by field identity
in order, independent of range offsets. Charge the path copy once and
the field walk for each provider before interning.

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

Build the path shape from resolved declaration bindings. Traverse type
aliases and applications with the binding of the actual arguments; a
formal argument follows its declaring binder, never a same-spelled name.
This uses neither the body nor the order in which another field header
is materialized. A field declared with a direct loan terminates the path
at that field. Otherwise descend owned fields in declaration order.
Union arms and array elements contribute a common bound at their parent,
not distinct selector fields. Callable values contribute their environment,
not a path through the callback's result. An interface payload contributes
its carried dependencies at the interface path, not publicly selectable
fields of its hidden class. Keep the actual supporting grants through
forwarding. A loan of the receiver itself still requires live receiver
storage. Check replacements against the destination's origin contract,
not just the interface type. A reference object's fields
are independent storage; they cannot declare a loan. Resolve an explicit
field-map entry against the corresponding nominal owner, including across
files. Consume every entry once by identity; omit only inferable paths.

Walk field and application paths depth first. A pending field keeps
its parent's field count and its own declaration. Restore that prefix
on entry and append the field only for a selectable path. Application
rows identify the declaring owner, application and outer scope by
position. Save the active row count separately from the scope being
looked up. An actual can refer to an outer scope while an unvisited
sibling still needs the inner substitution. Reuse rows after that
branch ends. Only completed paths retain an ordered field sequence.

Record whether each path denotes a loan leaf, an intact abstract
subtree or a common bound. For an owned forwarding input, compose the
actual paths inside out. For example, installing a pair with two loan
fields into the generic field `item: T` preserves `item.left` and
`item.right`. The field named item alone cannot select either inner
origin. A common bound instead keeps every contributing support at the
same path. Do this at array construction and interface or union delivery
as well as when applying a signature. An element write cannot retire
the other elements' supports. A projection captured by move takes just
the overlapping active supports. A retired support contributes neither
a capture nor a suspension dependency.

Form the correspondence on the declared signature. For a carried input
whose nominal owner occurs along the result path, take the suffix from
that owner's first field. For example, `item.left` selects `left` of
an incoming pair and `item.left` of an incoming wrapper. Match by
declaration. For an intact abstract input the selected path is empty.
With no correspondence, preserve the common bound. Intern this choice
and keep it under substitution. Select overlapping incoming leaves,
strip the selected prefix and attach the result path once. Only an
intact subtree retains further detail beneath it.

Begin the walk with the actual result or storage convention. A value
requires its carried contents, an exclusive grant requires its mutable
referent and a read grant requires its shared referent. A temporary
operand may supply immediate access. A guard checks the receiver at
lock acquisition. A replacement follows the carried value up to the
protected destination root.

Visit demands outside in and apply their origin maps inside out. Keep a
result binding key and origin slot for a declared step, or group all
payloads at one common bound. A step refers only to an earlier outer
step. Enqueue siblings in stack order, sharing their enclosing prefix.
On resumption trim only the steps above that demand's prefix. Resolve
the origin in the checked binding when applying the map.

A support retains a field range in its invocation's place table and
whether the bound is common. Share equal sequences, including repeated
installations. Reading a subobject can advance the start of the range.
Installing it elsewhere attaches the new prefix once. Keep common and
precise bounds distinct in the support key even when their fields and
source place coincide. Intern that key beside the support paths, using
the active suffix and the carried, exclusive, cleanup and common flags.
An empty path needs only its flags. A later replacement through the common bound
must still account for the whole value. Only the replacement summary
that outlives this invocation needs to copy those fields.

At body entry, distinguish the carried leaves of an owned input from
borrows of the storage holding it. Track the original input path as
well as its present path through moves and installations. Replacing
one field must leave the other incoming leaves available. Require
each forwarded leaf to satisfy the same path selection the caller
will apply. A carried input is a terminal origin for retention even if
the original slot has since been reused.

The constructor's selected signature has the same result binding as any
other producer. Its paths describe the constructed owner, **not** a
value returned by the constructor body. Execution of that body still
returns void. An origin records the leaf access and whether it forwards
an owned actual's carried dependencies rather than borrowing its storage.
These participate in canonicalization, substitution and checked queries.
For `this.left = a` in the StereoView example, acquire the read referent;
do not copy a Camera. Check the right hand side against the `left` path
only. A later write through a loan accesses its referent, requiring an
exclusive loan AND a writable containing path.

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
own binding lifetime. A local owner carrying loans still owns its own
storage. A borrow of that storage cannot escape by following its contents.
When one owned input is forwarded intact, require that input in every
covered result leaf. Alternatives within a leaf are a union of possible
sources, while separate leaves impose separate requirements. Returning a local owner, an input owned by this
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

One invocation owns its place table. Identify a place, its parent and
its first uncertain prefix by positions in that table. The prefix is
the containing location immediately before the first dynamic index.
Only the originating table can resolve those positions. Never retain a
parent address across an insertion. An unknown index still creates a
distinct projection. Its possible overlap includes the entire prefix.
For invalidation, visit only tracked descendants under that prefix.
Schedule child groups by position and resolve each child in the same
table before changing its flow state. Charge every visited edge, even
for a leaf. A payload write preserves the exact root refinement.
A candidate preview uses the same established positions. Transfer the
table for that preview and restore it before applying the result.
An observation that outlives this invocation must save the actual
field declarations it needs while the table is available.

Represent each support with its original place, precise use, acquisition
permission and result path. Validity is a flow fact per support. A
projection needs only overlapping paths; an operation consuming the whole
view needs all of them. At an independent storage demand, follow carried
dependencies to their non-forwarding uses or to real forwarded formals.
A read of a consumed input's own storage is a use site, **not** permission
to transfer the formal. A conditional contributes only normally delivering
arms; the present left side of a coalescence is a different delivery from
evaluation of its fallback. Joining those facts does not evaluate source.
At a call, full-expression temporaries may support immediate use, not a
stored or escaping loan.

For an argument like `new View(a)`, end the constructor's input grants
when construction finishes. Immediately deliver the result's declared
supports with their own permissions. Hold the selected paths through
any intervening subscript and through the consuming call. A projection
uses only the overlapping leaves. Apply the same rule to a copied view
and to the loans carried by elements of an explicit fixed array. Preserve
independent fields, unrelated constructor inputs and the freedom to
reuse a moved slot.

Translate a formal or receiver convention to an operand demand when
scheduling it. Keep address evaluation, store, explicit movement, transfer
to a consumer and invocation distinct from read, exclusive, owned and
ordinary evaluation. The result retains its declared convention. Derive
the demand on each selected source only after reading that convention
and the source's actual grant. Use the same demand for conflicts with
earlier operands and outstanding loans. Record whether each required
origin is exclusive. Only the store itself can bypass reading a displaced
value, whose cleanup and retained support are checked at installation.

One schedule fixes the order of operand visits and their continuations.
Each scheduled operation has one control position and the payload of its
own kind. Keep operands in their own stack and allocate other stacks on
first use. A conditional opens after its test and before either arm. A
short-circuit expression opens after its left operand, with an empty
first arm. Keep one branch record through the alternate and join.
Transfer a scheduled fault or close exactly once and resolve a delayed
selection by its original invocation place key. Advance through
projections by node ID. Read the selected operation for that step,
locate storage before recording any copy, then consult the current
decision when scheduling the base. A handoff retains its invocation
node and signature. No step reassigns a borrowed operation.

The ordered operand walk owns its open flow splits, pending delivery
buffers and projection steps. Keep a split until the join succeeds.
On refusal restore the active splits from inner to outer. Only lend
the current initialization state for the operation using it. A queued
operand refers to a delivery by position. Check every alternative
against earlier operands before activating that delivery. Pass only
the newly selected grants to each pending index guard. Retire the
buffer when the matching delivery runs, or after forwarding a temporary
result's grants to its guards. Resolve projection steps by position
even when both arms use the same suffix.

For a field or element of a borrowed call result, root the projection at
the selected grant occurrence, with its declared referent type. Index
these roots separately on first use by call site and callable signature.
That signature includes the result type and its origin binding. A preview
and replay selecting the same signature share a position. A different
selection cannot inherit the earlier permission, even with the same
referent type. Carry the result binding position through projections and
obtain the required access from that binding when tracing support. This
records where to project the location returned at execution. It does not
identify an independent owner for alias analysis. Substitute the grant's
declared supports before the first subscript, keep them through the last
use of the address and never run the base again at the store. A formal
origin bounds the storage but does not prove the call returned that
formal unchanged. Do not append a result index to a guessed caller array.
Thus `edit(a)[0] = 7` is writable and `edit(a)[change(a)] = 7` conflicts
if change needs access to a. A value result confers no such permission.

At a write to an input/output location, prove each new carried dependency
against the incoming slot, including its path. A dependency on the
slot's own address is different from its existing backing. A direct
forward of the same backing is valid, as is a value carrying no loans.
Unrelated and shorter backing must fail at the write, before a later
throw or return. Apply this rule through aliases and projections. Keep
initial installation of a constructor's loan field under its declared map.

Classify a destination along its checked place path before recording
replacement. Persistent storage requires an independent value even when
the check must wait for specialization. Constructor installation and
uncaptured local reassignment can install new support. A captured local
or a write through a grant must preserve the backing contract. A resource
cut during classification supplies no permission at all.

For a copy through a direct local alias, follow the checked place and
project the selected part onto it before obtaining its current contents.
Stop at the protected input when comparing replacement origins. Thus
`let old: borrow<View> = slot;` followed by `slot = copy(old);` may
forward the existing shared loans. A new view borrowing the slot itself
does not meet that condition. Check ordinary alias validity at the read.
No replay of an index, inference of a particular location returned by a
call, or redirection of an actual reborrow is permitted.

For a repeatable arrow the captured slots survive each invocation,
including slots owned by a moving arrow. Treat these as inputs whenever
their contents can carry loans. Replacing a captured view with one
backed by an invocation local fails even if the body never reads it
again. Forwarding its own backing or storing an independent value is
valid. Locals declared inside this invocation still use its flow journal.

For a constructor, check each installation into owned receiver storage
against the declared result path, including a second assignment or an
update below a nested field. Keep the reaching supports on the receiver
at those paths. A field place records the actual delivery convention.
An empty loan field binds a location. A write through an initialized
exclusive field supplies a value to the referent and must preserve its
backing. Use that one decision to select the right hand side, account
for ownership, run a required evaluation and expose the checked use.

For an owned local that can receive a different view, install the new
sources after successful evaluation. Retire the replaced supports,
preserve siblings, and join alternatives through the existing flow
journal. Protect the destination address during evaluation. At the store,
invalidate overlapping derived grants even when overwriting the whole
slot. Require the previous supports for a write through a loan, an update
that reads the value, or teardown that can observe the old backing.
Discarding the previous trivial loan needs no such access.
At acquisition for installation, reject a loan of the destination owner
itself (ORIGIN02). Follow active parent grants, including a borrow of
a sibling inside the same relocatable value. Forwarding a loan already
carried by an owner is distinct from borrowing its storage. Ordinary
simultaneous accesses to disjoint fields remain legal.
An absent alternative on one branch does not invalidate the
other branch. A conflict on a path that actually carries that support
does invalidate it. A later transfer sees the reaching sources rather
than just the declaration initializer. No runtime test selects a lifetime.

## Liveness and teardown

The invocation owns both the support graph and the flow journal. For an
operation changing both, take exclusive access to the invocation once.
Use binding positions and revisions to find graph entries. Finish reading
or editing an entry before changing a validity cell or extending a path.
Reacquire the entry by position if another source needs it. Keep a
displaced source in the graph for other paths, and retire only the
overlapping grants on the current path.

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
For an expression conditional, check the test once, fork grant validity
on entry to its arms and join only the arms that deliver. A failure in
an arm sees the grant state reached within that arm. Collected argument
grants still become active together after the choice.
For `&&`, `||` and `??`, evaluate the left operand before splitting.
One path already has a result and the other evaluates the right operand.
Keep the latter's conflicts at its reached failure sites. If it cannot
deliver, none of those conflicts reaches the continuation of the former.
Back edges include the step and continue destination; break reaches only
its selected exit. Iterate changed loop inputs to stability. Preserve distinct handler, pending
return and finally continuations. Owing cleanup that reads a loan is a use;
dropping a trivial loan slot is not. Reject a conflict with a still-live
derived grant (LOAN02), including invalidating the payload or lifetime
on which it depends. Ordinary overlapping arguments remain ACCESS03.
A write through a child uses the child authority and reaches the actual
place even if an error is raised afterwards.

Keep one current binding per local. In the reverse index for a backing,
store the binding position, its revision and the source slot. Installing
another projection extends the same binding. A fresh bind at the same
local advances its revision once per admitted visit. Skip retired
revisions before reading any slot, including when a new list reuses
that slot number. Charge the complete reverse scan in insertion order.
Only the current binding owns its source list and determines exclusivity,
the overlapping place and pending-return protection. Observe a stable
whole binding through a read loan. A projection or a binding with
installations can produce a separate list of the active supports. Even
an empty filtered list is the complete answer. A missing binding is a
different result. Read any reuse revision from the same binding.

For replacement analysis the first saved observation owns its backing
records. A repeat of a stable revision refers to the first observation
by position. Index each use site directly to that owner when building
the graph. Keep the demanding site for propagation and diagnostics.
Rewinding a repeat leaves its owner and revision index intact.

Select the destination before checking a result bound. A constructor
installation qualifies paths by the field being installed. An intercepted
return collects the actual backing places reached through parent grants
for protection during the finalizer. Preserve the original sources for
permission and acquisition checks before binding that protection.
A direct return has no additional protection list.

At an exit retain the decision whether only cleanup needs the old
support. In that case filter the first edges by cleanup use. Follow
every required ancestor of each retained edge. An acquisition for
installation checks the full selected source and rejects a path back
to the destination root. No cleanup-only query can grant installation.

During construction, an empty loan field takes a location, not an owned
value. A ready mutable field receives a value through that location.
A read field cannot be updated. These are different operations even
when the referent is a copyable scalar. In
`if (flag) this.x = a; this.x = b;`, the last assignment would require
both a new grant of b and an ordinary delivery into a depending on the
incoming path. There is no single selected argument convention. Reject
that mixed state, rather than silently rebinding an existing loan or
inserting a dynamic test of the grant. Initializing on both branches,
then updating the referent, has no such ambiguity. This restriction
does not apply to ordinary owned fields: both paths consume an owner.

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
Capture formation supplies ordered source places. Select the outermost
captured prefix of each occurrence. The first occurrence fixes its
position, including when a descendant comes before that outer place.
A write by any occurrence upgrades that entry without changing either
its site or the occurrence mapping. A borrowed capture
inherits the actual read or exclusive support until last invocation or
escape. A moving arrow consumes eligible owners in first-use order and
retains carried origins. No transfer from a borrowed referent, inferred
copy due to escape, or lost exclusive invocation requirement.

A search for a captured loan selects a frame position and the binding
position within it together. Resolve the selected frame before reading
its binding or any path. Use those positions only for the current
observation, before a frame is retired or a binding changes.

While checking nested arrows, the current flow owns a single stack of
paused invocations. Transfer the stack out of the current flow before
pushing it, and give the stack back to the parent after removing that
parent. A paused flow never retains its stack. Inspect the current
journal first, then each enclosing journal from nearest to farthest
only while the root is captured. Stop at the first carrying journal
or the defining invocation. Admit one access step per inspected
journal. A preview or detached trial starts with no enclosing stack.

Construct each initialization journal in its own local flow. For an
argument preview, admit the refinement walk and copy just the active
refinements and reachability. Hand the established place table to the
preview by emptying its previous slot. Return it before handling any
preview outcome, including interruption. If the preview was the first
to need places, its table ends with that trial.

A stored callback needs exclusive invocation if any reaching environment
writes. Replacing the callback retires that requirement along with its
previous supports. An exclusive callback parameter can supply a writer.
Preserve the resulting access on the checked value call. A shared
callback, returned callable or ordinary container element must allow
read invocation. Moving a writer into the callee position supplies a
fresh owner with the same invocation requirement. Consume the source
once and require the moved environment's supports through argument
preparation. Moving it into a shared or ordinary owned input cannot
erase exclusive invocation. An invocation must restore its environment
on every exit. A guard or loan cannot cross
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
