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

Use [the blocking operations](../common/contracts/fs.json) in src/fs.ts. In src/fs/metadata.ts own the single metadata observation and identity comparison. In src/fs/directories.ts own parent creation, temporary names and paired enumeration. In src/fs/copy.ts open the two files, compare their actual identities before truncating and transfer the contents using std::io::copy.

* Read metadata with metadata or symlink_metadata according to follow. Read mode, byte size, modification seconds and nanoseconds, device, inode and access seconds and nanoseconds from that observation. The optional operation handles only NotFound when absence is allowed. Existence uses the standard path query.
* Read bytes once. The node-native caller passes the bytes and validated encoding to common:buffer.decodeBytes. Encode text as UTF-8 without a prefix. Open with write and create, then append or truncate. Write the complete range and let the handle end on all exits.
* Rename calls std::fs::rename exactly once. Symbolic links keep the target text. Separate link removal from directory removal. Recursive removal inspects the last component without following it. Force suppresses only absence.
* Create missing parents from the first existing directory outwards. Return the first one installed by this request. A competing creator must leave a directory. Temporary creation appends six random characters to the supplied prefix and retries only a name collision.
* Enumerate entries once. Return parallel names and kind bytes in DirectoryPage from common:fs/types. Preserve unknown kinds. Use the checked to_str conversion for each name, link target and canonical path before returning it. Reject an invalid UTF-8 name before any caller can use replacement text as a path. Follow final links only in operations requesting it. Canonical paths and stored link text have separate conversions.
* Delegate tree copy to common:fs/tree. It owns the traversal, link policy, replacement policy, timestamps and cycle checks. Supply blocking native operations. Preserve device and inode bits from the same observation for its identity checks.
* Keep exact integer lengths. For owner changes convert exactly minus one to no change. Reject a smaller value before conversion. For times consume the four signed words in order, access seconds and nanoseconds followed by modification seconds and nanoseconds. Use a single SystemTime.now observation for any pair [0, -1] in this request. For every other pair require a normalized fraction from 0 to 999999999. Use checked addition to or subtraction from UNIX_EPOCH. For negative seconds subtract the magnitude reduced by the positive fractional part. Never negate the smallest signed integer. Prepare both timestamps before touching the file. For a followed target set both on the opened File in one set_times. A no-follow request is open until there is an approved host operation. Reject it without opening the referent. Access checks use the OS decision for the current identity. Filesystem statistics come from one observation. An unavailable OS binding must be resolved with core.

## 4. Tasks and watches

The node-native provider submits blocking file operations through common:tasks/blocking. Only the blocking calls and native watches belong to the platform. Transfer the whole request to its worker and retire a late result once on close.

[Watches](../common/contracts/fs/watch.json) in src/fs/watch.ts retain a program-local registration. Pair each name with its event. Reading the last name does not advance. A ready wait observes close, failure or queued work without consuming an event. On close retire once before releasing any resource. Do not replace an unavailable event source with a directory snapshot.

## 5. Process and system context

Use [the process contract](../common/contracts/process.json) in src/process.ts. Read argument and environment snapshots with std::env::args_os and vars_os. Keep every argument including the executable and empty values. Use the platform text conversion for arguments. Reject an unrepresentable environment key. Resolve the executable with current_exe. Change the actual working directory with set_current_dir. Supply the process id with std::process::id and terminate only for abortProgram with std::process::abort. Preserve each I/O failure.

In src/system/context.ts use current_dir and var_os. Absence of a variable is distinct from an empty value. Decode paths with to_str. Use the worker provider for worker identity and channel transfer. Take a worker channel once. Derive the first-thread answer from that same identity. Exit status belongs to the loop used by final delivery. Use one monotonic origin for that loop. Keep process age distinct. No private second status or clock.

In src/process/native.ts select stdin, stdout and stderr by their standard descriptors. Use IsTerminal on the selected owner. Send the entire UTF-8 range with write_all while holding the selected output lock. Do not take ownership of a borrowed descriptor. An arbitrary descriptor, terminal dimensions, stream handles, raw mode and signal delivery need an approved host or stream owner. A write failure retains its original detail.

Use the shared operations from common:process for system numbers and procfs interpretation when present. Keep credential lookup and changes, priorities, resource limits, usage, process title, signals and masks open without a checked native operation. The Unix environment mutation functions in Rust 2024 require a separate safety decision. A local dictionary would not change the process environment.

## 6. Operating system

In src/system/host.ts take the target OS from std::env::consts::OS. Shared tables own signal and error numbers. In src/os.ts read ARCH from the target and translate the Rust architecture name to the node name. Use available_parallelism from std::thread, with one when the standard query cannot give a count. Use std::env::home_dir for the current account folder. Preserve exact path text. Hostname, kernel version and machine, uptime, memory, load, CPU, account and interface observations require an OS supplier. Keep the shared row shapes, parsing and arithmetic in common. Never equate the build host with the running target.

At group verification check empty arguments and values, absence, Unicode names, a changed folder, a failed change, distinct stdout and stderr, partial writes, processor limits, architecture labels and the origin of the worker channel. Keep missing suppliers and compiler gaps separate.
