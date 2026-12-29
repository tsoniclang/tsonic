# 3A. Saved projections

## A projection made in this body

A suspended frame may move. An address into its old fields cannot be a
frame field. Keep the owner and the selected position. Rebuild the
reference in the current frame where the program reads or changes the
place, including in cleanup. This is the same place naming operation
as for a short loan. A scalar read already represented by its value
needs no address.

Use part 24 §7 of the shared design. At a possible suspension the live
support gives the granting operation. For a direct borrow of a whole
owner, a field or an element, use that borrow's checked place. Follow
the unique initialization through the temporary to the named loan.
A copy of the right gives no permission to choose a different grant.
Only omit a binding when its one producer supplies this exact path.
The owner and each saved selector remain live by the frame answer
at that suspension. Keep those variables in storage even when the
loan itself has no storage.

Keep index evaluation and the checked bound at their original points.
Use the saved index on every path out of the wait. A mutable source
variable is never a substitute for that saved value. Use the same
rule for a temporary argument and a local. A call result requires the
selection made inside that call and is outside this direct case.

Check a field, an element chosen by a call with an observable effect,
a change through a loan and a failing bound before the wait. Inspect
the frame fields as well as the result after a pending turn.

## A function returning an element of one input

For a direct call granting a loan across a wait, inspect the support
of the actual return operand in the called instance. When every
reachable return grants one element of the same collection input,
the only runtime choice is the position. Use a form of that function
returning the saved UInt32 index instead of the element address. Each
return uses its own checked selector. Calls with other requirements
retain the ordinary form. Share the form selection, naming and
ordinary-call accounting of the element routines. Never specialize
an external or an indirect function by inspecting a sample caller.

At the crossing call, pair the selected input with its actual argument
by position. Require the grant to supply that same backing. The direct
case here has one whole frame-owned collection and one initialization
of the returned loan. Use its field to store the position. The call
runs once with every original argument. It can still fail. Only a
successful return installs the position. All uses of the loan address
the element in the current backing. Keep the one bound in the producer,
including its original failure path. Neither side needs pointer
arithmetic. A saved position cannot stand for a choice of owners.

Check a selector with a side effect, several return sites, ordinary
and suspending users of the same function, a wait that really yields,
and an out-of-bounds failure. Check the field type and the location
of the bound in addition to the runtime values.

## Forwarding an element position

At a return whose grant is another direct call, compose the callee's
selected input with that call's actual argument. Match the latter
to the return's backing in the forwarding body. An input may change
its parameter number at every hop. The number never crosses the
call as a slot identifier. The index is the runtime value.

When the call's temporary goes directly to the returned loan, pass
on the UInt32 produced by the matching position form. Preserve all
argument effects, failure edges and return cleanup. Use this form
only along the selected return path. Other calls made by the
forwarder keep their own results. The ordinary form of the same
function still returns its ordinary reference. Share each needed
form across callers. Follow only established chains ending at
element grants. Reentering a body while tracing the chain supplies
no evidence for a choice of origin.

Check reordered arguments and a changed index at a forwarding hop,
an independent synchronous call, the actual element after a wait
and the failure of the producing bound. No second call or conversion
from an address can supply the position.

## Choosing a backing and a path

A result supported by either of two inputs cannot use the first
support as its owner. Apply shared part 24 §7 at both ends of the
call. Give each distinct path from an input a small tag in the
position form. A path starts at a parameter and names the fields,
union arms and at most one selected element in order. Two paths
that differ only in the evaluated index share a tag. One path
without an element needs no index. A whole input is the empty path.

A return emits its own tag. For paths without indices use UInt32.
Keep the single path with an index as UInt32 too. Where both a tag
and an index are needed the UInt64 position holds the tag in the
high 32 bits and the index in the low 32 bits. The two values fit
by construction. No address contributes a bit. The position form
of a forwarder can pass the result unchanged when the same ordered
paths map through its actual arguments. Parameter numbers are
translated at each call. A tag does not name a local slot.

In the waiting caller require a single initializing call and match
each path's actual input to a live support with that grant and
holder. Require its backing to be a whole owned slot. Keep all
required backings. At a use, choose the path with the saved tag
before accessing any element or arm. An unchosen array may be
empty. A conditional reference uses the current frame's origin
and is consumed at that use. Never put it in a field. The original
producer still owns evaluation, failure and cleanup.

Check both choices after a real wait, including an empty unchosen
input, two fields of one owner, a forwarding call that swaps the
owners and ordinary calls to the same function. Check the saved
field and the absence of stored addresses as well as the values.

A list literal needs the declared element type before it enters the
optional cell. Evaluate the literal once in a typed local and move it
into the cell. At a returned loan call, the owner table grows by the
number of distinct paths, independent of the number of slots. Save
the complete mapping or roll back the tentative entries. The tag
continues to select exactly one owner after suspension.

**Path encoding.** Discover position producers and their forwarders
  before marking ordinary entries. A call used only by a position
  forwarder does not require an ordinary body. Retain ordinary demand
  from other callers, callbacks, exports, methods used for delivery and
  address-taken functions. Propagate it to their forwarded callees.
  For each return map each nested alternative to a route of the caller.
  Keep every selected element index in producer order, also through
  reordered and differently sized choices. Keep one UInt32 for one
  component and the compact UInt64 for a tag plus an index. For longer
  paths return a fixed array of UInt32 with the tag first and a slot
  for each index. Unused components are zero. Save it in the frame
  once. Evaluate only the selected route on resume. No repeat of the
  call, the bounds check, an index expression or an ordinary lookup. Use
  this form for a synchronous method whose proved root is an input
  too. An unknown backing, recursive producer or unrepresented range cannot select an element path.
