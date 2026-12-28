# 10. The shared machine interface

This chapter governs rows published by [the shared writer contract](https://github.com/tsoniclang/tsonic/blob/329b9bdb1/spec/current/lld/program/writers.md)
and parts 0, 3, 8, 9 and 26. The earlier chapters describe the old producer until
it switches. The two producers never have discretion over the same call.
Use program.types.carrier(id) for both the type of a value and the
carrier of a machine call. Consult the row even for a noncarrier place
with a narrowed outgoing view. A name cannot substitute for that query.

## Input and ownership

Use the closed Carrier on the type row and the operation on MachineTarget.
Validate shape against the shared predicates before writing a tree. Reject an
unsupported width, address space or alignment before emission. Types, orders,
view and clone id come from the row. They occupy no actual argument.
Use the already evaluated inputs in order, once. Apply the existing slot
conversion, backing and failure route of the call. A projected result refers to
that actual slot. Keep the parent alive across any saved loan. Rebuild an
address only from retained backing and saved coordinates.

| Carrier | Mojo representation | End |
| --- | --- | --- |
| Block[T] | A unique typed allocation, UInt32 capacity, base pointer and the element's origins. The typed allocator supplies alignment. Each slot starts uninitialized. Live state belongs to the caller. Checked raw operations can keep a shadow of that state. | Free the empty allocation once. Never iterate a presumed live prefix. |
| UnsafeCell[T] | One T in place. An interior projection borrows the actual field through a mutable address. Do not promise immutable storage to Mojo across that access. | The ordinary end of T unless Open consumed it. |
| Word[T] | One aligned atomic of the exact integer width. Use one byte for Bool. | Storage only. No plain access after construction. |

Part 26 §6 permits raw pointers only where native atomic access exists.
Mojo has no typed atomic instruction for a raw pointer. Before emission,
refuse every closed Word whose element is a raw pointer. Use the resolved
element after alias expansion and generic substitution. Apply this rule
even when no operation reads the word. Tell the author to keep an index
or a number in the word. A lock or an integer cast cannot supply the
missing pointer instruction.

Word and UnsafeCell lie inline in their containing struct or array element.
Neither allocates. One Arc allocation contains a header with both counts and
the content. The platform supplies Allocation[H, T] with that single layout.
Take transfers the content once while the header stays live for weak owners.
Release transfers the header and frees storage without running either end.
Library code owns the transitions, counts and ends.

Use typed initialization and destructive moves even for elements with no
data bytes. Logical indices, counts and obligations survive a zero stride.
No automatic destruction of a moved slot. A live element with an explicit end
follows the generated end for its concrete type, including its error path.
Carriers keep all element origins. A cell grants neither synchronization nor
permission to cross threads.

## Actions

| Storage | Mojo action |
| --- | --- |
| Allocate, Capacity | Check alignment, stride and representable product before allocation. Use the platform failure policy. Zero capacity is valid. Read the saved count without reading elements. |
| Put | Initialize the empty slot from the consumed argument, committing it once. |
| Read, Edit | Lend the live slot under the read or change grant. |
| Take, End | Take the slot and mark it vacant first. Return the value for Take. For End run its ordinary end after detachment, also on the failing route. |
| Transfer | Check both ranges by subtraction before moving. Move a live range between distinct allocations into empty slots in ascending order. |
| Slide | Move right from the end and left from the beginning. Only the destination outside the source must be empty. Only the source outside the destination becomes vacant. Equal positions and empty ranges do nothing. |
| Free | Consume the empty owner. Use its normal deallocator. |

Neither range move executes user code, destroys a value, allocates, copies an
element or raises between moves. Reservation allocates the replacement before
any destructive step. A raw author owns the live-set invariant on every exit.

| Interior | Mojo action |
| --- | --- |
| Enclose, Open | Move into the field or move out of the consumed cell. |
| Exclusive | Lend the field for change under the mutable receiver. |
| Access, Inspect | Lend only the field through interior storage for change or reading respectively. Exclusion is the caller's duty. |

| Atomic | Mojo action |
| --- | --- |
| Init | Initialize the word with the given value. |
| Load, Store | Atomic load or store with the selected order. |
| Exchange | Atomic exchange and return the previous value. |
| CompareExchange | Strong comparison of the expected bits, installing desired on success. Return the observed old value on either outcome. Use both selected orders. |
| FetchAdd | Integer atomic addition modulo the element width. Return the pre-add value. |

Use the shared order checks. Relaxed, Acquire, Release, AcqRel and SeqCst
map to the corresponding Mojo order or stronger synchronization. A native
primitive returning the updated sum needs one wrapping subtraction, never a
second load. Use one synchronization discipline for every access to a word.

| Collection | Mojo action |
| --- | --- |
| Len, Reserve | Read List, Array or Span length. Reserve additional room after checking the sum against UInt32. |
| Push, Insert | Check size and insert position before handoff. Move the input into the list once. |
| Append, AppendOwned | Include extra room for later individual elements. Copy a borrowed source or move an owned source in order and release the emptied backing. Use the exact initial reservation and geometric subsequent growth. |
| Pop, Remove | Return absence on empty Pop. Otherwise take the last value. Remove checks the index before taking and shifting the suffix. |
| Swap | Check both indices before mutation. For distinct positions exchange the values and their obligations in place. |
| Clear | Detach the whole prefix at once, preserving reservation. End the detached values from last to first. |
| Resize | On shrink detach the suffix before ending it in reverse. On growth use a representation copy for a null clone, otherwise call exactly the closed clone instance once per new element. Commit each successful result immediately. A failed clone leaves that prefix intact and follows the call's failure route after temporary cleanup. |
| Part, PartToChange | Lend a read or mutable Span. Defaults are zero and length. With two bounds check order before extent. Keep the existing split operation. |

For detached parts finish every remaining end after a failure. Each failing
end replaces the pending error under part 8. The last failure reaches the
selected FailedEnd route. Empty elements still count.
Carried loans follow the result slot through every move and exchange.

Use ListAction alone for sequence length and changes. A temporary loan
consumed by Len before a subscript takes no element. Use SliceAction for
both kinds of part. Split keeps two destinations. Only tables still
publish built-in count, clear and reserve. Dispatch them as table calls.
Use ReplaceValue alone for whole-place exchange, including a narrowed
outgoing alternative.

A plain list without a language end may clear in place. With no selected
clone or language end, a native resize can copy the fill and shorten in
place. Otherwise keep the fill stable throughout growth and detach any
suffix before its first language end. Retain the available capacity on
shrink. Reserve adds room to the current length even after a prior
reservation. Preserve the checked append room and the loan on each
spread. Compare old and new timings on the same source per class before
retiring the old dispatch.

| Other actions | Mojo action |
| --- | --- |
| CharCode, Code8, Code16, FromCode | Read the UInt32 scalar. Reject above 0x7f or 0xffff on narrowing. Reject surrogates and values above 0x10ffff on construction. |
| Error, NativeError | Move the message into the ordinary error. For a native error preserve the original site and payload, calling the selected host conversion and exclusive claim once where required. |
| ReplaceValue | Exchange the entire writable place with the consumed value and return the old one without ending it. The optional narrowed view applies only to the outgoing value. Keep the two sets of origins distinct. |

Use ScalarUnit alone for dynamic char construction and scalar code reads.
FromCode names its UInt32 input. The other three name their char input.
Keep the call site on each checked conversion. A folded literal has no
call. Text construction from a code still produces a string.
ErrorAction names the result type. Select the ordinary report factory
for Error at its instruction site and pass the consumed input and the
original site to the corresponding constructor for each action. Keep the
shared failure edges. Measure each change on identical input against the
previous writer and its matching producer, with the 1.10 limit below.

## Driver and external evidence

Consume selection.driver by id. Start the selected zero-argument synchronous
wrapper once for an application requiring it. Otherwise enter synchronous main
directly. Library entries retain the caller's executor and never start a loop.
Both suspension overloads consume registration and install the stop
function on the frame. Read effects.needsExecutor on the called external
to pass the current executor. A driver id cannot distinguish the overloads. Route an unhandled failure to uncaught. Use host and
claim for native failure conversion. Reject a missing required id. Pass the
current executor exactly for a selected body or closed external needing it,
including a zero-argument call. Preserve it through callbacks and returns.
Only Executor.enter binds its owned synchronous callback to the receiver
executor. Workers have their own executor. The package owns scheduling and
shutdown. Executor cleanup precedes thread cleanup at the true thread exit.
Process roots stay live for detached readers. The platform projects the raw
kind, numeric code or name from the retained native cause. The common package
alone constructs the nominal HostFailure and HostKind values.

Keep Unknown, None, Required and Stated distinct through native description
reading. Unknown supplies no evidence. None records an explicit absence of a
condition. Required records an obligation without prose. Stated keeps either
the minimum bound or the nonempty residual text. Never infer thread, failure,
reentry or caller executor facts from a condition.

## Closed selection and instruction dispatch

Use one selection for entry, ordinary calls, callback signatures and
cleanup. Read needsExecutor on a body number, needsExecutorValue on the
closed callable type, needsExecutorRequirement on the requirement id and
needsExecutorRelease on the owner type. Use the same release answer to
choose stepped cleanup and its signature. The selected driver executor
is the type of the hidden loan. The selected wrapper owns creation. Do
not create a second loop or call main again. Fresh job inputs arrive
already wrapped. A receiver input invokes its supplied body with the
receiver as executor. Use the operand index including the receiver.

Read the carrier once for each closed machine instruction. Use the
ordinary value type cache when constructing it. Slots and words have
only a native end. Use Interior.opencell(deinit self)
to move its only field without leaving a partially destroyed owner.
During stepped cleanup consume the field in place. Keep the shared
layout, selection and invocation graph on loan for the whole emission. A list of cells follows the same
element order as a list of the payloads. The selected clone is an
ordinary direct call. Its user effects and failure route apply per item.

Part 26 §6 admits all fifteen pairs of update and load orders.
In Mojo 1.3.0 infer dtype to the left of // and pass the order codes
explicitly on its right. std.atomic forwards both separately to cmpxchg.
Preserve the failure load and the success update independently. The
shared checker owns order admission.

Keep previous provider code only for classes still awaiting a paired
measurement within the 1.10 ceiling. These paths use the previous rows
and their runtime loop. They cannot select an action for a MachineTarget
or supply a second driver for a selected start.

## Retirement when the shared producer switches

The names below are under `src` unless qualified. For mixed files only the
listed special case leaves. Keep ordinary representation, release, device,
pointer and foreign-call support.

| Old owner | Successor |
| --- | --- |
| `emit/operations/map.ts`, `runtime/collections/map.mojo` | Ordinary library table, iteration, hashing and release bodies. |
| Built-in dispatch of `emit/operations/list.ts` | ListAction and SliceAction with the typed List and Span helpers. |
| `emit/values/shared.ts`, `emit/types/cell.ts` | Ordinary library fields, loans and calls over Storage, Interior and Atomic. |
| The weak-count continuation of `runtime/sharing/block.mojo`, `count.mojo`, `shared.mojo` | Library ownership counts and upgrade over Block and Word. |
| `runtime/sharing/mutex.mojo`, `futex.mojo`, `unfair.mojo` | Library synchronization over platform lock and wait functions. |
| `emit/values/unknown.ts`, `runtime/storage/unknown.mojo` | Ordinary library payloads and selected interop bindings. |
| `runtime/text/position.mojo` | Library position and cursor bodies. |
| `emit/values/pattern.ts`, `runtime/text/pattern.mojo`, `pattern_create.mojo`, `pattern_matches.mojo`, `pattern_search.mojo`, `pattern_steps.mojo`, `scripts/pattern-reader.mjs` | Constant data and ordinary pattern code. |
| Text methods of `emit/values/text.ts`, `text-range.ts`, `runtime/text/text.mojo`, `unicode.mojo` | Library text bodies and selected native primitives. ScalarUnit retains scalar conversions. |
| Checked arithmetic, index and formatting cases of `runtime/numbers/number.mojo`, `number_text.mojo` and numeric emission | Scalar instructions, library checks and conversions. |
| Discovery in `selection/driver.ts`, `emit/types/driver.ts` and `emit/adapters/executor.ts`, `background.ts`, `subscription.ts`, `runtime.ts` | Selected ids and executor facts. Keep frame plumbing. |
| `runtime/async/loop.mojo`, `events.mojo`, `epoll.mojo`, `kqueue.mojo`, `poller.mojo`, `pool.mojo` | Driver package and its selected native services. |

The cost ceiling is 1.10 times the current time for each moved class. SA
fixtures establish no performance result.

For a fresh job input, use the shared launch wrapper only when the job
needs an executor. Pass the job unchanged otherwise. The child never
inherits the parent's executor or ends thread slots between pool jobs.

For a void pool submission, the native pool accepts ownership under its
queue lock. It secures a worker before publishing the first job. On
refusal, release the lock before dropping the unaccepted input. A live
worker can still take the job if an additional worker cannot start.
The shared driver owns delivery of results and its timer. Native executor
storage contains only slots and their reverse publication order.

## Target source and native traits

Use the shared language names Clone, Copy, Send and Sync in the Tsonic
sources of the writer and in the Tsonic input of examples. Use replace
from lang:storage. The platform core binding exposes the same Copy as
the compiler. A move needs no capability bound. These changes concern
Tsonic name resolution only. Native declarations, native trait paths and
the Mojo strings printed by the writer keep the names of their Mojo
traits, including Movable, Copyable and ImplicitlyCopyable. A source
compiled by a pinned seed uses the vocabulary of that seed.

## Thread retirement

The pthread registry owns closing admission and draining thread cells.
Pair each cell with its consuming end. Keep the last failure while
popping every cell, and clear the key before handing the result back.
A dedicated job replaces its previous outcome on retirement failure
before notifying join. The initial thread applies this same precedence
before reporting. The native entry of a worker with no joiner and the
pthread destructor of a foreign thread can report only the final outcome.

## S6. Library ownership at the writer boundary

The [shared S6 ledger](../../../../tsonic/spec/current/lld/details/shared-build.md#s6-ownership-of-the-former-library-handlers)
governs these subjects throughout the writer, including the layouts,
loans, adapters, cleanup, runtime catalog and tests in earlier chapters.
Resolve each package declaration through its ordinary selected identity.
Its source determines the representation, calls and ends. An alias or
an unrelated class with the same name gets exactly the same treatment.

| Package responsibility | Remaining writer responsibility |
| --- | --- |
| Index and checked projection | Project the checked place. Keep integer subscripts and their bounds evidence. |
| Map, Set, entries, key identity, order and displaced values | Emit ordinary fields, calls, cursor bodies, loans and cleanup. Retain list and slice actions, Split and whole-place replacement. |
| Shared, Weak, guards, locks and Atomic | Emit the selected storage, interior, Word and order instructions. Preserve thread and suspension checks and the lifetime of ordinary owners. |
| Unknown and its tests | Emit the declared variants. Keep opaque external handles for native bindings. |
| Position and text receivers, conversion and parsing | Keep string values and operators, character iteration, scalar codes, interpolation with Join and its number formatting. |
| Patterns, matches and groups | Emit data and calls from the selected package. The shared compiler handles slash syntax and the configured factory. |

No private library shape, optimization by library name, release step,
runtime import, generated pattern reader or native test fixture may
supply a second implementation. Package behavior belongs to package
tests. Writer tests exercise retained instructions and ordinary source
declarations. Runtime dependencies of tasks and sequences remain until
the driver change. Application startup and the command have their own
separate contract.

The completion record shared by a dedicated worker and its sole joiner
is private task storage. Use a native ArcPointer to keep it alive until
both rights end. Access the record under its existing lock. Publish
the outcome after thread retirement and consume it once. Keep the
thread registry and executor state needed by the task runtime. Remove
the adapters that manufactured a Shared result for slot factories.
The storage package now supplies the owner and its cleanup.

Keep returned loan paths, common fields of a union and the pending
exit of a finalizer. Their internal names refer to positions, shared
fields and guards respectively. None implements a package type.

A pooled task and a dedicated thread each transfer one Outcome.
Use one native Publication with an initially empty result and one
lock. Only the worker publishes. Only its owner takes the result.
Hold the lock through each test, write or take. A mutable pointer
to the result stays inside that critical section. The pooled job and
the loop table each own one ArcPointer. The job unlocks before it
posts the ticket. An early poll returns empty and restores the claim.
Only a dedicated thread needs a condition variable. Its joiner waits
on the same lock and tests readiness again after each wake. The
worker keeps its reference until it has signalled. Closing either
side early leaves the other reference valid.
