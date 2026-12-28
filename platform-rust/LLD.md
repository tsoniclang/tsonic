# Rust operations for the common libraries

## 1. Binding

This private package supplies `platform:` only to Rust. The signatures, passing modes and effects live in [the common contracts](../common/contracts). Resolve the same pinned `@tsonic/common` instance as the caller. Use Rust standard library items through the target reader. Keep every conversion, including any failure, in the checked signature. There is no Rust file in this package.

At the first failing I/O call capture the Rust kind and optional signed OS code before making the text. Use the compiler's selected common report. A handler may inspect the detail without consuming the error. Rethrow the same owner for every failure outside the case the operation handles. Leave an unknown error distinct from an absent host detail. The [private service](../host/LLD.md) calls this same provider for rename.

## 2. Floor

[The floor](../common/contracts/floor.json) includes capabilities that already have a language operation. Exercise those directly. A second external declaration would create a second source of facts. Each file in test is an ets program. Build it as an application with the Rust target. Run the cases together during contract verification.

| Family | Rust implementation and cases |
| --- | --- |
| Storage | List creation, total reservation, transfer to add, checked removal of the final element, half-open slice and replace. In test/storage.ts distinguish empty removal from a stored null, preserve the old owner on exchange, check order and the effect of a smaller reservation. |
| Keys | Use the map's hash with the same table state and the language equality of the key. Exercise repeated lookup using separately built equal text, distinct normalization and both truth values. |
| Positions | Position.code and next keep their text. A part uses the checked position pair. In test/text.ts exercise a four-byte scalar, zero, end, a foreign position and reversed bounds. |
| Builder | common:text/builder owns text parts privately. Validate one scalar with string.fromCode before appending. Consume the builder at finish. Check empty input and that an invalid append changes nothing. |
| Sharing | The scalar operations use sequentially consistent load, store and strong compareExchange. A using guard acquires once and releases on ordinary and failing exits. Exercise mismatch, argument order, reentry and reacquisition in test/sharing.ts. |
| Bits | The target uses same-width bit views. Preserve the original word including a signed zero or a NaN payload. |
| Work | A worker takes one owned request. The join owner retires it and observes the outcome. Use an executor identity independent of a frame. Posting publishes before waking and returns the owner on refusal. Preserve a nullable payload inside its delivery. |
| Wait | Use the signed Rust wait set with one owner, a monotonic clock and registration tokens. Retirement invalidates the token before descriptor reuse. Check cancellation, an earlier timer, queued wake and failed close. |
| Delivery | Resume on the owner. Cleanup selects the pending result before reporting. The compiler constructs the common record at the origin. Report an uncaught failure once. |

## 3. Files

Follow the [minimum platform contract](../common/LLD.md#minimum-platform-contract). Only Rust operations and conversion of Rust values belong in src/fs.ts. Use one statNumbers with metadata or symlink_metadata according to follow. Read mode, size, modification seconds and nanoseconds, device, inode and access seconds and nanoseconds from that one Metadata. Keep all identity bits. Use directoryPage for one read_dir observation with parallel names and kinds, including unknown kind zero. Reject invalid UTF-8 before returning a name, link target or canonical path.

Use read for a whole file and write_all with an opened append or truncate handle. Keep the two handles of copyContents open while comparing device and inode. Check before truncation. Use std::io::copy for the transfer. Create a single directory with create_dir. Rename with std::fs::rename once. Link with hard_link or the Unix symlink operation. Keep remove_file, remove_dir and the link-safe remove_dir_all guarantees distinct. Common owns the decision to suppress absence. Do not follow a final link during removal.

Set permissions with Unix PermissionsExt. For ownership convert minus one to absence, using chown or lchown as requested. Set length without narrowing. Use common:fs/times.validatePairs and one current SystemTime for [0, -1]. In src/fs/metadata.ts translate each normalized pair to a checked offset from UNIX_EPOCH, subtracting negative seconds without overflowing the smallest integer. Apply both times to the opened file with one set_times. Leave times on the link itself, access checks and filesystem statistics open until an approved facility exists.

The shared caller owns optional and boolean stat policy, text encoding, listing the names only, parent order, random suffix selection, retry, tree traversal and task submission. No corresponding Rust helper or second set of cases. Check the native operations with common's file cases, especially an invalid name, a hard-linked destination and negative fractional timestamps.

## 4. Watches

A watch requires an actual event source. Keep the system registration open until a checked supplier is available. Shared state owns queueing, reporting and close order. Do not substitute directory snapshots.

## 5. Process and system context

In src/process.ts obtain arguments, executable and the environment snapshot with args_os, current_exe and vars_os. Preserve empty arguments. Reject invalid environment keys and paths. Use set_current_dir for the process working directory, std::process::id for the process number and abort only for abortProgram. In src/system/context.ts use current_dir and var_os. Preserve absence and empty text separately. In src/process/native.ts query IsTerminal on the standard handles. The endpoint provider owns descriptor writes.

The shared process owner supplies the launch plan, file parsing, greeting, channel transfer, clocks and exit status. Never change the Unix environment without a separate safety decision. Leave identity, terminal size, signals, accounting and masks open where Rust lacks a checked native call.

## 6. Operating system

In src/system/host.ts read the target OS constant. In src/os.ts supply the architecture from ARCH and parallelism from available_parallelism. Do not read the build machine. Keep account data including home in a single host observation. Kernel identity and memory need an OS supplier. Shared code owns normalization, projections and tables. Verify empty values, directory changes, redirection, architecture spelling and parallelism with the process group.
