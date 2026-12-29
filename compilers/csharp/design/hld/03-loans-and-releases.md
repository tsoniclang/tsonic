# 3. Loans and releases

Use the managed forms in [part 2](02-values.md) at the checked projections.

## 1. Files

The shared compiler owns every legal access and each release of a language
value. This layer uses the [managed representations](02-values.md) to implement checked edges.

`layout/loan` and `emit/slots` assign locations. `emit/control` places
regions. `emit/releases` writes checked action and failure transfers.
For the file inventory see [part 1](01-output.md).

| Folder | Files |
| --- | --- |
| runtime/ | Fault.cs holds the failure, async/Closed.cs signals close and storage/Pending.cs queues deferred releases. |

## 2. The forms of a loan

Key locations by SlotId. Bind InputSlot and CaptureSlot by position. A localSlot gets mutable
storage, a constantSlot a single initialization per declaration entry,
a temporarySlot a vacant location per scope entry, a loopSlot the source
or counter and a resultSlot the pending delivery. Use PassingMode Own for a value,
Read or Change for a loan. The receiver input, when present, is first.

A place consists of a root slot or module constant and the ordered steps
from the slots and places. Start at the storage of the
root. Use the selected typed field. Follow a reference-class link
at the declared boundary. `ElementStep` uses the already evaluated index
and element stride. Keep `ElementStep.bound` as the id of that projection's
check within the closed body, when present. The current Element position
of Advance proves the projection on that source without another check.
`ArmStep` selects the live payload. `TargetStep` follows the actual
loan, including an indexed or field method result. Evaluate that method
once before an update and retain its backing through the last use.
For `SharedStep` select
the actual typed field on the active arm once. Save the chosen location.
Fields and slots use the same loan representation. A borrowed field of
`new View(n)` carries the place of n even through another view. Ending
the view never ends n. Retain the checked hook for the view itself.
Use Support.at and backing to choose the base. Follow through and parent
for a reborrow. Retain a required parent right when needsParent is true.
A null parent needs no parent. Retain each actual backing separately.
Never combine alternatives into an invented alias or permission.

## 3. Which form a loan gets

1. Read the published uses including Use.until, LivePlace.last,
   LoanSources, supports, parents, captures, hidden uses and cleanup.
   Include the last operation. An empty limit covers the operation itself.
   Select the storage required for all users of the same place. Across
   a call, match formal origins, receiver and result by the checked
   bindings. Propagate retained form requirements through actual arguments
   and closed deliveries until stable. Give each formal a single convention.
   Do not derive new origins or rights from the physical graph.
2. Use an ordinary local or typed field and pass by `ref` or `in` while
   all uses fit the CLR escape scope. A direct ref return is possible
   when the declared origin outlives it and no consumer stores the byref.
   Propagate retained demand from call results back to their returned places
   and through the same formal inputs as local reborrows. Use one return
   convention for all implementations and callers of a dispatch.
   Match a direct return to its receiving slot. A read of storage with interior mutation uses `ref` on both sides so that CLR preserves the original location. Other direct reads use `ref readonly`. Only checked operations may change the contents.
   A ref scoped to a join cannot escape through a reborrow or another
   ref-returning call. Carry that CLR restriction to the result.
   For `writeAfterCall(o.a,allocate())` save `ref int n=ref o.a` first.
   C# keeps that interior location valid if the next operand collects.
3. For retained results, fields, callbacks and suspension keep the
   original managed object and the evaluated positions. A slot with no
   such owner becomes a field of its environment or a managed cell.
   Select the deepest stable managed backing at binding. For `xs[i].x`
   save the array and i after the bound. A typed ref getter returns
   `ref items[index].x`. For nested arrays save the selected inner
   backing. Carry a closed selector at joins. Follow it to the typed
   projection, never a cast between storage layouts. Forward a reborrow
   through its existing origin. No call, key lookup, index expression
   or language check runs twice. Replacing an outer field cannot redirect
   a previously bound loan. Preserve close and parent uses across waits.
4. A synchronous public ref or span must still name the caller's location
   during reentry. For generated calls through a stored local view pass
   the actual ref in a stack-only context. The view selects the slot
   during invocation. Never capture a byref in a managed field. A CLR
   delegate cannot close over this context. If any consumer needs the
   place beyond this interval or through an opaque callback, require an
   explicit typed managed holder at entry. If the public shape cannot
   supply it, report CSHARP_EXPORT at the input. Preserve declared
   conversion and failure writeback only for by-value conversions.
   Never copy a mutable alias to obtain a longer lifetime.
5. A restriction of a C# local never rejects an internal Tsonic loan.
   Use managed backing from its creation if the ref cannot travel to all
   its uses. Each crossing carries its evaluated path, creator, cursor
   and live parts. Part 5 owns timing.

A plain record containing only scalar values and mutable scalar loans
can itself be the stack context. Require that all occurrences fit a
synchronous activation, every address field is initialized directly
from a location, and no collection, nested field, closure, exported
value, dispatch, return or suspension needs to store it. Construct
the record at its original evaluation point with a CLR ref field for
each location. A read or write follows that ref directly. A value copy
of this record copies the locations. Scope the local to the activation.
Keep a single representation of the closed record throughout the
program. If a use requires a longer lifetime, apply the managed backing
rules above. Test both a public ref through a local record and a
separate retained record from a managed owner.

A synchronous public slice of an exact scalar enters as Span or
ReadOnlySpan. Trace its uses through copies, reborrows, windows,
arguments, returns and dispatch parameters. Choose the CLR span at
these slots with mutability from the checked access. Other inputs
to a join may project their own managed memory for the interval.
Apply bounds once at the selected operation. A span has no storage
in a managed object, generic cell, captured environment or suspended
frame. Propagate any conflicting requirement back to the offending
public input and apply rule 4. No span becomes Memory by copying.
The same projection serves an inline row's call-only interval.

The physical selection in `emit/slots/retained` uses one node per
emitted slot and one per dispatch parameter. Seed retained uses in
the checked output, connect each retained binding to its source and a
formal to the corresponding actuals, and spread once. A dispatch
formal joins every selected implementation. A slot receiving a retained
loan carries a typed Loan with a getter. A local origin with no stable
object becomes a cell. Rebinding changes the descriptor only. Evaluated
element positions and chosen owners are saved at binding. Use a typed
field projection through the parent for an inline product. For a
managed collection capture its selected backing and position directly.
A ref local that needs a C# declaration before branch bindings may use
an ordinary local of its own type for initial storage. The verified
assignments dominate all reads.

## 4. Loans that can be missing

Read union arguments and results carry a typed view. Its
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

For a read of a number or boolean, the ownership model, Places and transfers
in a checked body, prepares a copy, a constant or a computed value when no result
origin names this parameter. Pass those bits by value. Read the closed
result binding, counting parameters after the receiver. Use the same
rule for functions, closures, interface dispatch and the call from a
public wrapper. A receiver or a named origin keeps its address. A
mutable scalar always uses `ref`. Native signatures keep their own ABI.
In `fib(n-1)` pass an int. In `pair(p.n,p)` with a mutable second input,
pass the value prepared before the edit. A returned view lending `p.n`
must keep the original address. Shared rejects overlapping changes.

Other lent arms use an arm descriptor and the actual payload location. A lent
interface or callable arm also carries its dispatch id. A slice additionally
has a count. A whole mutable union loan instead points at the tag and
payload storage together. Mutable narrowing inside an arm names that
payload alone. `Widen` of a read loan remaps the tag, including compact
optional forms, without copying the referent. A present interface with no
data, or a named function with no environment, has a valid dispatch id.
Only a separate absent state represents null. A stored `borrow<Face | null>`
keeps that id even if the underlying object moves by moving its owner.

## 5. Rules for loans

Bind a byref at its dominating definition when one C# scope covers all
uses. Use conditional ref for two pure places selected at one operation.
With separate effectful definitions execute only the chosen edge, then
join using a retained location. Do not synthesize a null ref, a dummy
owner or a writable temporary. A read can use a copied scalar only
under §4. Preserve the evaluation of a discarded location including all
bounds and possible failures. A forwarder may eliminate an adjacent
temporary only if neither order nor escape scope changes.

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
Install only on success. Assign a whole list directly into vacant storage.
For replacement the checked end of the old occupant owns its release policy.
Installation does not end that occupant again or require its executor.
Keep a result protected through its return and
loss routes. Failure before installation creates no result. Do not move
a store across an old end, a selector change or another effect.

With the same grant at a consuming input, put an adjacent physical Copy
or Take directly there. Keep its checked access, count and source clear.
For `const part=items[i].clone();` keep the bounds check, then pass the
element to the selected instance. For `save(item.clone())` nest that
instance call at the consuming input only when preceding inputs are
settled and no later input can fail before handoff. A tagged arm can take the copy
directly. A borrow, conversion requiring a home, replacement, delayed
handoff or missing grant keeps the temporary. Never substitute a borrow
for an owned argument. Omit the eliminated temporary's storage end and
a storage guard left empty. All checked actions remain at their sites.

See [part 3a](03a-departures.md) for the exact route and release cases.

## 7. Releases

Use the control, release and failure rules and the control structure.
Dispatch `cleanup(type)` on the duty's actual type.

| EndKind | Native work |
| --- | --- |
| NoEnd | No release. |
| Storage | Erase pure storage reclamation. Preserve observable last-owner, close, disposal and unlock actions. |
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

Read the exit and cleanup plan. Give the writer interface `project` the same
Selection as Releasing, the body number and storage needs by type,
place, remaining set or action, including undelivered results. A body
list alone lacks the proof about selected environments. Protect each returned [first,after) and its exits.
Use its cases by complete answer even for empty work. Index native
labels by body, start and bound context where structured control cannot represent the exit. Emit Possible routes only.
A region owns a native selector and finally only if a case has a local
action. Decide that before scope entry. A ScopeExit from first up to
after is empty if first is absent or equals after, including a non-null
boundary pointing to outer work. Within a nonempty interval count
projected actions and retained flag changes only up to that boundary.
Use the same decision for emitting each action and for protecting its
scope. Count an actual range mutation even on plain elements. The
runtime owns a ready handoff. A lent read and a whole managed list
with no element duties have no separate local end. Preserve every
possible failure. Emit no test for an interval with no remaining work.
For example, passing a literal list of integers to a read followed by
an await needs no list selector. Keep the wait's own close.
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
| Shorten | Hand the detached list range to its end work. |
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

### Conditional work

For a saved exit, case number, presence flag or active arm, build the
child blocks first. Use the same branch builder as part 4 §8. Only
lines means no work. Omit a pure test with no child work. Omit a vacant
false arm and invert a pure two-way test when only the false arm has
work. Keep all writes of flags and case values and every transfer,
including a pending throw. A test that consumes an iterator result or
takes or remembers a failure has effects of its own. Always emit it.
A guarded return with a finalizer that changes one variable must keep
the change and return exactly once with no vacant saved-exit tests.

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

Key `Messages.cs` by check in [the failure rules](../../../../docs/language/RESOURCES.md#failure-and-control-flow).
Use the fixed text verbatim. Each failing check records its checked body and operation,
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
`ErrorAction.Error` moves one immutable Text into the error. `Message`
retains that same range. For `use(e.message,e.message); throw e`
both reads share the range. Preserve the error through callback, await
and rethrow. Fault holds the range directly. Export the full string only
at the public boundary. No finalizer is needed.
Resource exhaustion terminates as in part 2.

Capture a foreign message once at the checked program delivery using a nonthrowing
exception filter and an invocation local for a direct call. For a task
use delivery at await, never the earlier observation. Apply the Foreign
results surrogate rule then. Read Message once. Preserve an empty
string. If the getter returns null or fails to provide text, take the
CLR exception type name, as in `Nameless` for `class Nameless : Exception`.
Keep the original exception as the cause. A getter failure cannot escape
the filter or replace that cause. Exhaustion still terminates.
A filter runs no language cleanup. Nested releases cannot overwrite
the saved text. Part 5 handles uncaught errors.

The CLR searches for a handler before unwinding finally blocks. When
a checked cleanup can propagate a replacement, surround its entire
try and finally with a local catch that immediately rethrows. This
stops the search before it reaches an outer filter or the unhandled
report. The original finally still runs once on every path. Only the
surviving exception leaves the catch, with its original stack. The
checked Propagate in the cleanup block supplies this fact, including
inside selector branches. A nonthrowing cleanup needs no catch.
A yield protected by such a catch uses the existing producer frame,
since a CLR iterator cannot yield inside a try with a catch.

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
each end. For `xs.clear()` commit a zero length before the first
element end. Clear each vacated reference and end elements backwards.
Keep the latest `Fault` across all steps, including recursive actions.
Continue through the unrun suffix before rethrowing. Keep capacity on
clear. Free exhausted backing storage in a `finally` on destruction.

On Resize growth the selected clone can fail after any successful
prefix. Leave that prefix live. End the uncommitted temporary on its
own route. A returned element of Pop or Remove, including a discarded
result, follows the checked result exit.

Use the writer interface pattern partition from part 4. Move each named position,
skipped group and tail once. Visit intervals with a null destination in reverse.
Drain the clipped ranges and relinquish the empty shell at UnpackList.
A hidden skipped owner ends separately on its own exit.
Test presence by count even for nullable elements. Preserve the tag
when widening an element. Use that conversion for pop and table removal,
evaluating the removing operation once.

## 9. Deep structures

Use the same physical end when choosing closure storage and emitting its
release. A captured binding with no end needs no pending action. Free a raw
block directly after its live elements have been removed. Its element type
may be recursive, but freeing the empty storage never visits an element.

For recursive release groups use an iterative stack of managed frames.
Each frame has its typed receiver or transferred value and next step.
Dispatch the frame through a managed method closed over the action.
A frame for a callable with an owned environment can use that same
typed environment object. A borrowed environment never ends its source.
A delegate owned by an imported binding transfers disposal of its
target exactly once. A borrowed delegate only keeps its reference.
Take a detached child into its own frame only on a consuming edge.
A hook on an actual place uses its saved projection. Advance before
descent. Resume the parent after either child exit. A list walks live
slots backwards. Clear completed frames
to let the collector reclaim them. Preserve the pending error and use
the checked replacement rule after each failure. Space follows depth.
Fields, lists, union arms, interfaces and captures use bounded CLR stack.
A drop hook is an ordinary call. Rc, Arc and Map may consume stack per
level while their hooks release their contents. A task or sequence close
remains a call under the control, release and failure rules.

### Stack use during exception propagation

When CLR unwinding implements the checked route, run cleanup on that
path. Avoid a catch just to assign a selector and rethrow. A protected
operation can mark completion after installing the result. For exhausted
Advance the ended edge is successful without an item. A jump or close
is not evidence of a direct failure. A distinct destination or loss
requires the explicit dispatch in section 7.

## 10. What the platform releases by itself

Layout distinguishes an independent copy, an observable end and a
plain assignment. An indirect product can need the first without the
second. Compute observable ends on the supplied owned components,
including the active alternative, environment, foreign disposal,
task or cursor close and carrier payload. Seed from the
selected actions and platform contracts. Propagate through owning
edges to stability, including recursive groups. Borrowed fields never
contribute an end. A hook can have effects even with no owned fields.
Allocate no physical slot, end or protection for an error with no local
store. The CLR exception in flight represents `body.error`, including
delivery to CallerError and Closer. Each `Protect` uses its own pending
exception of §8 for `finalizer.pending`. Do not also reserve ErrorValue
for either. Keep the checked routes, pending payload through a wait,
releaseError, and the handler's own ErrorValue store. For `return xs[i]`
a failing bound needs no empty local or try. In `catch(e){ throw e }`
the handler still binds and consumes e once.

For a storage-only Release follow its continuation directly. Remove
vacuous release work before selecting regions, flags and exit routes.
A region with no remaining obligation needs no try, finally, selector
or end label for storage. Preserve source finalizers and every failure
edge. For `let s=name; fail()` emit an ordinary value assignment and
call. A plain move needs no Take or Set method. Clear a vacated field
when its occupancy can be observed or it would retain a dead graph.
Use ordinary assignment when its old contents cannot be observed.

For observable ends retain the verified arrival order, masks, partial
fields, lost results and Install. A transferred claim leaves the source
empty before reentry. Start each new occupancy independently. Release
a frame's obligations on close or completion, never on suspension.

## 11. Tests

Run shared forms, releases, chains and trees with sequence and task
fixtures. Include constants, unions, combinations and a matrix of exits
through finalizers. Check every trace in the batch before reporting
failures. For adjacent owners trace the hook order at the call and
at scope exit for `f(move(x),y.clone())` and `g(x.clone(),y)` with y lent. Count emitted ends for 10, 20 and 40 fallible owners. Require
linear growth within a straight interval and check the final error with
several failures. Use the same statically bound calls on the CLR and with
TSONIC_CSHARP_AOT=1 under NativeAOT. The generated tests use integer
arguments and integer, text or integer array results, including tasks.
No test entry depends on runtime method discovery.

## Reference forms

Checked loan sources, the checked intervals and result bindings select these rows. A choice of roots is a closed tagged place. A same-call callback can use a stack-only context supplied the real ref at invocation. A projected index never replays a lookup or a check on a changed container.

| in the checked program | you write | usual form | when | lower form | reason |
|---|---|---|---|---|---|
| Call loan | `bump(a[i])` | `bump(ref a[i])` or `in` | ends at call, checked access mode | evaluate base and i once | `bump(a[next()])` must call next once |
| Local loan | `const q:mut<int32>=p` | `ref int q=ref p` | scoped interval, one source | conditional ref or assign on edges | `k?a:b` needs the selected alias, no dummy address |
| Field loan | `this.n=n` with `n:mut<int32>` | direct field when captured owner is known | checked path through holder | `ref int Value=>ref rows[i].points` | record inside a list must stay writable after compaction |
| Function capture | `()=>{n+=1;}` | `()=>n++` | owned local | managed place captured once | C# CS1628 for a captured ref parameter |
| Suspended loan | `q+=await f()` | load through owner on resumption | interval crosses wait | save array and index, reacquire ref at use | CS9217 for a ref across await. Preserve old operand evaluation. |
| Result loan | `first(x:int32,y:int32):borrow<int32,x>{return x;}` | `return ref x` | direct eligible result | return caller's managed place, select by checked result path | `const q=first(x,y)` kept over a wait needs its owner |
| Two element edits | `a.exchange(i,j)` | two array refs | approved checked operation | check i then j before first write | equal indices and failure of j must preserve a |
| Exported alias | `export function bump(n:mut<int32>){n+=1;}` | `bump(ref int n)` | ends in call | typed holder for retained alias, CSHARP_EXPORT if prohibited | a returned closure cannot own a caller stack ref. Copy-back hides reentry. |

| member | example | checked distinction | C# form or constraint |
|---|---|---|---|
| PlaceRoot.SlotId | `x` | Slot, type and scope | Use the actual local or the selected frame field. |
| PlaceRoot.ModuleConstantId | `return table[0]` | Module constant identity | Read the static readonly field. No local copy for a loan. |
| FieldStep | `p.x` | Layout position | Select the field in layout order, e.g. `p.x`. |
| SharedStep | `v.name` | Position for each possible arm | Switch once on the active arm and select its common field. |
| ElementStep | `xs[i]` | Saved index and matching bound or admitted projection | Use the evaluated array offset, e.g. `a[i]`. Do not evaluate i twice. |
| ArmStep | `if (is<A>(v)) see(v)` | Active alternative | Project only the active typed payload, e.g. `v.A`. |
| TargetStep | `n += 1` | Referent of n passed for change | Dereference the selected place, e.g. `place.Value`. |
| Own | `x: owned<X>` | Owner and remaining duties | Pass by value and transfer its end duty. |
| Read | `x: borrow<X>` | Shared observation | Use in, readonly span or a retained read place. |
| Change | `x: mut<X>` | Exclusive change | Use ref, writable span or a retained mutable place. |
| Constant lifetime | `return null` | Constant or absent backing | No release. A constant has program lifetime. |
| Path hold | `xs[i] += f()` | Pin to Unpin, no access granted | Save the selected receiver and offset before other arguments. |
| Single observation | `if (is<A>(v)) f()` | Use order and original permission | Read the arm tag once at the test. |
| Call only | `see(p.x)` | Input rule, until and no retention | Pass the original location by in or ref. |
| Local or reborrow | `const y: borrow<X> = p.x` | Support chain, through and parent | Use a local ref under C# ref safety. Keep a required parent alive. |
| Round | `for (const x of xs) see(x)` | Progress, body scope and continue | Bind each element inside its own round. |
| Two disjoint ranges | `const [a, b] = s.split(i)` | Split results and separate support | Use two nonoverlapping span slices. Never copy to obtain disjointness. |
| Through result | `return p.x` | ResultBinding, receiver or input and carried path | Return ref for a direct byref result, otherwise return its managed place. |
| Through aggregate | `const v = { item: p }` | Field mode and TypeContents | Store the owner and evaluated path in the field. |
| Through closure | `const f = () => p.x` | Capture.source, value, use and content | Capture the owner once in a delegate environment. |
| Through interface | `readAsInterface(p)` | Delivery, view, owned and incoming edges | Store the original receiver or a typed place in the dispatch value. |
| Through callback or provider | `subscribe(f)` | retained, calls.later and calls.overlapping | Use a delegate over a stable location when the callback survives the call. |
| Through suspension | `use(x, await next())` | frame, live supports, indices and stableAddress | Save owner and offsets before waiting. Reacquire the ref when used. |
| Through cleanup | `try { f() } finally { use(x) }` | Action uses, waiting and closing | Retain the owner through the final use in the handler or cleanup. |
| Thread or device | `launch(kernel)` | sendable, shareable, transfer, device plan | Transfer to a permitted worker. Refuse device demand at its checked site. |
| Local storage | `const f = () => n` | inside permission and repetition | Use a local when the range ends in this activation. |
| Escaping storage | `return () => n` | No inside proof, retain captures | Keep a field in an ordinary managed object. |
| Frame storage | `await work()` | Frame containment, maker and recursion group | Keep a managed state machine field, never a byref. |
| Stable storage | `use(xs[i], await f())` | LivePlace.stableAddress and held paths | Keep the evaluated array and offset. Do not relocate a backing under an active loan. |
