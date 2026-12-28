# Private Rust services for Mojo and C#

## 1. Resolution

Build `@tsonic/platform-host` for Rust. Its private prefix is `host:`.
The service source calls the matching `platform:` operation. Pin
`@tsonic/platform-rust` at the same version. Rust resolves that dependency
in the service build. The Mojo build resolves `platform:` to
`@tsonic/platform-mojo`. It consumes the checked export of the service.
It never loads the Rust provider as Mojo source.

Use the [common operations](../common/LLD.md#file-operations-through-private-providers)
and [their signatures](../common/contracts/fs.json). The service passes its
inputs once in order and propagates the operation's result or failure.
No host package supplies public names, caller policy or alternate rules
for a failed operation. Only an approved, reached service has an export.
A matching name alone cannot authorize another operation.

## 2. Filesystem rename

`src/fs.ts` exports `rename(source: string, target: string): void`.
Use `platform:fs.rename`. Its checked Rust binding performs one filesystem
operation. Keep the two immutable strings live through return. Neither
address may escape. Do not mutate either input. The operation is blocking,
has no callbacks and needs no state attached to a particular thread.

The two compilers own the native call. The Rust export describes its fixed
name and the two ordered UTF-8 ranges. Each range is a read-only byte address
and a 64-bit byte count. Empty text must require no byte access. The caller
owns both ranges. The callee must neither release nor keep either range.
Read only the given bytes. Never scan for a terminator. A zero byte cannot
truncate the name and cause a different file to be renamed.

Return one unsigned 64-bit status. Zero alone is success. On failure the
upper word carries the kind with a flag for an absent native code. The lower
word preserves the bits of the original signed code when present. The
generated Rust export catches panic before return. No failure can unwind
into Mojo. Rename has no output storage. No result can be read on failure.
Form the common error from the returned detail without retrying the call or
interpreting its display text.

Check the actual service and provider sources together under the shared
checker. Check the native description, selected symbol and both compiler
outputs separately. Exercise the [common filesystem cases](../test/contracts/node/rename.ts)
and cross-filesystem failure. Verify the contents and names after success
and failure. A project without this request must not link the service.

## 3. Export identity

The export is `tsonic_host_fs_rename_v1`. The consumer documents the
[status numbers](../platform-mojo/LLD.md#3-file-bindings). Return Other
without a code if a panic is caught or the failure has no host detail.
Build the archive from the checked service and its Rust provider for the
same platform and architecture as the Mojo application. Link the selected
archive by its absolute path. A build that cannot find its checked export
must diagnose the missing service.

## 4. File metadata and mutations

Use the same checked Rust supplier for each of the following operations.
The service package depends on the exact `@tsonic/common` of the provider.
The logical calls are ordinary ets. The native entry for each operation
requires its own approved description, including its result transfer.
No operation inherits the approval of the rename export.

| Operation in `src/fs.ts` | Contract carried unchanged from `platform:fs` |
| --- | --- |
| statNumbers | Preserve the final-link flag and the eight signed 64-bit numbers in order. |
| directoryPage | Return one owned common page with matching entries and kind bytes. |
| readLink | Return the stored target verbatim. |
| removeEntry | Keep force and recursive distinct. Force suppresses missing only. |
| truncateFile | Keep the signed 64-bit length. |
| changeMode | Set the supplied permission bits. |
| changeOwner | Preserve the two signed ids and final-link flag. |
| changeTimes | Pass the four signed words of §6 and the final-link flag. |
| copyContents | Compare the opened files before truncation. Keep the same target handle through the write. |

On failure publish no result. Do not transfer a native string or vector
layout as the result of a call. A missing transfer description is a
missing export. Rust owns the implementation and the error classification.
A checked service source is distinct from a linked native entry.

## 5. Complete results

Keep the same status convention for each approved export. The caller
provides an exclusive initialized result range, disjoint from each input.
An error gives no permission to inspect the range. Check the exact size
before writing. For a fixed result return the numbers directly there.
The metadata observation includes device, inode and access time in
addition to mode, size and modification time.

The operation for a link or directory runs once to completion. Keep the
finished bytes in Rust under a generation-checked token. Return that
token and the exact length in the caller's range. A directory entry is
one little-endian unsigned 64-bit name byte count, one kind byte and
the name bytes in UTF-8. Concatenate complete entries in observation order.
A link has only its UTF-8 bytes. There is no padding or trailing zero.

On success the caller owns one retrieval. Take validates the token and
an exclusive range of exactly that length. Copy once and retire the token.
Release a token if the caller gives up before transfer. Reject stale
uses and exhausted generations. Do not keep a pointer after the call,
expose partial results, run the original operation twice or call a
consumer through a function pointer. No direct allocation transfer.

## 6. Single directory creation, file links and exact times

`src/fs.ts` also supplies three calls selected by C#. Each has a void
success result. Each preserves the Rust operation's original failure.

| Operation | Rust provider and ownership |
| --- | --- |
| `createDirectory(path)` | Borrow one path and call `makeFolder(path, false)`. Its single `create_dir` must refuse an occupied name. Do not search for a parent or query existence before creation. |
| `makeHardLink(from, to)` | Borrow both paths in source order and call `makeHardLink` once. A symbolic link or a byte copy does not create the requested identity. |
| `removeFile(path)` | Borrow the path for `removeFile`. Remove the final link itself. Preserve missing and wrong-kind errors. |

For `changeTimes(path, times, follow)` pass the entire `int64[4]` to
the Rust supplier. The export receives four signed words in access
seconds, access nanoseconds, modification seconds, modification nanoseconds
order followed by one Boolean byte. Keep negative seconds and preserve
the exact special pair `[0, -1]` for the current time. The provider
validates both pairs under the common rule and takes one clock observation
for both requests for the current time. Do not round through a float.

## 7. Reachable operations

Keep only the individually named system operations with a Mojo or C#
caller. The private service roots remain concrete checked functions.
Each maps to one actual Rust operation. Consumer policy and status
interpretation stay outside those roots. Verify that the exported
names in `test/rename.mjs` equal the complete set in §§2, 4 and 6.
A directory or signal table, bit decoder or file combination supplies
no reason for a separate private export.
