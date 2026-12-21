# Captured places and activation

[Ownership, Closures](../../OWNERSHIP.md#closures) governs grants;
[closure syntax and checking](../P03/CLOSURES.md) governs lexical scope
and selection. [Origin contracts](ORIGINS.md) apply to the environment
value and separately to the callable's eventual result.

## Decision points

1. Binding emits each free occurrence, its lexical declaration and the
   immediate nested arrow, if any. Include occurrences in nested arrows
   at their creation position. The outer arrow does not capture a local
   declared within itself. A module constant is not a capture.
2. A contextual trial does not consume, lend or record grants. Finish
   checking the selected body on the explicit checker continuation stack.
   Its captures are decided before checking the next actual operand. A
   selected body is not replayed to arrive at a new overload.
3. For a direct occurrence follow actual checked projections outward.
   A direct stored field and known fixed element extend the place. A
   dynamic index retains the array plus any captures of the index
   expression; it does not cause the subscript, getter or invocation to
   execute at creation. An actual selected mutable method, parameter,
   projection assignment or update requires exclusive use. A nested
   environment contributes the places it itself selected. Creating a
   moving nested environment transfers, not merely reads, its inputs.
4. Normalize required places in the creator's source order. Equal places
   share one slot. If a required parent exists, it also supplies descendants;
   otherwise independent fields stay independent. Keep the earliest use,
   strongest required access and a mapping for every occurrence, including
   nested sources. For example, reading `p.x` before writing `p.y` captures
   two places, not one mutable `p`. Adding an actual use of `p` itself
   instead yields one exclusive slot. No pairwise permutation search.
5. Keep one capture plan on the selected Closure. Movement belongs to
   the closure. A slot records its root, site, projection depth and
   whether the body can write through it. These small facts can be
   copied to a cleanup work list. During body construction, retain the
   arrow and ordinal across updates, read the slot before each update
   and keep the plan in its original closure. Inspection alone may use
   a read loan to the plan. A moving closure owns every slot,
   even for a read-only use. Otherwise a writing slot gets exclusive
   access and the others get shared access. Derive the public grant
   from those same facts. At creation, reopen
   the selected projections in the creator's own place inventory, check
   readiness, authority, payload support and outstanding partial moves,
   and activate the plan in lexical order. Consume each moved owner once,
   including copyable scalars; use the ordinary partial extraction rules
   for a moved field. Read and exclusive captures retain their parents
   until last demand. Ownership of a captured value does not discard
   obligations it carries. Rollback follows the same action mark as the
   creator, not another persistent table. No invocation effect runs at
   creation, including a possible fault or a move inside the literal.
6. A caller must provide exclusive access to invoke an environment that
   can write. Explicit annotations, calls, return and escaping assignments
   cannot forget this permission. Every invocation restores its captures
   on every exit. Captured ownership is not authority to make the function
   single-use. An invocation cannot use an expired parent, including when
   hidden under a stored callback, nor re-enter an exclusive grant.
   Use the arrow's invocation boundary for a hole in a capture, retaining
   its lexical root for place identity. Check a moved whole capture at
   that same boundary. A failure intercepted inside the callback can
   still restore the environment. For a failure reaching its caller use
   the selected operation's failure query even when no explicit throw
   appears in the callback. An expression body of type `never` has no
   successful exit to check. Its escaping failures still count.
7. At delivery, install the captured places and the loans carried by
   moved captures as supports of the destination. Their lifetime follows
   the actual backing across block exits, branches and loop iterations.
   The arrow occurrence identifies the invocation permission only. It
   supplies no storage lifetime. Keep the prepared environment protected
   while evaluating later operands. Track which supports are used when
   owned captures are released, even inside another moved environment.

## Observable obligations

The public occurrence-to-slot relation uses authenticated source identities.
For each slot, observe its lexical root, selected place site, grant
(Read/Mut/Owned) and write requirement. The enclosing signature advertises
retained origins even when no body use can currently be observed. The result
of invoking the closure obeys its distinct own result contract. Neither
contract is a runtime test, and no backend chooses transfer mode.
For both return forms, derive grants against the declared destination.
An arrow returning a borrowed Shape can lend an implementing Tile.
An arrow returning a mutable Shape must provide writable Shape storage.
The type of its supplying expression alone cannot establish this.

When invoking a conditional or coalescing callee, distribute invocation
to the supplying operands, retaining the ordinary test and skip edges.
Record the exclusive suppliers in source order. Capture analysis uses
these actual occurrences, including a mutable loan field, instead of
marking the choice expression as a place. A returned exclusive callable
grant can be invoked but cannot be lent onward as a shared callback.
Use the selected result access when checking that grant.

Close against [D09 and F01](../../TESTING.md): require real body proofs,
same-root and sibling fields, lexical shadowing, nested retained and moved
uses, real mutable receiver and mut parameter calls, duplicate references
to one moved scalar, writable and frozen callback opposites, dead and
loop-carried grants, owned snapshot vs returned local borrow, early
failure, and no transfer during an unsuccessful trial. Preserve exact
work cuts before touching candidate vectors, projections, nested captures
or live grants. No checked program on a failing path.
