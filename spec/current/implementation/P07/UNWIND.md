# P07 · exits, handlers and destruction

[Resource semantics](../../RESOURCES.md), [loans](../../OWNERSHIP.md) and
[E01–E03](../../TESTING.md) govern. One checked source tree; no target
instruction stream. A lexical exit answers **why** control left the region;
an owner slot answers **what** remains to be released on that path. Never
infer either from a target exception table.

## Decisions and transfer

* The source of a throw evaluates once as an owned Error. A failing operand
  supersedes the throw itself. The catch parameter is the sole local owner
  of a delivered error. A missing parameter discards it. Bind at entry, not
  before the protected body. A catch cannot catch its own failures.
* Traversal is an explicit stack shared by the body scheduler and the exit
  checker. A Try edge enters its protected Block, its optional catch Block
  and its optional finally Block in source order. A closure checks in a
  different invocation; a transfer in its body cannot reach a handler of
  the creator except by actual invocation. A loop target inside the region
  receives jumps directly. A jump out of it waits for intervening cleanup.
* Each protected frame saves the flow mark at entry. Collect changed outer
  cells on each outgoing edge in the same sparse source-cell domain used
  for loop backedges. A failure reaches catch with the state at the actual
  operation, after completed operands and handoffs. Calls and scalar faults
  take their failure classification from the shared checked effect owner.
  Unreached operands still check, but do not contribute a transfer.
  Complete that same edge during ordered access checking. Save changed
  outer loan cells after the evaluated operands and before delivery of
  any result. At a dynamic subscript, the bounds fault precedes access
  to the selected element. Use the owners still present at that operation
  for cleanup demands. Neither a later operand nor a sibling conditional
  arm may contribute a conflict to this edge. A suspension can have
  separate close and failure continuations at the same source occurrence.
  The checked operation records reachability even when nothing is live.
  Keep tentative holdings in the continuation journal until publication.
  Allocate an operation's live list only at the first retained source,
  preserving the first occurrence for each suspension and source pair.
  An unreachable operation cannot retain a holding.
  The invocation owns its stack of handlers. At entry remember the nearest
  enclosing recipient and the nearest pending owner inside that recipient.
  These positions remain stable until this handler leaves. Crossing a
  finalizer can then select the recipient and check for a displaced owner
  in constant time. A jump still stops at its target loop. Suspension
  separately visits every active finalizer under the flow budget.
  The invocation retains the statement's sparse operand exits across
  nested body checks. Use the entry position, source and leg to attach
  cleanup and handler routing. Failure protection is specific to a
  failure edge. Report an actual close conflict directly. Transfer the
  table to ordered access once, leaving it intact during a compile-time
  argument check.
  A pending operand identifies its handler and transfer by position.
  Both stay in place until ordered access takes that operand and completes
  the same edge. Resolve the row after any growth. Never retain an address
  into either buffer. Compact surviving transfers in source order at catch
  entry. Remove the completed handler before routing its outgoing transfers
  to the enclosing stack.
  Keep one sparse contribution per pending continuation. Combine caught
  failures at catch entry and the remaining transfers at finally entry,
  not during a provisional loop iteration. A loop round marks the pending
  transfer count of its intercepting handler after the single execution
  of the initializer. A retry removes exactly that suffix, including
  outgoing failure, pending ownership and close contributions, with the
  decision and release marks. Rejection from an exit belongs to the
  innermost active loop round just like its finding; propagate it to the
  enclosing round or invocation only when the round settles. No snapshots
  of unaffected cells.
* Check a finally body against the common permission of all its incoming
  paths, retaining separate continuations for normal, return, each jump,
  escaping failure and terminal close. Apply its normal transfer to each
  incoming state; an untouched cell resumes that continuation's own state.
  For example, `try { if (flag) return; slot = 1; } finally { log(); }`
  reaches the following statement only with slot initialized. A new abrupt
  edge in finally replaces the pending edge. Do not allow a pending owner
  with mandatory completion to disappear. A returned loan is live until
  the last intervening cleanup. Keep the backing places visited by its
  origin proof with that return across a handler, including parents of
  aliases scoped to the protected body. Acquire the expression once.
  Protect the pending grants on entry to each intervening finally, even
  on a path that replaces the exit. End this protection before dispatch
  of the surviving continuations. A new suspension during terminal close
  is forbidden. Close never enters a catch.
* At each actual unwind boundary check only the owners destroyed there,
  including [partial moves](../P06/MOVES.md). An outer owner remains
  available to eligible handlers. Resume each escaping failure with its
  original action, checking obligations again at the **next** boundary,
  including mandatory fields installed in a constructor. Unconditional
  finalizer exits replace a pending failure for the caller but do not
  erase earlier releases. Record normal finalizer resumption separately
  from normal continuation of the entire try: a normally completing
  finalizer can resume a throw even when no normal continuation exists.
  At a callback exit require restored captures on that continuation.
  A possible failure with a missing capture creates a pending check on
  the original operation. A nonfailing operation imposes no such exit.
  Classify a potential failure before graph construction. A scalar
  operation may still prove safe from its checked facts. A protected
  drop depends on the entire body. Other protected uses depend on the
  selected operation. Retain the reason and origin until propagation
  reaches the boundary, then produce the corresponding diagnostic.
  Distinguish a direct failure from one that depends on a selected body.
  Give each reached body one position. Save caller positions on the
  callee as bodies are discovered, then enqueue each failing position
  once and propagate to its callers. A cycle alone establishes no failure.
  Revisit pending obligations in source discovery order by position.
  Never hold a mutable summary across discovery or propagation.
  Use the same selected target for failure, replacement, retention and
  thread analysis. A target without a known definition still represents
  a call. Follow immutable callable suppliers to their definitions and
  keep an unproved dispatch opaque. Do not inspect a requirement as a
  method body. An operation with no invocation supplies no target.
  A work cut stops the requesting analysis.
  After body retries settle, build one index of excluded operations when
  first needed for failure or thread analysis. Charge it at that request.
  Both analyses read this index independently of further builder work.
  An affinity-only request waits for retention checks to finish.
* The checked scope stream is lexical, not a bag of all descendant terminals.
  Store the protected, handler and finalizer ranges independently. Only
  surviving transfers leave the construct; a caught throw is not a failed
  invocation. Qualified checked observations use source identities from
  the same context. Closure creation does not count as executing its body.
  The declaration's scope table owns the terminal streams. A block
  snapshots a stream identifier and its half-open interval. Ordinary
  nested blocks share a stream. A loop or protected construct collects
  its own terminals before forwarding surviving transfers. Keep the
  lexical `for` range including breaks and excluding continues. On a
  retry, clear the loop stream and retire streams opened since the
  iteration mark. Preserve nested bodies checked in the initializer
  before that mark. Keep the active loop and its stream on the stack
  when checking the update expression pauses to check an arrow body.
  Pop only after the back edge settles. A speculative invocation
  publishes no streams.

## Owner inventory

Use one inventory per checked source owner, including a module initializer
without a block. Index each slot by its source when recorded. For example,
in `comptime(f(new R()))` with a borrowing `f`, evaluation may finish
before the surrounding function has been checked. The temporary is already
owed a release, even though the body is not published. Find that slot in
the current scope inventory **only** when the use belongs to that owner;
other invocations use their own checked inventory. A loop retry drops
both the suffix and its index entries to the same mark, independently of
which lexical rows were filled. A failed body attempt contributes neither.

Keep the current inventory in the body builder for the duration of the
attempt. Paused invocations retain stream positions and their own live
owners. Resource tracking consults the active inventory and the current
types at the operation. Transfer the inventory out exactly once before
publication or discard. A detached arrow trial has its own temporary
inventory, invisible to evaluator queries. An argument preview in an
actual body leaves that body's current inventory available.

Choose the current or completed inventory before lending a row. Only a
completed inventory can appear in a checked context. Validate the scope
against that inventory when opening an exit range. Keep the inventory
key, lexical position and specialization with the range. Resolve exits
and projected cleanup against those same keys for every read.

The exit range provides lexical cleanup order, once per scope, not an
empty or duplicated list on each exit. Each checked use with a release
exposes the slot's kind, role (binding, temporary, installation or
overwrite), storage in this instance and region. The exit tells the
consumer which scopes it leaves. A slot is a possible obligation, not
proof that acquisition succeeded or that ownership has not moved.

For an owning interface slot the inventory refers to the interface
storage. The [delivery](../P04/RESOLUTION.md#interface-delivery-and-invocation)
identifies the active payload and its closed cleanup. Release just that
payload on the applicable leg, never every possible implementation.
Changing implementations cannot reuse the previous payload's release
operation. A read loan never acquires this duty. Reject owning delivery
when automatic cleanup would abandon mandatory completion.

Do not publish the conservative proof obligation of an unknown type
as the cleanup operation of a concrete owner. In
`forward<T>(x: owned<T>): T { return move(x); }` the body must account
for x even without knowing T. In a closed entry, int32 needs no slot,
a type with a drop hook needs release while occupied, and a transaction
requires completion or transfer. Derive the disposition from actual
storage while linking the instance. Keep the source binding's order,
omitting trivial obligations in the concrete range. Bindings, temporaries,
installations and overwrites use the same rule. A guard always releases
its guard; a spent terminal receiver has only structural cleanup. Neither
is reclassified as a new obligation to finish the whole receiver.
The template retains the symbolic obligation. An unknown T may not
be discarded merely because one concrete caller supplies int32.

A missing storage profile stops the check. A successful profile can
have no cleanup duty. Otherwise retain automatic release or required
completion, with completion taking precedence during traversal. Keep
the independent fact that completion is already unconditional. Guard
release is selected by the acquisition itself. Record the selected
duty and the slot's role as separate closed values. Translate these
to the published names at the checked reader, including for scope exits.

For a union owner with a mandatory alternative, keep the occupied
alternatives separately from readability in the same flow journal.
Refinement restricts them. A move contributes no value to the join.
An installation establishes the incoming cases and a possible whole
write restores the storage bound. Check exit and overwrite duties on
the remaining occupied cases. A terminal child follows the same rule.
Keep the declared release slot for consumers that observe a binding
across its lifetime. The selected overwrite concerns the old payload.
For an exact binding or field assignment, clear the old narrowing but
keep occupied cases until the release decision. Record the incoming cases
after that decision. A conditional field installation checks for a duty
only on already installed paths. It still records the declared field for
rollback of the new payload.

Prepare the image of open slots in the same traversal that links drop
hooks. Key a changed slot by source in that instance, including a known
absence for a trivial image. Store lexical order as the ordered binding
source keys. Only a removed binding changes that order. Reuse the base
sequence when a binding changes storage or duty and remains present.
Keep a projected empty order distinct from an unprojected one. Resolve
each duty through its source in that same instance.
Use the same closed slots for evaluation and publication;
never substitute types or allocate a cleanup list in a reader. A generic
body has to be checked before any such instance exists, so its own
symbolic check never reads these projections.

An identity boundary stops **inline layout**, not destruction.
`@reference class Holder` owning an ordinary `Lease` field owns the
lease even when Holder has no user hook. Leaving its last owning binding
runs the lease hook. Conversely, a loan field grants no ownership of its
referent. Visit each reachable applied storage type once when computing
possible hooks; invoke the hooks on each actual owner, not once per type.
A recursive identity link does not imply an infinite inline layout or
an infinite number of release sites. Charge applied expansion under
the existing storage and specialization limits. Retention at a persistent
boundary must already have been checked when installing the value.
Classifying a storage edge consumes storage work, not an executable
instance. Only requesting a new closed hook body charges the instance
budget. In particular, two fields with the same hook receiver have two
owner slots but one executable key, and a hook-free recursive identity
must not require any executable key just to inspect its fields.

Install a named owner only after successful evaluation and transfer of its
initializer. An uninitialized binding reserves its position but not a
release. A move empties its position; assignment reinstalls there without
changing order. Keep a conditional test of readiness only where joining
paths requires one. A replacement releases its old value after the incoming
value is ready and before installation. Unnamed owners are ordered by
successful acquisition within the full expression. Keep prepared arguments
until the call boundary; a later failed argument releases only those
prepared, not those already transferred.

Reserve the release role `Installation` for a field acquired directly
on the receiver being constructed. Refilling an extracted field of an
existing owner preserves the owner's acquisition order. This includes
a field held in a capture slot. A definite refill has no old value to
release. A conditional refill has the `Overwrite` role for any displaced
owner. Keep the selected field-write action in both cases, including
when the closed storage needs no cleanup.

Leave just the scopes crossed, inner first. Release installed owners within
a scope in reverse binding order. GuardRelease names the actual Using
declaration. The lexical checker drops its active grant when it pops the
block; this analysis step is not runtime release and cannot replace the
cleanup of an early exit. If a captured guard payload escapes that scope
reject the reference; holding a mutex handle cannot extend that permission.

### Protecting the active receiver

Failure propagation and whole-place replacement have different stopping
rules. A catch can absorb a failure, never a write. In the selected body
record whole replacements through mutable parameters, receiver and
their actual aliases. Propagate those effects through exact argument
and receiver positions, including callbacks and recursive calls, to a
fixed point. Use the existing selected invocation and origin relations;
rewind speculative edges with the decisions that created them. Do not
add a second call resolver. Opaque writes require an explicit guarantee
excluding whole replacement. Check the protected receiver at its own
hook boundary, not at every use of the receiver type.

If `reset(p)` assigns p itself, `reset(this)` in a drop hook is illegal
even inside a catch-all. A helper updating only `p.count` does not replace
p. Nor is a disjoint owner of the same type the active receiver. A field
hook starts its own protection. No runtime reentry flag is involved.

Follow the reaching supports of a local or owned input at its use.
Include the captured environment at formation and both live alternatives
of a join. When a call forwards an owned view, project the result demand
back through the signature's corresponding input fields. For a common
bound follow all possible exclusive supports. Keep a demand on stored
loans distinct from a replacement of the owner holding them. Reuse the
ordinary grant journal for these facts and discard use records on retry.

For the replacement analysis, refer to an observed use by its position
in the committed operation sequence. Keep that sequence stable until
the effect graph settles. A use must survive the end of its source
invocation. Record just the source and root, access and carrying facts,
and ranges of field declarations for the result prefix and original
input. Store the prefix in result order and the original input from
leaf to root. Charge flow work for the supports and fields before
saving them. An unchanged binding shares the first such record for
its binding site and revision. Its saved position disappears when
that observation is rewound. Once a binding has a replacement map,
record the currently reaching subset at each use. The use site for a
diagnostic or limit is always the current read.

Represent the whole location and a demand on carried loans as distinct
terminal paths. Intern each pair of a field declaration and a tail
exactly once. A demand stores just the path key.
Match the field prefix against those same rows, including after table
growth. A mismatch contributes no demand. An exact match with an empty
suffix still demands the whole selected location.

Class hooks use exact decorator bindings. A drop requires an exclusive
receiver, no additional inputs and void result, cannot escape failure or
suspend and cannot recursively replace the receiver. It precedes reverse
field order. A finish consumes a whole owning receiver at entry; no drop,
copy or ordinary path may bypass it. Carry mandatory obligations through
owned contents, active alternatives, construction failure and pending
results. At suspension check cleanup-live ownership for transferability;
the continuation owner separately checks later demand on trivial slots.
The checked front end records obligations, not an async machine.

The owned receiver uses its method declaration as its source; an owned
formal uses its actual parameter, including an expression arrow's input.
An expression arrow discharges acquired formals in reverse order at
body exit even though it has no block. The range of a lexical scope
publishes a single reverse binding cleanup sequence shared by its exits.
Execute only still-installed, not transferred, owners on the taken path.

The receiver release inside a finish endpoint is structural only. It has
kind Release, not a fresh MustFinish obligation. Track consumed mandatory
fields in ordinary fragment flow: they are unreadable, cannot be
reinstalled and no longer require a refill. Ordinary holes still require
complete restoration. Every mandatory child must already be discharged
before a possible failure or successful endpoint exit. Ordinary
automatic fields continue to release after the endpoint.

## Falsification

Exercise protected, caught, nested, repeated and superseded paths, including
a throw within catch and a return overridden in finally; a loop transfer
both inside and outside a protected scope; survival of untouched readiness
and invalidation of a pending loan. Compare static scope/target identities
with execution traces. Check reverse release for overwritten, moved,
partially constructed and conditionally installed owners, prepared argument
faults, first and second guard acquisition and release before catch. Fail
on implicit mandatory abandonment including suspended close and failed
construction. Include unreachable variants and exact work cut opposites;
no checked image after a failing edge.

## Storage classification

Classify a checked storage type once for its release duty, unconditional
completion requirement, definite borrowing, possible carried support
and cleanup use of that support. Cache only completed answers. A missing
field type, unresolved substitution or work cut stops that consumer.
Both definite and possible borrowing require origin analysis. When
checking a closed storage obligation for retained data, use its definite
borrowing fact. Keep actual argument and capture origins in their own
checks. A request for hook dependencies still examines every potential
owner, including an element at an unresolved extent.
Select that query explicitly. A later storage query still treats such
an element as conditional, even after the hook table exists. Process
inline owners before detached storage within each set of obligations.

Keep discovered hook dependencies in one ordered sequence at the
release owner. Cache a completed range and the opaque-payload decision
per checked storage type. Discard the unfinished suffix on failure.
Both specialization and transfer analysis consume the same range.
Read a hook and receiver by value before requesting a specialization.

## Closed cleanup observations

At a nominal type, `dropHook()` identifies the hook declaration,
`requiresFinish()` identifies a mandatory terminal protocol, and
`dropEntry()` selects an executable body if one is present. These
questions are distinct. An uninstantiated template or borrowed-only
concrete receiver may have a hook declaration but no linked execution.
For a generic hook, read the existing specialization key (empty method
arguments plus the closed receiver); never instantiate from a query.
A release path that actually demands a hook must link it before publication.
No fallback from an absent closed entry to the open template is allowed.

The scope inventory owns lexical release sites and cleanup order. Pass
the current specialization key through evaluation, transfer analysis and
checked queries. Resolve it at the inventory read. A recorded trivial
image removes the binding from both the observed slots and the order.
A missing image preserves the lexical decision. An existing empty sequence
means every lexical cleanup became trivial. The instance lends only its
own projected sequence. The exit range answers count and source queries
using that projection when present and its own lexical order otherwise.
Readers never acquire the mutable expansion record or assemble a second cleanup sequence.
