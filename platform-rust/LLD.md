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

Use [the blocking operations](../common/contracts/fs.json) in src/fs.ts. In src/fs/metadata.ts own the single metadata observation and identity comparison. In src/fs/directories.ts own parent creation, temporary names and paired enumeration. In src/fs/copy.ts keep native paths throughout descent, including the names of entries and the contents of links. Inspect the opened file identities before truncating. Finish directory times on ascent. Check both the source ancestry and the destination root before entering each directory.

* Read metadata with metadata or symlink_metadata according to follow. Read mode, byte size, modification seconds and nanoseconds from that observation. The optional operation handles only NotFound when absence is allowed. Existence uses the standard path query.
* Read bytes once. Decode using the selected encoding. Encode text as UTF-8 without a prefix. Open with write and create, then append or truncate. Write the complete range and let the handle end on all exits.
* Rename calls std::fs::rename exactly once. Symbolic links keep the target text. Separate link removal from directory removal. Recursive removal inspects the last component without following it. Force suppresses only absence.
* Create missing parents from the first existing directory outwards. Return the first one installed by this request. A competing creator must leave a directory. Temporary creation appends six random characters to the supplied prefix and retries only a name collision.
* Enumerate entries once. Return parallel names and kind bytes in DirectoryPage from common:fs/types. Preserve unknown kinds. Follow final links only in operations requesting it. Canonical paths and stored link text have separate conversions.
* For copy compare file identity before opening a destination for truncation. Resolve the destination's existing ancestors before descent. Refuse a destination within the source and a cycle through a followed link. Carry CopyPolicy from common:fs/types. Preserve existing destination policy, relative link policy, times and the order of failures. Use an explicit work list for directory descent.
* Keep exact integer lengths. For owner changes an omitted id leaves that field alone. For times keep the fractional seconds and whether the last link is followed. Access checks use the OS decision for the current identity. Filesystem statistics come from one observation. An unavailable OS binding must be resolved with core.

## 4. Tasks and watches

[Task entries](../common/contracts/fs/promises.json) in src/fs/promises.ts submit the corresponding blocking operation with its owned arguments to common:tasks/blocking. Group the parameters into a typed request for the worker. Copy read text before submission. Transfer owned bytes and policy exactly once. Preserve submission, close and worker failure separately. Closing invalidates the delivery immediately. The worker still owns its outstanding values and disposes a late outcome on the proper executor.

[Watches](../common/contracts/fs/watch.json) in src/fs/watch.ts retain a program-local registration. Pair each name with its event. Reading the last name does not advance. A ready wait observes close, failure or queued work without consuming an event. On close retire once before releasing any resource. Do not replace an unavailable event source with a directory snapshot.
