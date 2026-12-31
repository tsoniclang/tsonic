# 6A. Explicit Rust foreign contracts

## 1. Projection

[Part 6](06-libraries.md) reads Rustdoc and the resolved crate. Apply
this table to a Rust function or an extern "C" item with a checked
declaration. For Rust raw inputs the author acknowledges the residual
obligations with unsafe around the call. No additional proof file is
required. The reader supplies the typed direction, access and scope. Apply the same checks to every library. A symbol, path or package
never grants additional rights. A type establishes representation. The caller must guarantee the native
extent, initialization, lifetime and release conditions of the operation.

| Rust item | Tsonic form and required facts | Refusal |
| --- | --- | --- |
| Fixed integer or float, bool | Exact scalar width. Check conversions for usize and isize. A C integer flag stays an integer. | Unknown ABI, truncation, invalid boolean representation. |
| Read pointer | Read loan of one initialized T or Slice<T>. State the accessible range, alignment, initialization, origin and retention. | No bound, conflicting writes or retained temporary. |
| Write pointer | mut<T> or mut<Slice<T>> of already valid storage. State the writable range, written part on each exit and retention. | Shared access, unproved initialization or a write outside the supplied range. |
| Read and write pointer | Exclusive loan of initialized data with both read and write facts. | A weaker mode or overlapping access. |
| Null | A nullable alternative only when permitted. Distinguish null and a valid empty range. | Null where required, or loss of the distinction. |
| Buffer and count | State count input, unit, maximum, initialized extent and whether a null empty buffer is allowed. Byte views for c_void. | Overflow, excessive length, invalid alignment or any unproved extent. |
| Record by value | Closed native type with exact ABI, layout and ownership. | Reordered fields, incompatible representation or unproved bit validity. |
| Record by pointer | One checked record loan, with the read and write facts above. | Treating a record as bytes without representation proof. |
| Output argument | Preserve the mutable result on the specified exits. Observe only the initialized prefix. | Exposure of unwritten bytes or untracked outputs. |
| Terminated text | Construct std::ffi::CString after rejecting interior zero. Borrow its CStr through the last call. State encoding, termination and retention. | Unterminated input, invalid encoding or an escaping temporary. |
| Borrowed pointer result | Optional loan with declared origin, length, validity and null convention. Copy a view into scratch storage before leaving its scope. | Missing origin, an unbounded scan or a longer lifetime. |
| Owned pointer result | One owner with matching checked release and failure convention. Transfer only on the stated exit. | Unknown allocator or release, duplicated ownership or missing cleanup. |
| Constant or static | Use the selected constant or borrow the declared stable immutable static. Require the exact type. | Mutable or thread-local storage without an access protocol. |
| C variadic call | A separately checked closed call shape per use with C promotions and the selected trailing types. | Unresolved variadic arguments or no exact C ABI. |
| Callback | Checked function, context, calling convention, threading, invocation, retention and quiescence facts of part 6. | Unproved retention, arbitrary capturing C callback or unwind across C. |
| System error | Observe std::io::Error::last_os_error immediately on the specified failing return. Throw the native error with the normal io result conversion. | Inferred failure sentinel, intervening cleanup or discarded kind or code. |

## 2. Writer

`reader/forms.ts` projects a raw input to one initialized record
or to a slice of initialized elements. Use the selected primitive type
through aliases. Use bytes for c_void. For a const c_char accept the
standard CString by a read loan. Require exclusive access for a mutable
pointer. In `reader/overloads.ts` publish the ordinary unsafe caller
condition, the call-only escape fact and the exact input conversion.
The author guarantees no retention, the correct length and units for
all counts, permitted effects, initialized values on return and the
native operation's other conditions. Never infer a count slot from
names or proximity. Check a declared byteCount in addition. A safe
Rust function that takes an address still needs source acknowledgement.
Omit unsupported cases with reasons, especially unbound raw results.

`src/emit/adapters/conversion.ts` and `src/printer/code.ts` use the
reference directly at a record parameter, as_ptr or as_mut_ptr on
a slice, and the matching raw pointer cast for a byte representation.
Keep the fat slice and any CString alive through the native call.
`src/printer/foreign.ts` keeps the single acknowledged call boundary.
`test/architecture/access.mjs` permits only the admitted raw cast
expressions in the explicit pointer printer of part 6B. Other pointer
spellings there still fail.

For a free function taking a raw pointer to a native record,
`reader/shapes.ts` offers both a single record and a contiguous
slice of records. Each eligible input chooses independently. Use
distinct declaration ids by the positions taking ranges. All retain
the exact native path. The ordinary overload check selects by input
type. `reader/forms.ts` preserves the element and mutability for
each choice. A mutable slice permits writing its contents. A mutable
record permits replacing the record. A lent list of owner wrappers
becomes a shared slice of payloads only through `Native::slice` of
section 6. Keep the original caller
premise on every form. Test a record and an array of that record
under the same import, multiple positions, a read slice and a
mutable slice with an explicit count.

In the adapter, form a pointer from the selected reference or slice at
the call. Use its own provenance. Preserve the loan over the call and
the processing of any result borrowed from it. Keep the allocation live
and stationary. The exclusive form alone permits a mutable pointer.
Check the length in the stated units before the call. Never materialize
a pointer as an integer. Empty does not imply null. No fallback by name.
Keep the operation behind the isolated acknowledged foreign boundary.

## 3. Checks

Use unrelated names and a second package. Exercise both access modes,
zero and nonzero lengths, one record, a failing partial output and a
negative return that is also a valid result. Check pointer identity and
unchanged storage outside the loan. Reject omitted, inconsistent or
retained inputs, invalid counts, raw results without origins, mutable
statics, missing release, a callback outliving its context, unchecked
variadic calls, an interior zero and a caller without acknowledgement.
Check that cleanup changing errno cannot replace the captured error.

## 4. Throwing a native error

`reader/standard.ts` checks the defining core identity of the
standard I/O error and `reader/shapes.ts` marks that class head with
nativeError. Neither a renamed import nor a lookalike changes that fact.
The checked throw consumes the owned native error. In `emit/operations/machine` select ErrorAction.NativeError. Pass the original native value and site to the same host conversion as for a fallible call. Finish conversion once before cleanup. Use the checked throw exit. Check renamed errors, unmarked lookalikes,
missing acknowledgement, a real clock read and a failed system call.

## 5. Promoted integer arguments and character buffers

For a free C variadic function the reader may publish closed forms with
only the fixed parameters, one or two extra promoted C ints, or one
trailing writable address on either supported system. Each promoted
integer is an independent int32 argument in source order. The address form takes an exclusive loan of a single initialized
Plain value with an inferred element parameter. Convert the loan directly
to a typed mutable pointer. Keep every write on success and failure.
The element parameter selects the source and Rust storage type. Never
apply it as a generic argument to a variadic Rust symbol. Use distinct
declaration ids and the same native symbol. `reader/shapes.ts`
combines the argument list with the selected record ranges.
`reader/overloads.ts` verifies the C ABI and carries the same safety
requirement on every form. The caller must supply the exact number
and promoted types required by the operation. Other trailing argument
lists have no matching signature. Do not infer them from constants or
add an argument for a missing one. Exercise the closed forms through the
ordinary call adapter, including failure and a missing acknowledgement.
For the two integer form check the native call with a fixed long before
the two ints. Keep both values, including a literal zero. No packed
array, inferred address or conversion to the width of the fixed input.

For a mutable c_char range, `reader/forms.ts` projects initialized
uint8 storage. Its alignment and width agree on both supported targets.
Use the existing byte pointer conversion at the call. A typed pointer
stored in a field or returned from a call retains its native signedness.

## 6. The object of a native loan

The transparent Native storage owns a foreign resource and supplies its
guarded end. Borrow the underlying Rust object. Use its actual type for
the referent of both a direct loan and a saved selection. Project field
zero once when an owned resource first lends that object. Reborrowing an
already selected object uses it directly. This changes neither the time
of acquisition nor the extent of a loan.
A final target step selects the object already lent. For an owned
resource, project zero as a place inside the borrow, including when
its storage is guarded. Check a second loan through a parameter and
an owner selected in both branches of a conditional.

A native function can read a list of foreign owners, as in
`leases(values: &[Lease])`. The list holds `Native<Lease>`, so the
writer passes `tsonic_runtime::Native::slice(rows)`, for a slice, a list
and an array alike. `Native<T>` is transparent over T, so both slices
have the same address, length, stride and lifetime. The function gives a
shared slice only. An exclusive slice would permit a replacement that
skips the guarded end, and a Vec would hand over the owners. Both stay
refused. Nothing is copied and no list is allocated.

A function returning a reference can name an unsized object, as in
PathBuf.as_path returning a Path, or return the very mutable object it
received, as in DirBuilder.mode. Preserve reference metadata and the
checked origin. Neither result acquires ownership. Do not construct a
Native value around a loan or cast the returned address to a different
type. Check both cases through the ordinary reader and writer, including
a second use of the original owner after the loan ends.

## 7. Raw addresses and checked alternatives

Use the source Pointer declaration with the role pointer.Pointer from
parts 11 and 14. Collect common:pointers through the target plan. Refer to
the role once in each described module which uses it, with a private local
name. Do not create a foreign class for the same type.

For a raw pointer to a known Plain element offer the combinations of
admitted loans and direct Pointer inputs. In the reader, enumerate choices
by argument position. Include the existing record range and promoted
integer alternatives in the same traversal. Give each choice its own
identity and the same Rust symbol. Preserve every other argument and the
call's obligations. Never take away a checked count or a required loan.
Read a direct address without escape. A write through it does not assign
the pointer. Pass the original address with the declared direction. Never
read the pointee to build a temporary.

Read native pointer fields and results as optional pointers unless
non-null is guaranteed. Keep zero as absence. Convert a native pointer
with NonNull::new and recover its address only at the declared boundary.
A C void address uses byte storage. Preserve the actual character element
of a character address. A mutable output pointer to pointer takes an
initialized mutable optional pointer. Use the null niche of NonNull and
the native layout of the pointer slot. Both exits observe the actual
writes. No address cast or copy confers permission to write through a
const pointer, extend a lifetime or change an allocation.

Check distinct overloads, independent choices at multiple positions,
a record address with larger backing storage, an absent return and
success and failure of an output. Check that a missing role is diagnosed.

In reader/signatures.ts keep the source type, conversion and required
declarations together. In reader/addresses.ts derive Plain storage
from the complete public record and its Copy implementation. A raw address
field has pointer storage. Following its pointee to classify the record
would loop on a linked list. Check the pointee separately when exposing
that field. In reader/forms.ts use the same element decision for the
loan, raw address, result and field. In reader/shapes.ts enumerate
choices once. In reader/overloads.ts carry the conversion and its
effects. A direct pointer input never claims to replace its own slot.

A native file offers a single binding for the Rust function. Keep its
offered address forms with that binding, including through a public
forward. In command/links.ts select the row for the closed inputs.
Use the checked Pointer role for an address and the slice type for a
range. Require the same element and preserve the native direction and
safety premise. Refuse an unavailable combination at the declaration.
An ordinary import keeps the row already selected by overload resolution.

In command/target.ts request common:pointers and in command/describe.ts
introduce its runtime role only for modules which use that form. Carry
the field conversion through the same class link as its Rust name. Use
the storage conversion at the native field boundary in emit/values and
emit/operations and at a call boundary in emit/adapters. A raw field
remains a place up to a write. Its value, including absence, is converted
once at the read or write. Keep these conversions in printer/runtime.ts.

A projection used as a value converts at the projection, in
emit/values/storage.ts, so a test for absence, a copy and an argument
all see the source type. The selected place of a store or an update
stays the native field, and the store converts the finished value. The
converted value is a scalar. It needs no copy and no home of its own.
An error object of the native library, such as `std::io::Error`, is an
owned native resource. Hand its content to `Failure::from_io`.

### Pointer-sized record fields

On both admitted targets usize and isize have 64 bits. They count as
Plain integer storage inside a record, including through a target type
alias. This is a property of the element layout. It does not turn a
pointer to that record into a pointer to its first field.

Keep the width conversion of a native scalar on its field mapping.
In reader/addresses.ts check record storage with the same primitive
and alias resolution as in reader/forms.ts. In reader/shapes.ts
retain the conversion of the field. In selection/structs.ts require the
matching uint64 or int64. Convert the read to that width and the write
back to the native width at the field, preserving the selected place and
the evaluation order. Use the ordinary Rust casts in emit/values and
emit/operations. No conversion for a direct field. Never lend a temporary
as the mutable place. Check both signs, an opposite-sign mapping and a
record of a raw pointer and a length reached through another record.

## 8. Incompatible callback errors

Omit a callback returning a native I/O error where the caller supplies
a Tsonic failure. There is no general conversion preserving both
errors. In particular a mutable closure callable repeatedly on another
thread cannot use the single ownership transfer of the external contract.

The Unix process setup hook belongs to the separately approved
platform operation. Do not recognize process functions by name or
translate closure bodies into post-fork code. Check the omission for
the native hook in test/reader/libraries.test.mjs.

## 9. A single owned callback with an ordinary result

For the single foreign call of the external contract read a zero-input
Rust FnOnce with an ordinary owned result, Send and an explicit static
lifetime. The result may be a type parameter. Preserve its bounds and
its position in the result of the native operation. If the returned
owner carries that parameter, publish the callback input as its source.
A type argument must be a value type. The operation can
still fail, independently of its callback. Keep the original receiver,
argument order and native error handling. Do not assume success for an
arbitrary Tsonic function type.

In reader/forms.ts and reader/overloads.ts distinguish this leaf
from a callback returning a Tsonic failure. Publish one owned transfer,
native acceptance, foreign use during or after entry and no repetition
or overlap. Keep the native Send and lifetime evidence for the closure.
Use the existing shared checks for a call on another thread. A retained
or borrowed function with different obligations needs its own evidence.

In selection/once.ts use the resolved input conversion and the reached
call, never a function name. Require a direct, uniquely filled closure
temporary passed by ownership. Require a synchronous body with a
nonfailing exit in shared selection, including its exit work. Require
a direct result representation. For this form no capture may need
an end, a loan or a transfer through an erased handle. Each capture
must be an owned scalar copy in a moving arrow. Read the value directly
from the shared reference to that record. An absent proof is RUST_LINK
at the call.
Do not discard errors, introduce a panic or move a task or a handle
to satisfy this bound.

Select this form by closure body and local slot before type emission
in project/emission.ts and layout/environment.ts. It has no effect
on unrelated values with the same arrow type. Use the ordinary typed
capture record and the reference input of part 4. In emit/routine.ts
leave the concrete closure type to Rust. In emit/expressions/expression.ts
and printer/code.ts move the completed record once into a Rust closure
at its original evaluation point. Call the selected body directly.
Use an ordinary `impl FnOnce() -> R + Send + 'static` input in
emit/adapters/foreign.ts and printer/types.ts and pass it through.
There is no allocation, lock, raw address or generated native code
for the transfer itself. Use tree/type.ts to mark this call form.

Check the installed standard thread builder with the descriptor number
captured from an abandoned child. Check a call with no captures, a
plain return and a body with a failing exit. Check the thread and
lifetime facts in test/reader/libraries.test.mjs and the generated
closure and refusal in test/command/host-graph.test.mjs. The child
owner decides what to do on failure to start the thread.

## 10. An absent address as an argument

For each input for which §7 offers a direct Pointer<T>, also offer
Pointer<T> | null. Select each position independently. Retain the
non-null form, every loan, the exact native element and the direction.
A null input supplies no storage. Only the caller can establish that
the native operation permits it under the given conditions. Preserve
the safety premise, counts and other obligations for each alternative.

Use one choice per raw input row in reader/addresses.ts and enumerate
the combinations in reader/shapes.ts. For an explicit binding, a
two-arm union with exactly one absent arm and a checked Pointer payload
selects the nullable input. An output slot retains its own conversion.
The suffix for absence is
#nullable. followed by the position. In reader/forms.ts use the
optional address representation of a field of the same type. In
reader/overloads.ts publish the same read of the address without
escape or assignment to its slot as for a non-null pointer. Leave an
output pointer to pointer as a loan of an initialized optional slot.

Use the existing reverse field conversion in emit/adapters/conversion.ts
and printer/runtime.ts. Pass a present address directly and pass the
native const or mutable null pointer for absence. Do not inspect the
pointee or create a temporary allocation. Check all three input forms
and their effects in test/reader/libraries.test.mjs. Check the
installed time query without output storage in
test/command/host-graph.test.mjs and mixed choices on the Darwin reader.

## Stored consuming workers

Use [part 5 §16](05-tasks-and-threads.md#16-consuming-calls-threads-and-pooled-jobs)
for a zero-argument consuming Send job with a fresh executor contract.
The ordinary-result proof of §9 is insufficient here. A stored job can
fail, own captures with ends and arrive through a field. Require the
native callback to accept the failure as Result<(), Failure>. Keep
the ordinary FnOnce conversion for callbacks without the Send and
static evidence. Check the closed input, its ownership, the single
foreign call, the native result and the selected invocation and end
before emission. The selected wrapper owns any fresh executor.

In emit/adapters/foreign keep the checked callable type at the entry
and demand its invocation. Record the handoff on the foreign call.
In printer/code place the job in one Arc of a Mutex of an Option.
Move one reference into the Rust closure. Take the job under the lock
and release the lock before calling it or ending it. A rejected native
call takes the original job instead and runs its end before returning
the failure. A failing end replaces the earlier failure. The success
path never inspects the slot. The worker may already have taken it.

Check a job extracted from a record, early completion before return,
a rejected job with a failing end and preservation of a worker failure.
Check that a missing bound cannot supply this transfer.

## Retained consuming callbacks on the owner

A Box of one static dyn FnOnce returning Result<(), Failure> owns
a single local invocation. Resolve the canonical trait and failure
type, the empty argument list and the object lifetime. A borrowed
object, another bound or another result needs separate evidence.
Share one predicate in reader/lifetimes between Loans and Forms.
Check the defining paths of Box, FnOnce, Result and the runtime Failure.
Require exactly one trait with no added binder, zero inputs and unit as
the success value. At this owned Box only, the null object lifetime
has the Rust static default. Also accept explicit static.
Require a checked owned consuming input, no foreign or overlapping
use and no inherited executor at the invocation or the end.

The checked program gives a job its own launch where the job needs an
executor and the native input has no caller to supply one. So every value
that arrives at such an input needs a caller neither at its call nor at its
end. In selection/once record the function type of the input in
layout/environment. Do not search the suppliers of the input again.

Another value of the same function type can still need a caller. Keep the
normal indirect call signature of the arrow. Its independent variant takes a
single decision, invoke or end, and owns the closed environment. Emit that
variant for each body of the arrow that needs no caller at its call or at the
end of its captures. End its actual captures without an executor. Only the
native input extracts it. Other values continue to take the caller.

Use the same typed invocation and explicit end as for a worker.
Here the caller transfers the box at entry. Its environment holds
the job in one Cell<Option<Job>> under the ordinary native Owned
guard. Take it before invoking. If Rust drops the box unused, the
guard ends the still present job. A successful take leaves no job
to release a second time. The receiver owns the result of the
retirement callback, including an error. Check a Rust alias of the
boxed trait, invocation and discard, and a callback that fails.

### Native path spelling and value inputs

Keep the resolved path unchanged for matching. When building a Rust path, write each keyword identifier in raw form,
including a module or member inside a qualified trait call. Preserve path roots and the syntax of the qualification.
For example, `platform_rust::loop::Reservation` names `platform_rust::r#loop::Reservation` in Rust. A selected path
using the allocation crate also requires `extern crate alloc` in the crate root, including for a type alias alone.

The input conversion relates two conventions. The adapter may receive a borrowed representation of a Copy value,
even when the selected Rust parameter takes that value by value. In that case use the ordinary copy read. For
example, a borrowed pointer passed to a native by-value pointer parameter must pass `*input`. Keep a real Rust
reference parameter borrowed. Never take an owner out of a shared reference.
A native generic owner stores a closed interface as a box. A returned shared loan to that slot
projects the borrowed interface with `as_ref` and retains the native result lifetime. It neither
moves the box nor lends the address of a temporary.
If a shared result loan is specialized to a bitwise scalar read, dereference it once at the
adapter. Require a bitwise representation and a by-value read before doing so.
For a Rust `'static` type bound check the closed representation. A stored runtime task owns
its execution. Check its actual type arguments, stored references and selected captures.
A scoped producer with a borrowed environment remains local.

### Worker selection

The Rust signature supplies evidence about call count, result, Send and lifetime. A matching signature alone never
selects a worker. In command/links project the conversion from the actual checked input's contract. A worker
requires a retained single foreign invocation with its own fresh executor. Selection uses the same rule for
explicit links. A sendable local retirement action stays local even if its shape agrees with a worker.
