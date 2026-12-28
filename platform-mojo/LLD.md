# Mojo platform operations

## 1. Language operations

Use the [common catalogue](../common/contracts/floor.json). A built-in
operation is already available to every ets program. Its checks belong
in the shared suite. Do not add a target supplier or duplicate case.

## 2. Shared operations

The shared code owns text building, key equality, hashing policy, file
traversal, path validation, encoding and decoding. The private provider
depends on the same version of `@tsonic/common` as its caller.

## 3. File services

`src/fs.ts` exposes the required native services of [the private Rust
package](../host/LLD.md). Resolve each checked signature independently.
Keep one ordinary provider at the platform boundary. The Rust side owns
the implementation. Do not retry, interpret messages or turn an error
into an absent value here. The shared client alone chooses where
NotFound means absence.

The generated caller checks the unsigned status first, then calls the
common service decoder with a nonzero status and the original source
place. Both service consumers use one definition for the numbers,
missing-code flag and construction of the host failure. A success
admits only a result of the [declared shape](../host/LLD.md#5-complete-results).
The common decoder owns byte validation. No target-specific copy of
either wire format or its cases belongs here.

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
  handle with one close, including on failure. A failed open yields none.
  Keep a whole operation only while the platform offers it directly.
* For `copyContents` use the Rust supplier. Compare identities of the
  two opened files before truncation. Use the same handles for copying.
* Use one exclusive `mkdir`. The public client handles parents, random
  suffixes, mode selection and collisions. The primitive takes a path
  and the requested mode. The exact common creation signature is open.
* Use `realpath` for canonical names, `symlink` and `link` for links,
  `unlink` for files and `rmdir` for empty directories. Leave non-native
  combinations of operations and permissions to the shared client.

## 5. Metadata and clock

Preserve the exact order and widths of the native metadata. Return
the full observation. Never obtain a second one for a projected field.
In `src/clock.ts` use `std.time.monotonic` in nanoseconds for all deadlines.

## 6. Directory pages

Use a single checked listing. The shared client takes names from that
page when it does not need kinds. Never return text containing a
substitution for an invalid name. It may identify a different file.

## 7. Checks

Run the common file and builtin cases on this target. Include failed
open and close, invalid names, a missing file, links, identity through
a link, millisecond and negative timestamps and repeated inspection of
the same host error. No parallel target case is necessary.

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
  of environment on the program thread. The shared client validates
  keys and values before the native call. A false result of set or unset
  is a failure. Set replaces even an empty value.
* In `src/system/context.ts` read the variable once with `getenv`. A
  single zero as the Mojo default distinguishes missing from empty. The
  default is returned as a String without passing it to C. No native
  environment value can contain a zero. Keep this API detail here.
* Convert `std.sys.arg.argv` elements from the native static span into
  owned strings in original order. Keep argument zero, empty arguments
  and non-ASCII text. No native span escapes. The floor clock is the one
  nanosecond observation. Shared code owns the other views of time.
* `src/system/host.ts` reads `CompilationTarget.is_linux` for the target
  of compilation. `src/os.ts` reads the architecture of the supported
  64-bit x86 or ARM target and the logical processor count from
  `num_logical_cores`. The running kernel's machine name requires its
  own query. Shared code owns system names and tables.
* Resolve user records with `std.pwd.getpwuid` or `getpwnam`. Project
  name, ids, login shell and home from one owned native observation.
  Keep account selection, defaults and individual field requests in the
  common client. Effective identity and group queries need independent
  native support. Wait for the common shape before supplying a record.

### Services still open

The common client owns the prepared child, validation, arguments,
environment and stream choices. The [common child state](../common/LLD.md#child-process-collection)
owns status, pipe ownership, limits, timeout policy and collection.
Leave launch, wait, signal and stream operations open until a checked
supplier supports them together. No shell conversion or dummy handle.

Leave platform queries for memory bounds, credentials, process resources,
streams, terminal dimensions and worker identity open until the
corresponding provider exists. Keep policies and state in common.
Check argument order, present empty and absent variables, retained
account fields, forbidden key bytes, missing users and the shared
child cases with the completed group.

## 10. Provider boundary

Keep the platform operations that need a native call in this package.
Transfer canonical status and directory decoding, fixed formats,
file combinations and language cases to their shared owners. Keep
an explicit declaration when the private service requires a concrete
checked function as export or when the operation adapts a native type.
The host selection must still cover every active consumer on either
platform. Check the export set in the host test.
