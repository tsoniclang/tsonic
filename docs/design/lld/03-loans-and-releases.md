# 3. Loans and releases

## 1. Decisions and files

The shared compiler owns every legal access and each release of a language
value. This layer assigns stable storage and implements the checked edges.
It assumes the [native memory model](02-values.md).

layout/loan and layout/release supply storage decisions to emit/slots and emit/releases. emit/control/scope wraps exits and emit/releases/handler implements failure routing.

| Folder | Files |
| --- | --- |
| src/runtime/ | Fault.cs holds the failure, async/Closed.cs signals close and storage/Pending.cs queues deferred releases. |

## 2. Places

A place consists of a root slot or module constant and the ordered steps
from Core. Never parse an expression again. Start at the storage of the
root. A field uses its closed offset. Dereference a reference-class block
at the declared boundary. `ElementStep` uses the already evaluated index
and element stride. Keep `ElementStep.bound` as the id of that projection's
check within the closed body, when present. A proven loop index may have
no explicit check. `EntryStep` uses an entry obtained by `Find`. `ArmStep`
selects the live payload. `TargetStep` follows a loan. `PayloadStep` follows
a shared value or guard, with the checked access. For `SharedStep`, use the common
offset directly where possible. Otherwise switch once on the active arm
and use its closed field position. A resulting loan holds that location. For loan fields store the same
descriptor as a loan slot for a read union or a slice. All other loan
fields hold a typed address. Physical record copy and destruction never
retain or end the referenced owner's storage. A user hook still follows
the semantic plan, even in a variant that also has a storage destructor.
Null, absent and zero-sized storage must
not create an invalid pointer arithmetic operation.

A loan for change names the real place even when the type is small. A
loan for reading may use a by-value parameter only when Core asks for a
copy or the physical representation is an equivalent view with no observable
identity. Initially use direct `in` or `ref` for synchronous calls within
C#'s lifetime rules. A local that can be rebound to a stack variable uses
`scoped ref` or `scoped ref readonly`. Its initial null reference occupies
storage only. Verified writes precede all reads. An unscoped declaration
initialized with Unsafe.NullRef would reject the later binding (CS8374). A stored loan is an address into stable native storage
or a still-live synchronous stack location, plus the required width, tag
or dispatch information. Use an unmanaged wrapper containing the typed
address when a pointer cannot itself be a method argument. No escape
through a reference to a compiler-generated temporary.

1. Start with `LoanFlow` for the entire closed program. Mark each use that
   needs stable address, identity, writable backing, a field, an indirect
   dispatch payload or a suspension. Include exported parameters, outside
   callees and hidden links. Follow `towardsOrigins` with the appropriate
   crossing stops. A native out-of-line array contributes its own crossing.
   Use both incoming edges and `owned(view)` for an interface. A writable
   or compared place cannot be replaced with an equal private copy.
2. Keep a value local when `Stays` and the uses allow it. Allocate one stable
   native cell for the backing if its address must survive a suspension or
   its stack owner cannot carry it. A cell moved with its owner remains at
   that address. Storage of a constant that can be lent has program lifetime.
   No general rule forbids a loan in a list, reference object, function or
   shared value. A constant can be the origin.
3. At an `await` or `yield` consult `live`. For an allowed temporary loan
   or loop loan retain the named backing, evaluated indices and cursor.
   Reproject after resumption from `Fillers.loan` or `Fillers.lent` in origin
   order, unless the backing already has a stable cell. No computed subscript,
   getter or effect may run twice. A transient pointer into the old stack,
   a managed interior pointer or a `ref struct` must never cross the wait.
4. At an exported synchronous entry keep the source fixed for the entire
   dynamic call if a native address is required. A pinned managed span
   cannot escape its pin. Reject unsupported boundary links or exports in
   part 6, never a legal internal loan because the SDK escape checker is
   more restrictive. No GC reference lives in an unreported native slot.

Read union arguments and results travel by value as `UnionLoan`. Its
tag uses the shared arm type number plus one, reserving zero for absence.
Lend a held union's payload or a single arm's original storage. A read
projection dereferences only the active type. For a common field use
the supplied per-arm positions and select a reference to the field.
Materialize an owner only on a checked copy. A move between retained
unions consumes the source once before selecting the destination arm.
Lent constants share the same stable cells as projected module constants.

A read of a Boolean or numeric scalar has no observable identity. Keep
formal in parameters, but carry the scalar itself through local read slots,
results, captures and read fields. Mutable loans still name the actual
place. When widening one such scalar, save its bits in the address word
of the arm descriptor. A scalar projection reads either those bits or the
scalar at the stable payload address of an entire lent union. No reference
to a returned temporary crosses a call.

Other lent arms use an arm descriptor and the actual payload address. A lent
interface or callable arm also carries its dispatch id. A slice additionally
has a count. A whole mutable union loan instead points at the tag and
payload storage together. Mutable narrowing inside an arm names that
payload alone. `Widen` of a read loan remaps the tag, including compact
optional forms, without copying the referent. A present interface with no
data, or a named function with no environment, has a valid dispatch id.
Only a separate absent state represents null. A stored `borrow<Face | null>`
keeps that id even if the underlying object moves by moving its owner.

## 3. Storage at scope boundaries

Give `Releasing(program, bodies, own)` one bit per type with direct physical
work. Include blocks, strong and weak control state, managed roots and owned
environments. Compute storage requirements of inline aggregates from
layout fields, even for types with no hook or `Cleanup` row. Give `Releases`
a `kept` bit wherever the backend must free that storage, including plain
steps. Use shared `has`, `throws`, `hookThrows`, `group`, `does` and `fails`.
A nonthrowing supplier still needs its storage returned. `Releases` decides
which semantic steps can disappear.

**Implicitly copyable storage.** Shared part 24 §6 supplies no release step
for a text, implicit handle copy or a record of these. Represent their
physical claim in storage that releases itself at scope exit. Initialize
each such slot to an empty representation. A move takes the representation
and clears the source claim. Copy retains the required claims. Assignment
takes the new representation before relinquishing the old. A loan does
neither. Constants with permanent backing need no count. A `Taken` owner
transfers into the destination on the exact consuming edge. Read operands
are borrowed for the instruction. The word zero can mean an empty claim
without being a language-level absence test.

Generate a storage-only `finally` for nontrivial implicit slots at their
declared scope, folded into the scope's existing cleanup when possible.
Clear fields on transfer. Start each loop iteration empty. In a frame,
release those fields on terminal completion or close, never on suspension.
For aggregates the physical destructor also visits implicit fields absent
from the semantic cleanup list. Use `TypeContents.owned()` to propagate the need for target storage
and retain plain release steps with `Releases.kept` (the constructor input).
For a complete value, follow shared cleanup parts first. Visit additional
owned fields or the active arm only if they lack a shared cleanup row and
need physical storage returned. A semantic step consumes its own physical
claim and leaves it empty. For a partially initialized object the untouched
fields started with empty claims. Release physical storage of the shell
after all still-initialized parts. A transferred result is cleared before
scope storage ends. This path has no hooks, no new failure edge and no
second analysis of ownership or which branch initialized a value.

**Example.** `let s = name; fail();` can require a physical text retain
and release on this target. The shared release list has no step for `s`.
If `s` is moved first, ending its empty claim does nothing. A closure owning
a copy holds its own claim. A borrowed view of `name` holds none.

## 4. Regions, flags and exits

Shared program targets supply guards, flags read again, changes by operation and scope lists. emit/releases/flags.ts only allocates names and storage and writes the specified updates.

Use an `Outline`, `Releases`, `Exits`, `Regions` and `Numbers` for each body.
Keep the order of the written operation rows and the nested scope exits at
that row. Never infer the active list from a source line or from evaluation
of an earlier branch.

| Edge | Point of selection |
| --- | --- |
| `failed` | Before a fallible operation with its consumed inputs accounted for and without its result. |
| `completed` | After successful installation and any required flag changes. |
| `yes`, `no` | At the selected branch, including an empty branch. |
| `left` | Before crossing scopes for a particular return, throw, break or continue. |
| `closed` | At the suspended operation with its inputs already taken. Bypass surrounding handlers. |
| `ended` | At exhausted `Advance`, after the sequence is gone. |
| `released` | At failure of cleanup after the old place, shortened collection or abandoned scope has its final state. |

Check ordinary failure and Exits.shortensThrows independently. The current
built-ins that release elements (clear, resize and map set) have no direct
failure. Fallible remove takes its result. A failure releasing that result
comes after the successful call, when the list no longer owns it. Never
merge changes or selectors across those two points. A future built-in
that can fail both before and during element release needs distinct
failure sites before it can share this lowering. Select the applicable
flags and scopes at each site and execute each scope list once. Replacement
(replacedThrows) and scope completion (endThrows) use released at their
own cleanup points.

Initialize each flag to `start` on entry. Compute all conditional changes
with `unless` from the values before that operation, then apply them on
the named edge. `Either` selects one ordered list. `ByFlag` releases only
a present owner. Clear the appropriate flag at consumption, including a
lost result whose flag belongs to an outer scope. Do not confuse the flags
with the physical empty representation.

Use `Regions.at` for the protected range and `Numbers.cases` for unique
lists. With a single list use a direct cleanup. With different lists set
the selected number before each possible exit, including the first request
and every back edge of an iterator. Respect `placed`, `restored` and late
lists when entering or leaving a finalizer. Do not reuse the number from a
previous request or a try body inside its handler. A region with no actual
release gets no synthetic handler. A suspension does not leave the region.
C# async and iterator constructs must keep the protection across it.

## 5. Release action

* A full owner runs its hook before its parts. The hook observes its real
  receiver. Transfer of a hook's receiver is already forbidden. A `@finish`
  method is an ordinary selected consuming call. Never automatically finish
  a value. A union dispatches only to its active arm, including a droppable
  arm when another alternative requires an explicit finish.
* Use release lists as given. Usual orders are reverse temporary acquisition
  at full expression end, reverse binding at scope exit, reverse declaration
  for initialized fields of a complete object and reverse capture acquisition.
  On constructor failure use the actual partial lists and flags. No whole
  hook runs on an incomplete object. Never release an unpacked whole again.
* End arrays from the last element down. End lists and maps in reverse live
  order. A map ends a value before its key. Shortening visits only removed
  elements. Built-ins own their internal steps, with `releasedElement`
  indicating the element type. A successful remove returns the old owner.
* For `Write` evaluate and save the destination and incoming value once.
  Follow the old-value list. Finish installing the new value even if old
  cleanup failed, then propagate that failure. A handler sees the new
  value. Similarly finish clearing or shrinking before raising. An early
  store is legal only with proof that the old release cannot observe it.
* Continue through all remaining releases after a failure. Keep the last
  error, including when another was already propagating. A later failure
  replaces it. A nonreturning operation never proceeds to later cleanup.
  Do not turn resource exhaustion or a compiler defect into a user error.
* For a recursive `Releasing.group` use a loop over explicit pending work.
  Each row owns the remaining storage, action, next field or descending
  index, and needed dispatch data. Enter the hook once, save the next part
  before descending, and free the containing storage after the last part.
  A recursive list detaches the final slot before pushing its address.
  A recursive map scans backwards across tombstones and detaches the
  last live entry. Its key claim ends on detachment. Only an empty parent
  frees the backing. No child address survives the enclosing allocation.
  Keep the live backing stable. Hold a pending error outside the loop and
  continue after individual failures. Use depth-proportional memory and
  bounded native stack for arbitrary data chains. Closing a task or
  sequence is itself a call under shared part 0.

## 6. Failure and control

A language failure carries the shared fault text or the written message.
A dynamic message transfers its text to the error constructor. Copy its
UTF-16 units into managed exception storage and release the native block.
Keep large messages in ordered chunks and reassemble them on access so
each read yields an independent Tsonic text. The SDK exception message
uses the first chunk when the language message spans multiple chunks.
A native call can throw. Capture the text once on arrival before any
unwinding can mutate its source, using a nonthrowing CLR exception filter
and a local of the invocation. A nested call or release cannot overwrite
it. Preserve the underlying exception for a native caller where possible.
A program handler sees the frozen message. No text retrieval calls foreign
code on each access. A filter never runs a Tsonic cleanup. A foreign
exception escaping the program entry follows [part 5](05-tasks-and-threads.md).

Use a native `try` and filtered `catch` for an ordinary handler, and a
`finally` for always-run cleanup that cannot redirect control. A user
finalizer can replace a jump, return or error. For this case store the
continuation selected by `Protect`, the relevant slot id and the pending
error, exit to a common block outside the protected region and run the
finalizer exactly once. On normal completion resume that continuation.
If the finalizer redirects control, use its outgoing edge and the shared
abandonment list instead. Nest the saved continuations as indicated by
the verified body. No jump into a CLR protected block or out of a C#
`finally`. During immediate close keep the close signal separate from
the replaceable error. The surrounding source handlers must still be
bypassed, including after a release fails. Honor a local loop destination
that ends the closing path as specified by shared part 9.

Keep an owned result in its result slot until a jump reaches the handoff
inside the outer storage guard and outside all source regions. At a region
with a nonempty `Cases.late` list, protect its complete cleanup and execute
the selected late list on escaping failure. Capture a failing release as
a pending `Fault`, replacing the previous one. Propagate after the whole
inline list sequence, or after installing the new value on replacement.
This mechanism handles failures from cleanup. The source rule DROP03
still excludes a hook that fails from its own written operation.

If any reached top-level operation in a finalizer cannot complete,
emit no resumption dispatch for that guard. Otherwise restore the saved
cleanup choices before dispatch. A pending result has the type of its own result slot. It may differ from
the function result if a finalizer replaces it. Never publish to the caller
until all finalizers and releases on the successful path have completed.
If release on a return fails, finish the previous lists and run the
`(return, released)` list at the region where the error stops, before its
handler or finalizer, or after the root list on escape. Put this in a catch
around the cleanup. No such action belongs on an ordinary successful return.
If the result's own release fails, that error wins. Honor its cleared flag
at outer scopes. A constructor's unfinished receiver stays with the
constructor while its own handler can recover.

### Collection release and partial results

Trim detaches each last element before its release. A table visits live
entries in reverse insertion order, ending each key even if the value
fails. Keep the most recent `Fault` and rethrow after the remaining entries.
Free exhausted backing storage in a `finally` on destruction. A replacement
installs the new entry before releasing the displaced value. When a result is
unused, explicitly end the removed value or lookup copy. The pending stack
holds a single error across recursive actions, including environment steps.

An unpack transfers named elements, skipped groups and the tail once. End
remaining physical claims in descending position order. Set the source count
to zero before freeing its block so a transferred position never runs a hook
on default bits. For a dynamic position test the actual count even when the
element type already contains absence. A union element retains its arm tag
when widened into an optional result. Use the same conversion for pop and for
a nullable return from the table, evaluating the removing operation once.

### Stack use during exception propagation

Run cleanup in `finally` on the original unwinding path. A fallible
operation that needs a distinct failed edge starts incomplete and marks
completion only after its result has been installed. The finalizer applies
the failed edge only if the operation did not finish. Never intercept and
rethrow the same fault merely to set a selector or release a slot. This
keeps recursive unwinding proportional to the live program frames.

A jump out of a region is a normal control transfer. The completion test
for an individual operation cannot substitute for the exit selected by the
shared region rules. A close uses its own transition, including when a
child fails as it closes. A catch remains necessary to run a source
handler, convert an exception or replace an earlier error. Preserve the
rule that the last failing release wins and the remaining releases run.

A sequence advance completes either by installing the next item or by
observing exhaustion. Mark the latter complete before executing the end
edge. Its jump leaves the protected operation without installing an item.

When an in-place release can fail, select its failure exit only after a
release actually failed. A successful close must leave the enclosing
failure-only region unselected. A deferred release still needs its
selector before control transfers to the enclosing finalizer.

## Places and loans

The emitter consumes the verified place, loan and control-flow rows. Omit declarations with no emitted use. For a transient place operate on the original receiver, field or element. Preserve the selected address across later evaluations that may change its base. Evaluate every receiver, index, check and right-hand side exactly once in the specified order. A discarded binding may still evaluate, check, fail or clean up. Never discard those operations.

Declare a scoped ref or ref readonly at its defining operation where that operation dominates its uses in one legal C# scope. Respect labels, handlers, loops, readonly access, suspension and last use. Do not use a dummy owner. A retained loan uses the existing proven stable location. A byref with several incoming definitions may require a declaration before control flow. A null byref sentinel may remain only when no earlier legal initialization exists and every read is dominated by a real binding. A sentinel is never read, returned, captured or used as a place.

## Unconditional cleanup

Use the shared ordered pairs of release list and late list. A finally
region with exactly one pair executes it directly. It has no selector
and a checked operation needs no failure handler solely to select it.
Keep flag updates, enclosing selections, and the distinction between
normal and failing exits in a failure-only region. Do not move cleanup
across any handler, hook, callback or other live slot.

### Generated release checks

Run shared forms, releases, chains and trees with sequence and task
fixtures. Include constants, unions, combinations and a matrix of exits
through finalizers. Check every trace in the batch before reporting
failures. Use the same statically bound calls on the CLR and with
TSONIC_CSHARP_AOT=1 under NativeAOT. The generated tests use integer
arguments and integer, text or integer array results, including tasks.
No test entry depends on runtime method discovery.
