# 10. The shared machine interface

This chapter governs rows published by [the shared writer contract](../../../shared/design/hld/writers.md)
and the program, ownership, failure, concurrency and public contracts. Resolve each reached call with `selection.index.target(body, operation, call)`. For a MachineTarget dispatch only on its typed operation. No second table of names participates.
Use program.types.carrier(id) for both the type of a value and the
carrier of a machine call. Consult the row even for a noncarrier place
with a narrowed outgoing view. A name cannot substitute for that query.

## 1. Input and ownership

`lang:storage` supplies Block and replace, `lang:cell` supplies UnsafeCell and `lang:atomic` supplies Word. Read the closed Carrier on the type row and the operation on MachineTarget.
Shared validates shape, operand types and memory orders before publication.
Mojo rejects unsupported widths, address spaces or alignment before emission. Types, orders,
view and clone id come from the action that owns them. They occupy no actual argument.
Read operand runs with the body, verification runs with the verified body
and signature runs with the program. Match data-free actions and runtime
roles by their checked constants. A role key is for diagnostics only.

Use the supplied wrapping, exact or IEEE policy. Only an integer divisor,
shift count or float-to-integer conversion can require a numeric check.
Checked wrappers supply their own branches, including on the device.
Use the already evaluated inputs in order, once. Apply the existing slot
conversion, backing and failure route of the call. A projected result refers to
that actual slot. Keep the parent alive across any saved loan. Rebuild an
address only from retained backing and saved coordinates.

| Carrier | Mojo representation | End |
| --- | --- | --- |
| Block[T] | A unique typed allocation, UInt32 capacity, base pointer and the element's origins. The typed allocator supplies alignment. Each slot starts uninitialized. Live state belongs to the caller. Checked raw operations can keep a shadow of that state. | Free the empty allocation once. Never iterate a presumed live prefix. |
| UnsafeCell[T] | One T in place. An interior projection borrows the actual field through a mutable address. Do not promise immutable storage to Mojo across that access. | The ordinary end of T unless Open consumed it. |
| Word[T] | One aligned atomic of the exact integer width. Use one byte for Bool. | Storage only. No plain access after construction. |

The public contract permits raw pointers only where native atomic access exists.
Mojo has no typed atomic instruction for a raw pointer. Before emission,
refuse every closed Word whose element is a raw pointer. Use the resolved
element after alias expansion and generic substitution. Apply this rule
even when no operation reads the word. Tell the author to keep an index
or a number in the word. A lock or an integer cast cannot supply the
missing pointer instruction.

Word and UnsafeCell lie inline in their enclosing value. Preserve stable aligned identity while published. A library allocation containing a header and a payload is an ordinary selected type. Only its own code interprets the header.

Use typed initialization and destructive moves even for elements with no
data bytes. Logical indices, counts and obligations survive a zero stride.
No automatic destruction of a moved slot. A live element with an explicit end
follows the generated end for its concrete type, including its error path.
Carriers keep all element origins. A cell grants neither synchronization nor
permission to cross threads.

## 2. Actions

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
both kinds of part. Split keeps two destinations with their original rights.
Use ReplaceValue alone for whole-place exchange, including a narrowed
outgoing alternative.

A plain list without a language end may clear in place. With no selected
clone or language end, a native resize can copy the fill and shorten in
place. Otherwise keep the fill stable throughout growth and detach any
suffix before its first language end. Retain the available capacity on
shrink. Reserve adds room to the current length even after a prior
reservation. Preserve the checked append room and the loan on each
spread. Compare the same program on the same machine for each class of operations. The cost ceiling is 1.10 times the reference time.

| Other actions | Mojo action |
| --- | --- |
| CharCode, Code8, Code16, FromCode | Read the UInt32 scalar. Reject above 0x7f or 0xffff on narrowing. Reject surrogates and values above 0x10ffff on construction. |
| Error, NativeError | Move the message into the ordinary error. For a native error preserve the original site and payload, calling the selected host conversion and exclusive claim once where required. |
| Message | Borrow one Error and return its message as an owned String. No site input, claim or failure. |
| ReplaceValue | Exchange the entire writable place with the consumed value and return the old one without ending it. The optional narrowed view applies only to the outgoing value. Keep the two sets of origins distinct. |

Use ScalarUnit alone for dynamic char construction and scalar code reads.
FromCode names its UInt32 input. The other three name their char input.
Keep the call site on each checked conversion. A folded literal has no
call. Text construction from a code still produces a string.
ErrorAction names the closed Error type on all three instructions. For a construction, attach the original site and follow the checked edges. See [part 4](04-functions.md#11-errors) for delivery.

## 3. Driver and external evidence

Consume selection.driver by id. Start the selected zero-argument synchronous
wrapper once for an application requiring it. Otherwise enter synchronous main
directly. Library entries retain the caller's executor and never start a loop.
Both suspension overloads consume registration and install the stop
function on the frame. Read effects.needsExecutor on the called external
to pass the current executor. A driver id cannot distinguish the overloads. The selected frame body offers detached failures on the owner executor. Report an escaping process failure at entry. Use host for native conversion and claim before an offer. Reject a missing required id. Pass the
current executor exactly for a selected body or closed external needing it,
including a zero-argument call. Preserve it through callbacks and returns.
The checked Receiver input binds its callback to the receiver executor. Workers have their own executor. The package owns scheduling and
shutdown. Executor cleanup precedes thread cleanup at the true thread exit.
Process roots stay live for detached readers. The platform projects the raw
kind, numeric code or name from the retained native cause. The common package
alone constructs the nominal HostFailure and HostKind values.

Keep Unknown, None, Required and Stated distinct through native description
reading. Unknown supplies no evidence. None records an explicit absence of a
condition. Required records an obligation without prose. Stated keeps either
the minimum bound or the nonempty residual text. Never infer thread, failure,
reentry or caller executor facts from a condition.

## 4. Closed selection and instruction dispatch

Use one selection for entry, ordinary calls, callback signatures and
cleanup. Resolve each call through the demand index with its body and
operation number. Use that answer for projection, placement and emission.
Read the operands from the original body in order. A fresh job changes
the called instance without changing the operands or the verified rows.

Read needsExecutor on a body number, needsExecutorValue on the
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

The public contract admits all fifteen pairs of update and load orders.
In Mojo 1.3.0 infer dtype to the left of // and pass the order codes
explicitly on its right. std.atomic forwards both separately to cmpxchg.
Preserve the failure load and the success update independently. The
shared checker owns order admission.

Read the closed MemoryOrder fields independently. Init takes neither. Load permits Relaxed, Acquire or SeqCst. Store permits Relaxed, Release or SeqCst. Read-modify-write admits all five. Only CompareExchange has a failure order, chosen from the load set. Strengthen the native operation if necessary, preserving both guarantees. No order appears as a runtime argument. Use an aligned boolean byte or signed or unsigned 8, 16, 32 or 64 bit word. Only integers admit FetchAdd. Do not mix plain and atomic reads, including for a single-threaded client.

Mojo 1.3 has no public scalar swap. For Exchange take a relaxed load, then use strong CompareExchange with the requested success order and relaxed failure. Retry with the observed bits on mismatch. Only the successful update takes effect. Check mismatch, all fifteen order pairs, wrapping at the smallest width, publication to another thread and refusal of a pointer word before writing a module.

Inspect and a block read return addresses in the runtime. Project the referent through the ordinary read-loan rule for results represented as values. Preserve the address for a pointer loan.

Inspect allows concurrent readers and excludes writers. Access excludes every competing loan. Both results are tied to the cell until last use. Exclusive uses the change receiver. A Block read or edit retains the live, aligned slot. Check zero stride, a live hole on each side of a slide, empty ranges, one-past bounds, overlapping moves in both directions and failing End. Check generated code for a single commit and a single detach, including on the exceptional route. A raw operation is limited to the carrier and range named by the checked instruction. The author proves slot state and exclusion throughout each loan. [Part 8A](08a-dependencies.md) governs native admission.

## 5. Source and package declarations

The [shared build](../../../../docs/guide/rebuild.md)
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
declarations. Preserve ordinary returned loan coordinates, the SharedStep of a common union field and the control state of a finalizer.

Use Clone, Copy, Send and Sync in Tsonic. A move needs no trait. Mojo declarations and trait paths retain Movable, Copyable and ImplicitlyCopyable.

## 6. Block operations awaiting core admission

**Admission is open.** These are the requirements for `runtime/storage/slots.mojo`. This list grants no permission. Keep the unchecked operations blocked in [the native inventory](08a-dependencies.md#safety-inventory) until core signs each required site. The raw author maintains the initialized set and excludes conflicting loans on every exit. The native boundary proves the representation and checks the ranges before computing addresses.

| Lines | Native use | Required evidence |
| --- | --- | --- |
| 2, 12, 56 | typed allocator import and private untracked base and address result | The unique Block keeps the allocation live. No raw base escapes the implementation. Neither import nor representation admits any access by itself. |
| 22 | `unsafe_dangling` | Typed, aligned sentinel only. No allocated bytes at zero capacity or zero stride. Count logical operations on zero-sized elements without reading, writing or freeing bytes at the sentinel. |
| 28 | `unsafe_alloc` and `unsafe_origin_cast` | Nonzero count and stride, power-of-two alignment, aligned stride and product representable in native Int. Allocate T slots, retain the original allocator and confine the origin to this owner. |
| 42 | `unsafe_free` | The author leaves no live elements or loans. Free exactly once for an actual allocation using its original base. |
| 61 | `unsafe_offset` | The helper checks start ≤ capacity and count ≤ capacity − start first. Offset by elements inside the requested nonempty range with positive stride. |
| 74 | `unsafe_write` | One aligned vacant slot under a change loan. Consume the input and commit once, with no intervening exit. |
| 84 | `unsafe_mut_cast[False]` and `unsafe_origin_cast` | A live aligned slot with writers excluded. Weaken access to read and bind the result to this loan of the Block. |
| 92 | `unsafe_origin_cast` | A live aligned slot with exclusive access. The result cannot extend the change loan of this Block. |
| 102 | `unsafe_take_pointee` | One live slot under exclusive access. Leave it empty before invoking any end. No second take or implicit drop, including on failure. |
| 118 | `unsafe_write_move_from` for Transfer | Distinct allocations, both ranges checked, source live and destination vacant throughout the requested length. Each moved source becomes a hole. |
| 140 | `unsafe_write_move_from` for Slide | Both ranges checked in one Block. Skip empty and identical moves. Vacate overlapping destinations by direction. Only destination outside the source starts empty and only source outside the destination becomes empty. |

No hook, failure or allocation can interrupt either range transfer. The optional live bitmap checks the raw author's obligations without replacing them. This inventory covers no other native storage, projection or generated expression.
