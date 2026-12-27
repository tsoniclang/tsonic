# 3. Loans and releases

## 1. Files

The shared compiler owns every legal access and each release of a language
value. This layer assigns stable storage and implements the checked edges.
It assumes the [native memory model](02-values.md).

`layout/loan` and `emit/slots` assign locations. `emit/control` places
regions. `emit/releases` writes checked action and failure transfers.
For the file inventory see [part 1](01-output.md).

| Folder | Files |
| --- | --- |
| src/runtime/ | Fault.cs holds the failure, async/Closed.cs signals close and storage/Pending.cs queues deferred releases. |

## 2. The forms of a loan

Key locations by SlotId. Bind InputSlot and CaptureSlot by position. A localSlot gets mutable
storage, a constantSlot a single initialization per declaration entry,
a temporarySlot a vacant location per scope entry, a loopSlot the source
or counter and a resultSlot the pending delivery. Use PassingMode Own for a value,
Read or Change for a loan. The receiver input, when present, is first.

A place consists of a root slot or module constant and the ordered steps
from part 0, Slots and places. Start at the storage of the
root. A field uses its closed offset. Dereference a reference-class block
at the declared boundary. `ElementStep` uses the already evaluated index
and element stride. Keep `ElementStep.bound` as the id of that projection's
check within the closed body, when present. The current Element position
of Advance proves the projection on that source without another check.
`EntryStep` uses a successful Find or the current Entry of Advance for
this very source. A saved next position cannot replace it. `ArmStep`
selects the live payload. `TargetStep` follows a loan. `PayloadStep` follows
a shared value or guard, with the checked access. For `SharedStep`, use the common
offset directly where possible. Otherwise switch once on the active arm
and use its closed field position. A resulting loan holds that location. For loan fields store the same
descriptor as a loan slot for a read union or a slice. All other loan
fields hold a typed address. Physical record copy and destruction never
retain or end the referenced owner's storage. A user hook still follows
the checked plan even if its storage also needs freeing. A loan field
in `new View(n)` can require `AddressOfStable(n)` through another view.
Keep that support. Do not call `End(ref n)` when the view ends.
Use Support.at and backing to choose the base. Follow through and parent
for a reborrow. Retain a required parent right when needsParent is true.
A null parent needs no parent. Retain each actual backing separately.
Never combine alternatives into an invented alias or permission.

## 3. Which form a loan gets

1. Protect the backing through the inclusive limits Use.until and
   LivePlace.last. An empty limit covers the current operation. Include
   hidden uses, external receivers, public parameters, stored fields and
   cleanup on every way out. Keep a synchronous address valid for the
   entire call, including writeback. Retain suspended backing through
   terminal cleanup. Neither rule needs an earlier last use.
   Use LoanSources with the checked live places and supports for local
   origins across waits. The C# ABI makes no decision based on a
   callee's uses, so it needs no walk of LoanFlow. Never infer
   nonretention from a single body. A mutable or compared place requires the actual
   cell. A view may require that cell after the owner's last direct read.
2. Keep a value local when its entire native use fits the activation. A stack slot is stable only until its activation ends.
   Retain one stable native cell when the backing must outlive that slot.
   For each crossing preserve the live parts, supports, parents, cursor and
   evaluated indices. Use stable storage wherever stableAddress requires
   it. Reproject only the supplied steps from retained backing. A call,
   subscript expression or check may never run twice. Part 5 owns timing.
3. Prefer tracked byrefs while control and all consumers remain managed.
   Supplying `in` or `ref` does not promise a nonmoving address. For
   `writeAfterCall(o.a,allocate())` one legal form is
   `ref int n=ref o.a; var t=Allocate(); Write(ref n,t);`.
   If a field, capture, loan descriptor, policy, callback or pending
   action needs an unmanaged pointer, classify its actual base before
   converting. A stable block or live stack slot suffices for that lifetime.
4. For a movable unmanaged payload, fix the original location before
   obtaining the pointer and through the last possible dereference.
   At a public `ref int n` entry invoking `closure(n)` use
   `unsafe { fixed(int* p=&n) { M.F(ref *p); } }` if the invocation may
   retain the address internally. Include allocations, reentrant calls,
   result conversion, handler, writeback and all cleanup that can still
   use it. Do the same at imported callbacks and for the read case.
   A reachable array, captured object, boxed copy or GCHandle of normal
   kind provides no such protection. Pin only at a boundary that needs it.
5. Never extend a fixed block across a wait. Do not persist a stack address, Span,
   managed interior pointer or untracked CLR reference in native storage.
   Where the boundary promises conversion by value, import to owned stable
   storage before possible suspension. Keep it through close and write back
   only as specified by the signature. For an actual mutable alias keep
   the original. Use a rooted managed owner and checked reprojection if
   that preserves the location. Otherwise refuse an unrepresentable
   external contract at its source. Never reject a legal internal loan
   because a chosen C# local would escape.

## 4. Loans that can be missing

Read union arguments and results travel by value as `UnionLoan`. Its
tag uses the shared arm type number plus one, reserving zero for absence.
Lend a held union's payload or a single arm's original storage. A read
projection dereferences only the active type. For a common field use
the supplied per-arm positions and select a reference to the field.
Materialize an owner only on a checked copy. A move between retained
unions consumes the source once before selecting the destination arm.
Lent constants share the same stable cells as projected module constants.

For a scalar read use bits only if all uses can observe precisely that
value. A loan is not a snapshot. For `const n=p.n; edit(p); use(n)` keep
the copied bits of n. For a loan observing the backing on use, carry the
actual location under the rules above. A scalar arm descriptor may carry
bits where the same proof holds. No pointer to a returned temporary.

For a read of a number or boolean, shared part 3, Places and transfers
in a checked body, prepares a copy, a constant or a computed value when no result
origin names this parameter. Pass those bits by value. Read the closed
result binding, counting parameters after the receiver. Use the same
rule for functions, closures, interface dispatch and the call from a
public wrapper. A receiver or a named origin keeps its address. A
mutable scalar always uses `ref`. Native signatures keep their own ABI.
In `fib(n-1)` pass an int. In `pair(p.n,p)` with a mutable second input,
pass the value prepared before the edit. A returned view lending `p.n`
must keep the original address. Shared rejects overlapping changes.

Other lent arms use an arm descriptor and the actual payload address. A lent
interface or callable arm also carries its dispatch id. A slice additionally
has a count. A whole mutable union loan instead points at the tag and
payload storage together. Mutable narrowing inside an arm names that
payload alone. `Widen` of a read loan remaps the tag, including compact
optional forms, without copying the referent. A present interface with no
data, or a named function with no environment, has a valid dispatch id.
Only a separate absent state represents null. A stored `borrow<Face | null>`
keeps that id even if the underlying object moves by moving its owner.

## 5. Rules for loans

A loan for change names the real place even when the type is small. A
loan for reading may use a by-value parameter only when the physical representation is an equivalent view with no observable
identity. Use direct `in` or `ref` for other synchronous calls within
C#'s lifetime rules. A local that can be rebound to a stack variable uses
`scoped ref` or `scoped ref readonly`. Its initial null reference occupies
storage only. Verified writes precede all reads. An unscoped declaration
initialized with Unsafe.NullRef would reject the later binding (CS8374). A stored loan is an address into stable native storage
or a still-live synchronous stack location, plus the required width, tag
or dispatch information. Use an unmanaged wrapper containing the typed
address when a pointer cannot itself be a method argument. No escape
through a reference to a compiler-generated temporary.

The emitter consumes the verified place, loan and control-flow rows. Omit declarations with no emitted use. For a transient place operate on the original receiver, field or element. Preserve the selected address across later evaluations that may change its base. Evaluate every receiver, index, check and right-hand side exactly once in the specified order. A discarded binding may still evaluate, check, fail or clean up. Never discard those operations.

Declare a single binding as `ref` or `ref readonly` at its definition when it dominates all uses in one legal C# scope. Let C# infer the safe context from the initializer. An explicit `scoped` here would prevent forwarding a method-local address out of a nested try (CS8374). Respect labels, handlers, loops, readonly access, suspension and last use. Do not use a dummy owner. A retained loan uses the existing proven stable location. A byref with several incoming definitions may require a declaration before control flow. A null byref sentinel may remain only when no earlier legal initialization exists and every read is dominated by a real binding. A sentinel is never read, returned, captured or used as a place.

## 6. Moves, stores and exchange

* Use the verified actions for partial values. Only the whole end invokes
  the hook, including a failed construction after the last field. Keep
  the old arrival rank through replacement. Store the supplied flag changes.
  For `if(k)this.a=f(); this.b=g(); this.a=h(); check();` with d missing,
  if h fails, end b then old a on true and only b on false. If ending
  old a fails, install h once and end b then new a. No old end exists
  on false. After normal installation a failing check ends b then new a
  on true and new a then b on false.
  `if (bNewer) goto endB; else goto endA;` tests the supplied flag.
  Share identical suffixes as labels. Clear the winner before its end.
  On error use its FailedEnd at the next remaining part, even when that
  part can also fail. No sorting, history log or cloning per field subset.
* For `try{x=fresh()}catch{read(x)}` keep h until Install.
  `var h=Fresh(); try { EndOld(ref x); } finally { x=Detach(ref h); }`
  is legal inside the handler's protection when the failure continuation
  requires exactly that installation. An early incoming failure leaves x
  intact. A failing old end still exposes the new x to the handler.

In a synchronous body give the adjacent producer a whole owned local
or result at FirstStore. Require the same closed type, a whole temporary
taken once, the placement grant at that take and no intervening work.
Install only on success. Keep a result protected through its return and
loss routes. Failure before installation creates no result. Do not move
a store across an old end, a selector change or another effect.

With the same grant at a consuming input, put an adjacent physical Copy
or Take directly there. Keep its checked access, count and source clear.
For `const part=copy(items[i]);` keep the bounds check, then write
`part = items.Element(i).Copy();`. For `save(copy(item))` write
`Save(item.Copy())` only when preceding inputs are already settled and no
later input can fail before handoff. A tagged arm can take the copy
directly. A borrow, conversion requiring a home, replacement, delayed
handoff or missing grant keeps the temporary. Never substitute a borrow
for an owned argument. Omit the eliminated temporary's storage end and
a storage guard left empty. All checked actions remain at their sites.

## 7. Releases

Use part 0, Control, releases and failure and part 24, Structure.
Dispatch `cleanup(type)` on the duty's actual type.

| EndKind | Native work |
| --- | --- |
| NoEnd | No Release exists. Return any native storage whose claim remains at the scope boundary. |
| Storage | A plain Release frees the occupied block or clears the descriptor. A wholly managed allocation needs no call. |
| Cleanup | Call the optional hook on the real receiver and emit the supplied parts in order. Keep dispatch even for an empty actual environment. |

FieldPart indexes the layout. ArmPart selects the active payload.
ElementsPart walks live elements. PayloadPart follows the owning wrapper
or concrete binding. Use `selection.contents` release groups even for
plain recursion. Keep native disposal separate from language marks.
Absent `end(slot)` or `end(place)` leaves the full function effect.
A present FunctionEnd with null closure identifies no environment. A
closure id identifies that nonthrowing environment. Neither removes a
physical end nor applies to the next occupant.

### Regions, flags and exits

Read part 0, The complete way out. Use part 24 `project(body,retained)`
with storage needs by type, place, remaining set or action, including
undelivered results. Protect each returned [first,after) and its exits.
Use its cases by complete answer even for empty work. Index native
labels by body, start and bound context. Emit Possible routes only.
A region owns a native selector and finally only if a case has a local
action. Decide that before scope entry. A ScopeExit from first up to
after is empty if first is absent or equals after, including a non-null
boundary pointing to outer work. Emit no test for such an interval.
A break and a continue can both
have empty work and still require different jumps. Keep the flags and
destination of each start even without a selector.
A failed operation may unwind directly to the enclosing CLR handler
only when its checked failed edge needs no local instructions. Otherwise
guard the operation and run those instructions once on failure, in
order, before propagation. This includes flag or selector writes even
when no owner ends. Neither success nor a jump enters this guard.
Unreachable, ExcludedArm, ResolvedEffect, ProvedCheck and NoSuchOutcome
exclude execution. A missing start or uncovered arrival is a compiler defect.

| Site | C# entry |
| --- | --- |
| EnterBody | Initialize rootScope. Map inputs and captures. Leave the optional current error home empty. |
| Edge | completed continues, failed stores the Fault, closed selects part 5, left carries Leave, yes and no branch, ended enters the exhaustion block. |
| Empty | Run that empty block's ordinary route. No second end of a nonempty block. |
| Replace | Hold address and input. `replaced` gives FirstStore, Occupied with old parts or Conditional on the old flag. |
| Shorten | Hand the detached range or previous map value to its work. |
| Suspend | Commit frame changes once and park at Paused. |
| FailedEnd | Use that action's failure answer with the new error and active context. Never resume the successful suffix as well. |

Use projected flags on each scope entry and loop restart. At each start
or action apply the changes in projection order. Each `unless` still sees
the old presence. Clear before a failing call.
Follow projected work by original action id. Omitted work preserves changes,
consumption, Install and destination. Keep `exits` intervals over resumes.
Use the action guard for presence, the RunEnd release and EndRemaining parts
for parts, and replaced(start) at a store. Keep the supports and indices
of Frame.live. Read a union's tag and the producer's current frame at
close. Start.closed ends unopened inputs. Switch to FailedEnd on failure and
use the entering start on ResumeWaiting. Respect `uses(site)` and its
recipients, hidden accesses and support limits through the last action.

| Work | Native instruction |
| --- | --- |
| RunEnd | Always enters. ByFlag tests its bit. IfReady is confined to Yield.closed and claims the occupied ready home as in part 5. |
| Select | Branch on the flag once. Join at then only on success. |
| Install | Store the held value once. The failure suffix can reach this store too. |
| EndRemaining | Whole uses the complete policy. Range uses the detached interval of the named call. |
| Lose | Clear and end a pending Own result, or relinquish Read or Change. Void has no payload. |

For partial construction each field has its own RunEnd. Follow the
published order, including failure after a field has already ended.
Range emits the named native call once at Shorten, even when ending an
element costs nothing. Advance the cursor before each end. Detach, drain
and install before returning or throwing. Use the last Fault on failure.

Normal, Returning, Raising, Breaking, Continuing and ClosingBody use
respectively ordinary control, a Void or Value result, an error home,
the named break or continue target, and the active close with optional
error. Bind each Waiting to its actual parent, close and payload. Save
Raising in that finalizer's pending exception (§10). Use `arrival(route)`
after success.

| Destination | C# form |
| --- | --- |
| First, Next, Completed | Enter the block, jump to the instruction, or enter its completed edge without repeating it. |
| LoopBody, LoopStep, AfterLoop | Body label, step label, or loop exit into Completed. |
| Handler | Initialize its scope and move the error into its named slot. |
| Finalizer, ResumeWaiting | Bind the waiting row and enter, or pop that row and dispatch its saved route. |
| Paused | Save bindings and the exact frame (part 5). |
| Caller, CallerError | Transfer the prepared result on success or propagate its frozen error. |
| Closer, Stop | Finish close with the optional error, or terminate a root with no recipient. |

Use native branches and shared labels where the complete work and
arrival match. Respect the cut at each failed end. A call uses its
direct `fails(operation)`. A whole method with NeverFails has no escaping
language fault. ReleaseFailureOnly keeps the cleanup escape. For
WrittenFailurePossible keep the full escape. Neither the method effect
nor `completes` selects a handler.

## 8. Releases that fail

* Continue through all remaining releases after a failure. Keep the last
  error, including when another was already propagating. A later failure
  replaces it. A nonreturning operation never proceeds to later cleanup.
  Do not turn resource exhaustion or a compiler defect into a user error.

A native finally cannot re-enter itself. In its body set only outer
selectors on failure. Emit an arm only for a selector value actually
written before the handler, including writes in nested handlers.
Compare the pair of region and case. Keep distinct destinations.

Within one interval emit a straight suffix of ends once when each
fallible end has the same next action on success and failure, including
absence, and the failures agree on the destination, error home, waiting
and closing contexts at departure and arrival, and cut. Compare checked
identities. Never join across Select, Install, Lose or a changed binding.
For a different continuation emit its own FailedEnd route.

For `const a = open(); const b = open(); const c = open();` in one
scope, if c fails the next action is still b. Write the ends of c, b
and a once. Keep guard and action changes at each end. Only on its
failure apply its start changes and outer selectors and replace the
last Fault. After the run transfer that error once if present. Otherwise
continue the original departure. A run without per-failure writes can
use the release calls’ existing Fault cell throughout.

Write the end of a complete nonrecursive aggregate once per closed
type. For `class Pair { a: File; b: File }` each whole RunEnd calls
`M0.R7.End(ref pair)` for type 7. Use the element policy of that type
for locals, payloads and fields too. An emitted policy requires Items.cs
even for a record used outside a collection. Emit it on demand. Keep a lone
hook or storage end inline. Recursive groups still use §9.

The method runs the hook, the checked parts in order, then any
remaining physical work of §10. A whole child uses its own end.
Catch each possible Fault locally, finish the remaining parts and
throw only the last Fault after clearing the consumed cell. The
calling action collects it into its own releaseError and enters
IfReleaseFailed as before. Guards, flag changes, the FailedEnd
continuation, Install and Lose all belong to the caller. If only
`pair.a` is initialized or `pair.b` moved, follow the supplied part
steps. Never call the whole Pair end for a part.

Key `Messages.cs` by check in [part 0, Language faults](../../../../tsonic/spec/current/lld/program/checked-program.md#language-faults).
Use the fixed text verbatim and the shared pattern reader for dynamic
errors. Each failing check records its checked body and operation,
source path and one-based line and column. Keep these ids even for
a hidden source line. Use the operation's own origin before placement.
Pass one constant site number last, as in `Bounds.Below(i,n,site)`.
Every intermediate runtime call forwards it to its check. Direct
throws and library checks use `Fault.At(site,text)`. Resolve the
number to body, operation, path, line and column in the generated
table only on failure. Number each module from a constant base. Start
at zero, or after an embedded reader sharing the runtime. Part 8 assigns
bases for batches. Use no filter or ambient state. For
`try { xs[i] } finally { log() }` the fault still names the index
check after log. Never stamp a supplied error from throw, an end,
a callback, a later wait or a rethrow.
`builtError` moves one immutable Text into the error. `builtErrorText`
retains that same range. For `use(e.message,e.message); throw e`
both reads share the block. Preserve the error through callback, await
and rethrow. Fault holds that claim for its managed lifetime.
Release it once when unreachable. A public exception takes the full
CLR string at export. No host conversion on internal reads.
Resource exhaustion terminates as in part 2.

Capture a foreign message once at part 0 delivery using a nonthrowing
exception filter and an invocation local for a direct call. For a task
use delivery at await, never the earlier observation. Apply the Foreign
results surrogate rule then. Read Message once. Preserve an empty
string. If the getter returns null or fails to provide text, take the
CLR exception type name, as in `Nameless` for `class Nameless : Exception`.
Keep the original exception as the cause. A getter failure cannot escape
the filter or replace that cause. Exhaustion still terminates.
A filter runs no language cleanup. Nested releases cannot overwrite
the saved text. Part 5 handles uncaught errors.

Use a native `try` and filtered `catch` for an ordinary handler, and a
`finally` for always-run cleanup that cannot redirect control. A user
finalizer can replace a jump, return or error. For this case store the
continuation selected by `Protect`, the relevant slot id and the pending
error, exit to a common block outside the protected region and run the
finalizer exactly once. On normal completion resume that continuation.
If the finalizer redirects control, follow the selected route and end
only what its Lose actions name. Nest the saved continuations as indicated by
the verified body. No jump into a CLR protected block or out of a C#
`finally`. During immediate close keep the close signal separate from
the replaceable error. The surrounding source handlers must still be
bypassed, including after a release fails. Honor a local loop destination
that ends the closing path using arrival.

A returning Leave names the filled result slot. It does not transfer
that owner. Only arrival at Caller delivers it. Keep the result in its
slot until the handoff inside the outer storage guard and outside all
source regions. Use `return F();` for `return f()` only if every applicable
route delivers that same result directly without work or possible loss. When a
release fails, save its Fault and take the failure route of that action.
End a displaced result at Lose. A later failure replaces the saved Fault.
Complete any Install before delivering it to the supplied destination.
This mechanism handles failures from cleanup. Use the hook’s checked effect.

For `try{return f()}finally{g()}` a return and an error can reach one
body. Write `w=returning; goto finish;` or `w=raising; goto finish;`.
Run G once per arrival. Dispatch only from a supplied ResumeWaiting.
If G fails while a result waits, follow its loss route. A pending result
has the type of its own slot. Never rediscover the waiting row by
searching outward for a return. The unfinished constructor receiver
remains available while its handler can recover.

### Collection release and partial results

For `xs.resize(n,seed)` on shrink, save the old count and commit n
before ending the removed suffix. Decrement a separate cursor before
each end. For `m.clear()` detach the live entries and publish the empty
table before ending any of them. Visit the detached entries in reverse
insertion order. End each value then its key even if the value fails.
Keep the latest `Fault` across all steps, including recursive actions.
Continue through the unrun suffix before rethrowing. Keep capacity on
clear. Free exhausted backing storage in a `finally` on destruction.

For `try { m.set(k,fresh()); } catch(e) { use(m[k]); }` prepare the
receiver, key and value in order. Failure of fresh skips the put.
On a hit keep the stored key and rank. End the duplicate key claim.
Detach the old value and keep the incoming claim until installation.
Use Shorten and the installation of EndRemaining for the hit. There
is no extra Write or Install action.
The essential C# after lookup is
`try { End(ref old); } finally { entry.Value=Take(ref incoming); }`.
No other store runs on the failed end. Propagate only after installation.
The handler sees the new value. On a miss insert once without an old end.
A hit in `m.replace(k,v)` returns the old owner instead. Even for an
unused result, end it at the checked result exit. Do not turn it into a
put. A removed value or a copied lookup result follows its own exit.

Use the part 24 pattern partition from part 4. Move each named position,
skipped group and tail once. Visit intervals with a null destination in reverse.
Drain the clipped ranges and free the empty shell at UnpackList.
A hidden skipped owner ends separately on its own exit.
Test presence by count even for nullable elements. Preserve the tag
when widening an element. Use that conversion for pop and table removal,
evaluating the removing operation once.

## 9. Deep structures

* For a recursive ownership group use a loop over explicit pending work.
  Each row owns the remaining storage, action, next field or descending
  index, and needed dispatch data. Enter the hook once, save the next part
  before descending, and free the containing storage after the last part.
  A recursive list detaches the final slot before pushing its address.
  A recursive map scans backwards across tombstones and detaches the
  last live entry. Save the key in the parent step before descending.
  Resume there on success or failure of the child. End that key once.
  Free only the empty parent. No child address survives its allocation.
  Keep the live backing stable. Hold a pending error outside the loop and
  continue after individual failures. Use depth-proportional memory and
  bounded native stack for arbitrary data chains. Closing a task or
  sequence is a call under part 0, Control, releases and failure.

### Stack use during exception propagation

When CLR unwinding implements the checked route, run cleanup on that
path. Avoid a catch just to assign a selector and rethrow. A protected
operation can mark completion after installing the result. For exhausted
Advance the ended edge is successful without an item. A jump or close
is not evidence of a direct failure. A distinct destination or loss
requires the explicit dispatch in section 7.

## 10. What the platform releases by itself

**Storage without a language end.** Represent each nontrivial
physical claim in storage that releases itself at scope exit. Initialize
each such slot to an empty representation. A move takes the representation
and clears the source claim. Copy retains the required claims. Assignment
holds the incoming representation, relinquishes the old and installs
once. A loan does none of these. Constants with permanent backing need no count. A `Taken` owner
transfers into the destination on the exact consuming edge. Read operands
are borrowed for the instruction. The word zero can mean an empty claim
without being a language-level absence test.

Allocate no physical slot, end or protection for an error with no local
store. The CLR exception in flight represents `body.error`, including
delivery to CallerError and Closer. Each `Protect` uses its own pending
exception of §8 for `finalizer.pending`. Do not also reserve ErrorValue
for either. Keep the checked routes, pending payload through a wait,
releaseError, and the handler's own ErrorValue store. For `return xs[i]`
a failing bound needs no empty local or try. In `catch(e){ throw e }`
the handler still binds and consumes e once.

Generate a storage-only `finally` for nontrivial implicit slots at their
declared scope, folded into the scope's existing cleanup when possible.
Clear fields on transfer. Start each loop iteration empty. In a frame,
release those fields on terminal completion or close, never on suspension.
For aggregates the physical destructor also visits implicit fields absent
from the checked actions. Use the same storage routines for plain ends. Never release the same part a second time.
For a complete value, follow shared cleanup parts first. Visit additional
owned fields or the active arm only if they lack a shared cleanup row and
need physical storage returned. A semantic step consumes its own physical
claim and leaves it empty. For a partially initialized object the untouched
fields started with empty claims. Release physical storage of the shell
after all still-initialized parts. A transferred result is cleared before
scope storage ends. This path has no hooks, no new failure edge and no
second analysis of ownership or which branch initialized a value.

A synchronous scope holding just one local Shared claim with a plain
payload needs one finally. The protected interval must run to the end
of the scope. Every nonempty local exit must contain just an unconditional
infallible whole RunEnd of this slot, with no flag changes. Let the storage
finally perform that same End. On an empty exit it sees the vacant slot
as before. No local selector. Keep outer transfers and each jump, including
a labelled break. A hook, projected part or a different action excludes
the fold. Do not use it for a slot backing a result or a frame.

For `let s=name; fail();` write `var s=Retain(name); try { Fail(); }
finally { EndStorage(ref s); }` if the copy owns text storage. A move
clears that claim. A loan has none. There is no invented language end.

## 11. Tests

Run shared forms, releases, chains and trees with sequence and task
fixtures. Include constants, unions, combinations and a matrix of exits
through finalizers. Check every trace in the batch before reporting
failures. For adjacent owners trace the hook order at the call and
at scope exit for `f(move(x),copy(y))` and `g(copy(x),y)` with y lent. Count emitted ends for 10, 20 and 40 fallible owners. Require
linear growth within a straight interval and check the final error with
several failures. Use the same statically bound calls on the CLR and with
TSONIC_CSHARP_AOT=1 under NativeAOT. The generated tests use integer
arguments and integer, text or integer array results, including tasks.
No test entry depends on runtime method discovery.
