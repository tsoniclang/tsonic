# Mojo platform operations

## 1. Language operations

Use the [common catalogue](../common/contracts/floor.json) and the
[common design](../common/LLD.md). For a built-in operation use its checked
language form directly. No provider function, external rule or Rust export
is necessary for an operation the compiler already supplies.

| Operation | Form | Executable case |
| --- | --- | --- |
| new, reserve, push | Empty list, `reserve(total)`, `add` with transfer | `test/storage.ts` checks count, order, a smaller reservation and the last end of each owner. |
| pop | Remove the last element by checked index. Use index zero when empty to get the ordinary failed bound. | A stored null succeeds. A subsequent empty removal fails without changing the count. |
| view | `slice(start, end)` lends the half-open range. | Read a middle range and an empty ending range. Reject reversed and long ranges. |
| replace | Exchange one checked place with a staged value. | Observe the old owner before its end and the new owner in the original place. |
| equal | Native language equality for keys | Compare equal text from different constructions, distinct normalization, integers and both truth values. |
| step | Read `position.code` and advance with `position.next()` on the original text. | `test/positions.ts` checks end, embedded zero, one four-byte scalar and a combining mark. |
| part | `text.slice(first, last)` | Check an empty suffix, a middle range, reversed bounds and a position from another text. |
| load, store | `Atomic<T>` operations | `test/sharing.ts` checks updates through two references to the same cell and the Boolean domain. |
| newMutex, lock, unlock | `new Mutex<T>`, `using` and implicit release | Check the first value, visibility after ordinary and failing exits, refusal of reentry and reacquisition. |

Each case is an ets application with a `main` and no native test driver.
Build it with the Mojo target and run its output. Check reservation in
the output too, since a source program cannot observe the capacity.
The catalogue check alone does not test the implementation.

## 2. Keys, words and shared changes

Use the same hash and key equality at insertion and lookup. Colliding
hashes still need the equality check. Exercise distinct equal strings and
unequal normalizations through the same table in `test/storage.ts`.
Keep the target's hash private. Do not introduce a second user hash.

The common scalar builder can run unchanged in Mojo. It checks
`string.fromCode` before changing its parts. Finish transfers the owner.
Check an empty finish and invalid input between valid appends. The
language atomic comparison returns the value found on both paths.
Check evaluation order, failure of the last input before any exchange,
success, mismatch, unchanged replacement and the Boolean domain in
`test/sharing.ts`. A separate load followed by a store would lose a race.

## 3. File bindings

The package pins the same `@tsonic/common` version as its caller. Read
the [operation contracts](../common/contracts/fs.json) in their declared
order. Keep `src/fs.ts` as the blocking entry. Use the Mojo standard
library's `std.os.path.exists` for `pathExists`. The native reader must
verify a nonthrowing path query for text. No failure of a different
operation is mapped to a Boolean by this rule.

For `rename` use the checked [Rust export](../host/LLD.md#2-filesystem-rename).
`tsonic_host_fs_rename_v1` returns zero on success. The generated caller
passes a nonzero status and the original source place to `src/host-status.ts`
on failure. That checked ets function returns the same private report as
`common:failure.makeReport`. The operation does not return native text.

Take the high word of the unsigned status. Bit 31 marks a missing code.
On the remaining 31 bits, values 1 through 14 mean NotFound, NotDirectory,
PermissionDenied, AlreadyExists, IsDirectory, DirectoryNotEmpty, InvalidInput,
ReadOnlyFilesystem, CrossesDevices, TooManyLinks, Busy, NameTooLong, NoSpace
and Other, respectively. All unrecognized kinds also mean Other. Convert
the low word to a signed 32-bit value only when the code is present. These
are fixed protocol numbers. Never cast an enum ordinal across the boundary.

Make one owned `HostFailure`. Call the common `failureText` before constructing
the report. Preserve the supplied place and the false initial offered bit.
Keep the same detail for the language error. Check a present zero, both
signed limits, an unknown kind, absent code, a plain error and two successive
observations in `test/host-status.ts`. No file call is needed for those cases.
