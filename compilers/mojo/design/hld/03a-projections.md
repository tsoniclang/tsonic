# 3A. Saved projections

## A projection made in this body

A suspended frame may move. An address into its old fields cannot be a
frame field. Keep the owner and the selected position. Rebuild the
reference in the current frame where the program reads or changes the
place, including in cleanup. This is the same place naming operation
as for a short loan. A scalar read already represented by its value
needs no address.

Use the selected binding's Storage.support and the applicable
Resumption.support and live parts. Each Support names the part,
backing, rights, last use and permission to reborrow. Location gives
the root and path. A SavedIndex names a constant or a saved binding.
Store the named backing and positions, including if a loan itself is
elided. Recreate a loan only with the supplied reborrow permission.
Otherwise retain an origin-qualified reference to stable typed backing
whose address cannot move with the frame.

Keep index evaluation and the checked bound at their original points.
Use the saved index on every path out of the wait. A mutable source
variable is never a substitute for that saved value. Use the same
rule for a temporary argument and a local. A call result requires the
selection made inside that call and is outside this direct case.

Check a field, an element chosen by a call with an observable effect,
a change through a loan and a failing bound before the wait. Inspect
the frame fields as well as the result after a pending turn.

## A function returning an element of one input

Use Signature.result.origins and the concrete supports of each returned
part. Emit one result convention for the closed signature, across
ordinary, method and function-value calls. For an input-backed location
that may need rebasing, return the selected coordinates with the grant.
The result can be one index for a single element of a single input.
Do not inspect the called return expressions to select a second form.

Pair each origin with the evaluated actual. Keep the selected backing
and index in the caller. A returned native reference is sufficient when
the backing stays stable for the entire right. The call runs once. A
successful return installs the position. All uses of the loan address
the element in the current backing. Keep the one bound in the producer,
including its original failure path. Neither side needs pointer
arithmetic. A saved position cannot stand for a choice of owners.

Check a selector with a side effect, several return sites, ordinary
and suspending users of the same function, a wait that really yields,
and an out-of-bounds failure. Check the field type and the location
of the bound in addition to the runtime values.

## Forwarding an element position

For a forwarded result pass the granted coordinates with the corresponding
origin. Map formal alternatives to evaluated actuals by their published
positions, including a reversal of inputs. Preserve each checked index in
path order. Do not inspect a helper's body, re-evaluate its selector or
generate a special forwarder. Keep the same ABI at closed indirect calls.

For example, if `pick(a,b,i)` can return either input's element and
`reverse(a,b,i)` passes b before a, the two result tags at the outer
boundary select b and a in that order. No index is applied to the unchosen
input, which may be empty. A later change of i has no effect.

## Choosing a backing and a path

Use the alternatives of the selected result and their support paths.
Carry a native tag only where the backing or path differs. The value of
the tag selects a declared origin and coordinates, never a local binding
number from the producing body. In the waiting caller retain every required
backing through the last specified use. Select the actual path before any
field, element or arm access. A reference into a moving frame is formed
at use from the current origin. It cannot itself be a saved field. The
producer owns the original evaluation, failed bounds edge and cleanup.

Check both choices after a real wait, including an empty unchosen
input, two fields of one owner, a forwarding call that swaps the
owners and ordinary calls to the same function. Check the saved
field and the absence of stored addresses as well as the values.

A list literal needs its declared element type before it enters an
optional cell. Evaluate it once in a typed local and move it into the cell.

**Path encoding.** For one variable component use UInt32. For a tag and
index use UInt64. For longer paths use a fixed array of UInt32 with the
tag first and positions in path order. Set unused positions to zero.
A non-recreatable right uses stable typed backing and its constrained
reference. Recursion, forwarding and a change of call shape confer no
additional permission. No ordinary call, selector or check repeats on
resumption.
