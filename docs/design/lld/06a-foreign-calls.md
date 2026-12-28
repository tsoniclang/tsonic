# 6A. Explicit Rust foreign contracts

## 1. Projection

[Part 6](06-libraries.md) reads Rustdoc and the resolved crate. Apply
this table to a Rust function or an extern "C" item with a checked
declaration. The library supplies any missing obligations in its binding
rules. Apply the same checks to every library. A symbol, path or package
never grants additional rights. A type describes representation. It
cannot by itself prove a lifetime, extent, initialization or release.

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

`libraries/forms.ts` keeps raw pointers out of implicit projection.
`libraries/overloads.ts` admits an explicit foreign input only when
its declaration and the actual Rust pointer agree. Require the exact
constness, element, access, null and lifetime facts. Keep the operation
unsafe even for an otherwise safe raw-pointer signature. Acknowledgement
never repairs a missing fact. Use the ordinary caller obligation and
ordinary typed link. Reject an incompatible rule before emitting a call.
Unimplemented combinations are unavailable with a reason.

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
