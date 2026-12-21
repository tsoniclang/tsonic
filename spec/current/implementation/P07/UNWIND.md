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
* Check a finally body against the common permission of all its incoming
  paths, retaining separate continuations for normal, return, each jump,
  escaping failure and terminal close. Apply its normal transfer to each
  incoming state; an untouched cell resumes that continuation's own state.
  For example, `try { if (flag) return; slot = 1; } finally { log(); }`
  reaches the following statement only with slot initialized. A new abrupt
  edge in finally replaces the pending edge. Do not allow a pending owner
  with mandatory completion to disappear. A returned loan is live until
  the last intervening cleanup. A new suspension during terminal close is
  forbidden. Close never enters a catch.
* The checked scope stream is lexical, not a bag of all descendant terminals.
  Store the protected, handler and finalizer ranges independently. Only
  surviving transfers leave the construct; a caught throw is not a failed
  invocation. Qualified checked observations use source identities from
  the same context. Closure creation does not count as executing its body.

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

The exit range provides lexical cleanup order, once per scope, not an
empty or duplicated list on each exit. Each checked use with a release
exposes the slot's kind, role (binding, temporary, installation or
overwrite), storage in this instance and region. The exit tells the
consumer which scopes it leaves. A slot is a possible obligation, not
proof that acquisition succeeded or that ownership has not moved.

Install a named owner only after successful evaluation and transfer of its
initializer. An uninitialized binding reserves its position but not a
release. A move empties its position; assignment reinstalls there without
changing order. Keep a conditional test of readiness only where joining
paths requires one. A replacement releases its old value after the incoming
value is ready and before installation. Unnamed owners are ordered by
successful acquisition within the full expression. Keep prepared arguments
until the call boundary; a later failed argument releases only those
prepared, not those already transferred.

Leave just the scopes crossed, inner first. Release installed owners within
a scope in reverse binding order. GuardRelease names the actual Using
declaration. The lexical checker drops its active grant when it pops the
block; this analysis step is not runtime release and cannot replace the
cleanup of an early exit. If a captured guard payload escapes that scope
reject the reference; holding a mutex handle cannot extend that permission.

Class hooks use exact decorator bindings. A drop requires an exclusive
receiver, no additional inputs and void result, cannot escape failure or
suspend and cannot recursively replace the receiver. It precedes reverse
field order. A finish consumes a whole owning receiver at entry; no drop,
copy or ordinary path may bypass it. Carry mandatory obligations through
owned contents, active alternatives, construction failure and pending
results. At suspension check cleanup-live ownership for transferability;
the continuation owner separately checks later demand on trivial slots.
The checked front end records obligations, not an async machine.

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
