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

## 4. Local filesystem operations

In `src/fs.ts` use ordinary imports of the pinned Mojo standard library.
Take paths as text. Resolve each path with its original spelling and
do not weaken a link operation to a copy. Capture the [I/O error
kind](https://mojolang.org/docs/std/io/error/IOError/) at the failing call.
Mojo 1.3.0 exposes no public accessor for the underlying numeric code.
Set the code to null in that case. Preserve any available kind and native
display text. An error without a specific kind is Other. Do not parse
the message, read process error state later or invent an integer.

* Open `std.io.file` handles in binary read, write or append mode. Read all
  bytes or write the whole borrowed span. A finally block consumes the
  handle with one close, including on failure. An open that fails yields
  no handle. Encode a write of text once as UTF-8.
* Read text by passing the single completed byte result and the validated
  encoding to `common:buffer.decodeBytes`.
* For `copyContents` call the selected Rust operation. Both files must be
  open before comparing their identities and truncating the target. No
  path check before a separate open can establish that they differ.
* For `makeFolder` without parents call `mkdir` once, even if the name
  exists. With parents, collect missing components using `dirname`,
  then create in ancestor order. Tolerate an intervening creation only
  for an existing directory. Return the first name actually created.
* For `makeTemporary` choose a starting offset in the six-character
  alphanumeric space. Try exclusive `mkdir` with private mode 0700.
  Only a name collision advances to another suffix. Never return an
  existing directory. Exhaustion propagates the final collision.
* Use `realpath` for canonical names, `symlink(target, path)` and
  `link(path, destination)` for links, `unlink` for files and `rmdir`
  for empty directories. Preserve a relative link target verbatim.
  Use the same checked enumeration for names alone and names with kinds.
  Neither includes the two dot entries.

Check empty files, binary zero, append, Unicode, identity by hard and
symbolic link, a missing parent, repeated creation, a file in the chain,
an occupied directory, two temporary names and an unresolved link.

## 5. Metadata and mutation through Rust

Use the [service operations](../host/LLD.md#4-file-metadata-and-mutations)
from `src/fs.ts`. Retain the common nominal identity of `DirectoryPage`.
Keep the order and widths of all inputs and outputs. Select each export
independently. The writer needs its checked transfer description before
emitting any native call. Do not project a result from a failed response.

`statOptional` shares `statNumbers`. Only a non-required lookup with typed
NotFound detail becomes null. Propagate NotDirectory, an unrelated failure
and every required failure with the same report. The normal case returns
the metadata unchanged. Keep the same host detail on rethrow.

Use `common:text/builder` for scalar assembly and `std.time.monotonic` for
`now` in `src/clock.ts`. Convert the nanosecond count to its unsigned
64-bit representation once. Use the same clock origin for all deadlines.
Never use a calendar timestamp to measure a wait.

## 6. Shared tree traversal and complete file results

The shared client supplies the operations to `common:fs/tree`. Keep all
policy, traversal and conversion to a CopyEntry there. Provide a single
`int64[8]` observation in the order specified by the [shared layout](../common/LLD.md#file-delivery-and-stat-layout).
Keep both device and inode bits intact. Do not convert either identity through
a floating-point value. Keep the same result type on the optional path.
The client handles all task forms through its common worker submission.

Use the [service result rules](../host/LLD.md#5-complete-results).
Reject incomplete bytes, lengths beyond the remaining bytes, invalid
kind bytes and invalid UTF-8 before handing out a page. In
`src/file-results.ts` read every little-endian length before moving
the cursor. Do not narrow until a comparison with the remaining length
proves it fits. Build names and kinds from the same entry. Transfer
the two lists once to `common:fs/types.DirectoryPage`. For a stored
link the entire payload is its text. Never normalize or add a zero.
Keep task submission above the blocking provider in the shared client.

In `test/file-results.ts` exercise two entries in order, a multibyte
name, an empty page, a short header, a name longer than the payload,
a length that does not fit a list, an unknown kind byte and malformed
text. Perform the status check before selecting either result reader.

## 7. Exact observations and transfers

The file name used in another operation must be the one the directory
returned. A native list of already converted strings does not establish
that invalid input bytes were rejected. Use `directoryPage` once for
`listFolder`. Transfer the names via `takeNames`. The page releases the
unused kinds. Do not decode a name with replacement characters, issue a
second listing or silently skip an unrepresentable entry.

In the floor cases distinguish absence from every expected value. Read
a position code or map entry once. Fail on absence before comparing the
present number. Check absence at the end position separately. Rethrow
an unexpected failure by transferring the same error, including any
detail and place. Neither a second lookup nor a copied error is needed.

## 8. Exact times

`changeTimes` in `src/fs.ts` lends one path, the validated `int64[4]`
and the final-link choice to the [time service](../host/LLD.md#6-single-directory-creation-file-links-and-exact-times).
Keep seconds and nanoseconds separate. Preserve the two current-time
requests through the boundary so the Rust supplier takes a single sample.
Propagate failure, including a refused operation on the final link.

## 9. Process, system and operating system

Use the [process](../common/contracts/process.json), [system](../common/contracts/system/context.json)
and [operating system](../common/contracts/os.json) contracts. The bindings
in this section need the same pinned signature, source and separate
safety checks as file operations. No thread or input permission follows
from an import.

### Native queries and changes

* In `src/process.ts` call `std.os.abort` for immediate termination,
  `std.os.chdir` for a change of directory and `std.os.env` for changes
  of environment on the program thread. Reject embedded zeros, empty
  keys and equals in a key before a native call. A false result of set
  or unset is a failure. Set replaces even an empty value.
* In `src/system/context.ts` read the variable once with `getenv`. A
  single zero as the default distinguishes missing from empty. The
  default is an ordinary Mojo String returned without passing it to C.
  No environment value can contain a zero. Check the same key rule.
  Worker identity and transfer of a channel belong to the executor.
* Copy `std.sys.arg.argv` elements into the owned result in original
  order. Preserve argument zero, empty arguments and non-ASCII text.
  No native span escapes. For `monotonicTime` read the same signed
  nanosecond observation as `src/clock.ts`. Convert to unsigned only for
  the floor clock. Never use that observation as a process birth time.
* `src/system/host.ts` reads `CompilationTarget.is_linux` for the target
  of compilation. `src/os.ts` uses the supported Linux or Darwin system
  name and x86-64 or ARM64 architecture. These are target facts. The
  running kernel's machine name requires its own query. Read logical
  processors with `num_logical_cores`. Do not invent a processor count.
* Resolve real user ids with `getuid` and user records with `getpwuid`
  or `getpwnam`. Project only name, ids, login shell and home from one
  owned observation. A lookup failure propagates. `accountFolder` is
  the account data, independent of the HOME override handled by the
  client. Effective identity, group lookup and credential changes need
  distinct platform operations.

### Children and remaining services

In `src/child_process/system.ts` an owned preparation retains validated
arguments, executable, optional working folder and an optional complete
environment. Keep an empty environment different from inheritance.
Validate with `common:process/arguments` before retaining a sequence.
Keep the three stream choices and detached flag independent. The
caller may configure a plan through another reference to its identity.
Use a single shared, locally synchronized owner. Never hold a guard
over a wait or a call to another executor.

The [common child state](../common/LLD.md#child-process-collection) owns
status, pipe ownership, limits, timeout policy and collection. A platform
owner gives it one real child and one ChildIO. No command string can
preserve an argument vector, environment and pipe ownership. Leave
launch, wait, signal and stream operations open until the checked
supplier supports these together. No shell conversion or dummy handle.

Use the common controller calculation for process memory. Leave the
result open without address-space and physical bounds. Keep missing
host queries, credentials, process resources, streams, program exit
state, worker state, terminal dimensions, signal and error tables open
until the corresponding provider exists. Do not supply dummy values.
Check argument order, present empty and absent variables, retained
account fields, forbidden key bytes, missing users and the shared
child cases with the completed group.
