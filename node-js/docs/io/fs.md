# node:fs and node:fs/promises

## node:fs

[The checked scope](../scope/io.md#nodefs) lists every export and overload,
including text and byte I/O, `Stats`, directory creation and removal
options, and the path operations. The declarations below give the
directory, file handle, watch and stream contracts.

```ts
export class Dirent {
    constructor(name: string, parentPath: string, file: boolean, folder: boolean, link: boolean,
                fifo: boolean, socket: boolean, blockDevice: boolean, characterDevice: boolean);
    readonly name: string;
    readonly parentPath: string;
    isFile(): boolean;
    isDirectory(): boolean;
    isSymbolicLink(): boolean;
    isFIFO(): boolean;
    isSocket(): boolean;
    isBlockDevice(): boolean;
    isCharacterDevice(): boolean;
}

export class ReadDirectoryOptions {
    constructor();
    recursive: boolean | null;
}
export class ReadDirectoryEntriesOptions {
    constructor();
    recursive: boolean | null;
}

export class OpenOptions {
    constructor(flags: string);
    flags: string;
    mode: uint32 | null;
}

export class CopyOptions {
    constructor();
    recursive: boolean | null;
    dereference: boolean | null;
    force: boolean | null;
    errorOnExist: boolean | null;
    preserveTimestamps: boolean | null;
    verbatimSymlinks: boolean | null;
}
export class GlobOptions {
    constructor();
    cwd: string | null;
    exclude: string[] | null;
}
export class StatFs {
    constructor(type: int64, bsize: int64, blocks: int64, bfree: int64, bavail: int64, files: int64, ffree: int64);
    readonly type: int64;
    readonly bsize: int64;
    readonly blocks: int64;
    readonly bfree: int64;
    readonly bavail: int64;
    readonly files: int64;
    readonly ffree: int64;
}
export class StatOptions {
    constructor();
    throwIfNoEntry: boolean | null;
}

export class constants {
    private constructor();
    static readonly F_OK: uint32 = 0;
    static readonly R_OK: uint32 = 4;
    static readonly W_OK: uint32 = 2;
    static readonly X_OK: uint32 = 1;
}

export class WatchEvent {
    constructor(eventType: string, filename: string | null);
    readonly eventType: string;
    readonly filename: string | null;
}

export class WatchOptions {
    constructor();
    persistent: boolean | null;
    recursive: boolean | null;
}

export class StreamOptions {
    constructor();
    flags: string | null;
    encoding: string | null;
    start: int64 | null;
    end: int64 | null;
    highWaterMark: uint32 | null;
    autoClose: boolean | null;
}

export class WriteStreamOptions {
    constructor();
    flags: string | null;
    encoding: string | null;
    mode: uint32 | null;
    highWaterMark: uint32 | null;
    autoClose: boolean | null;
    start: int64 | null;
}

export class FileHandle {
    constructor(handle: owned<FileHandleHandle>);
    readSync(buffer: mut<Slice<uint8>>, position: int64 | null): uint32;
    writeSync(data: Slice<uint8>, position: int64 | null): uint32;
    writeSync(data: string, position: int64 | null): uint32;
    closeSync(): void;
    release(this: mut<FileHandle>): void;
    read(position: int64 | null, length: uint32): Task<uint8[]>;
    write(data: owned<uint8[]>, position: int64 | null): Task<uint32>;
    write(data: string, position: int64 | null): Task<uint32>;
    stat(): Task<Stats>;
    truncate(length: int64): Task<void>;
    sync(): Task<void>;
    close(): Task<void>;
    isClosed(): boolean;
}

export class FSWatcher {
    constructor(handle: owned<FSWatcherHandle>, listener: owned<(event: WatchEvent) => void>);
    onError(listener: owned<(error: Error) => void>): origins<EventSubscription, listener>;
    onChange(listener: owned<(event: WatchEvent) => void>): origins<EventSubscription, listener>;
    close(): void;
    isClosed(): boolean;
}

export function readdirSync(path: string, options: ReadDirectoryOptions): string[];
export function mkdirSync(path: string, options: MakeDirectoryOptions): string | null;
export function symlinkSync(target: string, path: string, type: string): void;
export function readSync(file: FileHandle, buffer: mut<Slice<uint8>>, position: int64 | null): uint32;
export function writeSync(file: FileHandle, data: Slice<uint8>, position: int64 | null): uint32;
export function writeSync(file: FileHandle, data: string, position: int64 | null): uint32;
export function closeSync(file: FileHandle): void;
export function statSync(path: string, options: StatOptions): Stats | null;
export function cpSync(from: string, to: string): void;
export function cpSync(from: string, to: string, options: CopyOptions): void;
export function rmdirSync(path: string): void;
export function linkSync(existing: string, path: string): void;
export function chownSync(path: string, uid: int32, gid: int32): void;
export function lchownSync(path: string, uid: int32, gid: int32): void;
export function lutimesSync(path: string, atimeSeconds: float64, mtimeSeconds: float64): void;
export function statfsSync(path: string): StatFs;
export function opendirSync(path: string): Sequence<Dirent>;
export function globSync(pattern: string): string[];
export function globSync(pattern: string, options: GlobOptions): string[];
export function accessSync(path: string): void;
export function accessSync(path: string, mode: uint32): void;
export function appendFileSync(path: string, data: Slice<uint8>): void;
export function chmodSync(path: string, mode: uint32): void;
export function createReadStream(path: string): Readable;
export function createReadStream(path: string, options: StreamOptions): Readable;
export function createWriteStream(path: string): Writable;
export function createWriteStream(path: string, options: WriteStreamOptions): Writable;
export function lstatSync(path: string, options: StatOptions): Stats | null;
export function openSync(path: string): FileHandle;
export function openSync(path: string, options: OpenOptions): FileHandle;
export function readdirEntriesSync(path: string): Dirent[];
export function readdirEntriesSync(path: string, options: ReadDirectoryEntriesOptions): Dirent[];
export function readlinkSync(path: string): string;
export function truncateSync(path: string, length: int64): void;
export function utimesSync(path: string, atimeSeconds: float64, mtimeSeconds: float64): void;
export function watch(path: string, listener: owned<(event: WatchEvent) => void>): origins<FSWatcher, listener>;
export function watch(path: string, options: WatchOptions, listener: owned<(event: WatchEvent) => void>): origins<FSWatcher, listener>;
```

Dirent snapshots the entry. Directory order is unspecified. Use readdirEntries
for typed entries. `readdir` returns names. A missing path returns
null only for stat and lstat with throwIfNoEntry set false. File sizes are
int64. A handle owns the descriptor. A null position uses the current cursor.
An explicit nonnegative position leaves the cursor unchanged. A read returns
up to the requested count and a write reports the actual count. EOF is zero
bytes. A synchronous read fills only the given view. A pending asynchronous
read owns its result storage. Never retain a mutable loan across a wait.

`src/fs/options.ts` validates the two symlink choices and supplies
defaults once for both synchronous and task copies. Pass the resulting
six named fields as a `CopySettings` record to the native call. Neither
form mutates the caller's options.

Copy honors the recursion, overwrite, symlink and timestamp options on the
host. Both overloads of each copy operation use the same native call and
the existing `coded` conversion. Node's `ERR_FS_CP_EEXIST` and
`ERR_FS_CP_EINVAL` are carried separately from the message. Add the
code to the message only when it is absent. Conflicting link policies
fail with ERR_INVALID_ARG_VALUE. Removing
a nonempty directory fails. Permission errors from link, chown and time
changes are reported unchanged. StatFs copies exact integer counts. Glob
uses the selected working directory and exclusion patterns. The directory
and glob iterators close on failure, exhaustion or early exit. Cover all
these cases, an empty directory, short I/O and a nonzero slice offset.


`createReadStream` and `createWriteStream` return the shared `node:stream` `Readable` and `Writable` classes, not a platform fs stream class, through the internal stream factory in `src/stream/platform.ts`; the native fs stream never appears in a public signature. `start`/`end` are inclusive byte offsets (`end` at most file size minus one, otherwise the stream ends at EOF); Node validates the supplied open flags, with defaults `"r"` and `"w"`. The shared stream contracts carry bytes and write text as UTF-8, so the encoding option accepts UTF-8 and its aliases. A different encoding would require a stream of text chunks or a different text writer. Use a decoder or encoder on the bytes in that case. Closing a stream closes its file. Close during an unfinished operation
fails that operation with `ERR_STREAM_PREMATURE_CLOSE`. Further attempts
to start work fail with `ERR_STREAM_DESTROYED`. An earlier file error
retains its own code. `watch` starts one native watcher; the owned listener runs for every native event with a `WatchEvent` value copy whose `eventType` is `"rename"` or `"change"` and whose `filename` is the changed path relative to the watched path or `null`; listener errors propagate according to the subscription contract. `onChange` returns an `EventSubscription` from `node:events` and removes the listener on `close()`. `FSWatcher.close()` is idempotent and stops watching; `recursive` is supported only where the platform supports it and otherwise fails at `watch` with the native code (`ERR_FEATURE_UNAVAILABLE_ON_PLATFORM`). `onChange` takes an owned listener and is the typed subscription reused from `node:events`; there is no second subscription class. `accessSync(path)` checks existence (`F_OK`); `accessSync(path, mode)` uses the `constants` bits and fails with `ENOENT` or `EACCES` as the platform says. `chmodSync`, `chmod`, open and write-stream creation pass numeric modes through to Node up to 2147483647. The operating system applies the permission bits. A higher mode fails with `ERR_OUT_OF_RANGE` in `src/fs/from-node.ts` because the Node 26.13.1 native binding can terminate the process on a mode outside the signed 32-bit range. `utimesSync` takes seconds since the Unix epoch as `float64`; `NaN` or infinite values fail with `ERR_INVALID_ARG_VALUE`. The text overload of `appendFileSync` appends UTF-8.

The byte overloads of whole-file operations use private native calls.
`readFileSync` and `readFile` transfer Node's fresh buffer to the caller.
`appendFileSync` and `writeFileSync` borrow exactly the selected bytes
for the call. The corresponding tasks retain the owned input until
completion. The JavaScript target supplies the bounded view in each case.

With a recursive watcher on macOS, the event kind does not tell you whether a file is new or has changed. Inspect the file at the reported path.

The text overloads of `readFileSync` and `readFile` pass the requested
encoding to Node, which performs the read and conversion in one operation.
An empty name selects bytes in Node and fails with `ERR_INVALID_ARG_VALUE`
in the text form. Use the overload without an encoding for bytes.
Nonempty names and their aliases follow Node. Dynamic names need the
native functions in `src/fs/host.js` and `src/fs/promises-host.js` because the
described overload has a literal encoding parameter.

**Errors.** Synchronous functions throw `Error` with the Node code at the start of the message (`ENOENT`, `EEXIST`, `EACCES`, `EPERM`, `ENOTDIR`, `EISDIR`, `ERR_INVALID_ARG_VALUE`, `ERR_OUT_OF_RANGE`, and platform codes such as `ENOTEMPTY`). Task-returning members and fs/promises functions always deliver errors in the task, including validation errors. `FileHandle.read` with a negative `position` or an unrepresentable position is `ERR_OUT_OF_RANGE` or `ERR_INVALID_ARG_VALUE` in the task. `Dirent.name` is text and never bytes; a name that is not valid UTF-8 is replaced with U+FFFD by Node's string conversion. The public form has no byte-name operation. `existsSync` returns false for broken links, missing paths and paths containing U+0000.

**Native handle representation.** `FileHandle`, `FSWatcher`, and the native objects inside `Readable`/`Writable` are the only native owners. Each holds exactly one private platform object or descriptor; no descriptor number, watcher object, platform stream class or numeric handle token is exported, accepted in a public signature, or stored in a global table. The internal module `src/stream/platform.ts` (listed in `tsonic.json` `internal`) exposes `readableFromNative(native)` and `writableFromNative(native)` to sibling modules only; they are not exported from `node:stream`, and the native types never appear in public signatures. Byte ownership is explicit: sync byte inputs are `Slice<uint8>` borrowed for the call; `write` inputs are `owned<uint8[]>` retained until the write settles; every byte result is an owned `uint8[]`.

**Installed platform checks.** With `throwIfNoEntry=false` a path below a
regular file gives `null` from JavaScript `statSync` and `ENOTDIR` from
`lstatSync`. JavaScript `cpSync` checks the target of a link given as the
root source, even when preserving the link. A dangling one gives `ENOENT`.
Check both in `test/platform/fs.ts`. The common cases check a missing
path, and preservation of a dangling link by the task form.

**JavaScript implementation.** Directly described functions handle simple file operations. The internal file handle owns its descriptor, pending operations and final close. The promise for `FileHandleHandle.openAsync` delivers an owned descriptor to the public `FileHandle`. A thrown error in the caller leaves the open running. The target releases the eventual handle through its ordinary drop method. The public synchronous functions delegate to the corresponding methods on FileHandle. The private from-node module owns the shared stat, file system and directory-entry conversions, and Node-specific mode, position and length bounds. Options owns text encoding and time validation. A native descriptor operation either throws at the call or invokes its callback once. The handle accounts for that completion once and performs the deferred close after the last completion. A cancelled open closes both a later descriptor and one already delivered to the guard. File streams use the shared Readable and Writable factories. They carry bytes even when utf8 is selected. A caller who disables automatic close owns the explicit close of the stream. No descriptor leaves the private module.

The portable entry `src/fs/streams.ts` checks UTF-8, orders the range
and supplies default flags. Require a positive read high-water mark
as specified in [section 4](../design.md#4-how-the-form-differs-from-node).
A write mark of zero is valid. It passes the path, flags and options to
`src/fs/stream-open.ts`. There, apply JavaScript bounds from
`src/fs/from-node.ts` and build the options for `stream-open-host.js`.
The open starts on construction. Deliver its one failure to waiting
read, write and end calls. A JavaScript error event settles the pending
operation even if automatic close is disabled and a native callback
could otherwise wait for explicit destruction. A close before completion closes the late file. If
`autoClose` is false, the caller closes explicitly, including after
an I/O failure. The installed streams client checks all three paths.

`src/fs/watcher.ts` owns the public watcher and both forms of
`watch` on both targets, including the lifetime of the initial
subscription. The private adapter in `src/fs/watch.ts` owns platform
registration, conversion of Node callback values to `WatchEvent` and
the native iterator. Watchers use the platform event registration and one removal closure per additional subscription. The initial listener belongs to the lifetime of the watcher. The asynchronous form consumes the platform watch iterator. Closing a pending iteration aborts the watch, and the Tsonic generator converts each result into an owned WatchEvent. No event table or second queue is required.

### Directory options and watcher failures

Synchronous directory enumeration opens the directory on first use and closes it in a finally block. Async directory enumeration and glob use the platform async iterators with the common target conversion. Returning early closes the iterator. Both glob forms use optional cwd and exclusion fields.

Recursive readdir returns relative names. The options overloads of
`mkdirSync` and `mkdir` return the first created path or `null` when no
recursive directory was created. Symlink type is file,
dir or junction, validated at the boundary. The host determines support.
Test recursive names, the first created directory, no change on repeat,
a nonexistent parent in ordinary mode and each link type.

A watch error reaches onError before the watcher closes. With no listener,
propagate the error through the host error channel. A listener failure has
the same rule as every other callback. Closing removes subscriptions.

**Omissions.**
- `exists` callback form, `unlink`/`rm`/`rmdir` callback forms, `fs.constants` object: replaced by sync functions, `Task` forms in `node:fs/promises`, and `constants` constants.

**Product files.**
```
src/fs.ts
src/fs/promises.ts
src/fs/stats.ts, src/fs/options.ts   (portable classes)
src/fs/from-node.ts, src/fs/from-node.mjs  (private host conversion)
src/fs/host.js, src/fs/host.d.ts
src/fs/promises-host.js, src/fs/promises-host.d.ts
src/fs/watcher.ts, src/fs/watch.ts, src/fs/watch-host.js, src/fs/watch-host.d.ts
src/fs/streams.ts
src/fs/stream-open.ts, src/fs/stream-open-host.js, src/fs/stream-open-host.d.ts
src/fs/handles.ts, src/fs/handles-host.js, src/fs/handles-host.d.ts
```

The installed clients under `contract/cases/fs/` include `handles/handle.ts`,
`handles/sync.ts`, `handles/options.ts`, `streams.ts` and `watch.ts`.
The directory-defaults case checks omitted options and an empty iterator.
The handles/zero case checks empty reads and writes and wrong-direction I/O.
The native stream checks in `test/native/streams.mjs` include failed and successful
file opens and close while a read is pending. In `test/platform/fs.ts`,
throw in the caller both before and after an asynchronous open settles.
On Linux check the specific file under `/proc/self/fd` before and after
release. Confirm the original error in both cases.
The following names identify required scenarios.
- `dirent-kinds`: file, directory, link, FIFO and socket entries report exact predicates and string names.
- `readdir-entries-recursive`: order-independent sorted check of entries in a temporary tree.
- `open-read-position`: open, write, read at absolute positions, read at current position, EOF empty, close, use-after-close error.
- `open-file-handle-stat-truncate-sync`: stat, truncate, sync, close idempotence.
- `read-stream-bytes`: createReadStream chunks reassemble exact bytes, EOF null, close pending.
- `write-stream-text-bytes`: write, write, end, flush, queued order, close error.
- In a temporary folder check creation, change and rename. Closing a
  subscription removes one listener. Closing the watcher from a callback
  stops the remaining listeners and all later events. A recursive watch
  reports relative names in pre-existing and newly added directories.
  Rename a directory and check the next write under its new path. The
  promises form stops at early iterator return. On macOS a write during
  watcher startup can be missed. Wait for the watcher to report a test
  file, then for the creation of a second directory. Only then change
  the existing file and check its relative name and contents. On Linux
  check for a change event from one write.
- `access-modes`: F_OK/R_OK/W_OK/X_OK on existing, missing and non-readable cases as the platform allows.
- `chmod-utimes`: exercise modes 4096 and 65535, verify executable access, check the JavaScript signed upper bound in `test/platform/numbers.ts`, utimes sets times, a negative timestamp selects the current wall time, NaN/infinity errors, missing path ENOENT.
- `link-and-readlink`: symlinkSync then readlinkSync; broken link lstat distinguishes link.
- `append-bytes`: appendFileSync slice appends exact bytes.
- `stat-options-null`: lstatSync missing with `throwIfNoEntry=false` returns null; `true` throws ENOENT.
- `error-codes`: ENOENT, EEXIST, ENOTDIR, EISDIR, ERR_OUT_OF_RANGE, ERR_INVALID_ARG_VALUE for each applicable operation.
- `empty-and-largest`: empty file, write zero bytes, read length 0, absolute position and partial read.

## node:fs/promises

[The checked scope](../scope/io.md#nodefspromises) includes the task forms
of copy, directory creation, reads, rename, removal, stat and writes.
The options and `Stats` come from `node:fs`.

```ts
export function cp(from: string, to: string): Task<void>;
export function cp(from: string, to: string, options: CopyOptions): Task<void>;
export function rmdir(path: string): Task<void>;
export function link(existing: string, path: string): Task<void>;
export function chown(path: string, uid: int32, gid: int32): Task<void>;
export function lchown(path: string, uid: int32, gid: int32): Task<void>;
export function lutimes(path: string, atimeSeconds: float64, mtimeSeconds: float64): Task<void>;
export function statfs(path: string): Task<StatFs>;
export function opendir(path: string): AsyncSequence<Dirent>;
export function glob(pattern: string): AsyncSequence<string>;
export function glob(pattern: string, options: owned<GlobOptions>): AsyncSequence<string>;
export function readdir(path: string, options: ReadDirectoryOptions): Task<string[]>;
export function mkdir(path: string, options: MakeDirectoryOptions): Task<string | null>;
export function symlink(target: string, path: string): Task<void>;
export function symlink(target: string, path: string, type: string): Task<void>;
export function access(path: string): Task<void>;
export function access(path: string, mode: uint32): Task<void>;
export function appendFile(path: string, data: string): Task<void>;
export function appendFile(path: string, data: owned<uint8[]>): Task<void>;
export function chmod(path: string, mode: uint32): Task<void>;
export function lstat(path: string): Task<Stats>;
export function lstat(path: string, options: StatOptions): Task<Stats | null>;
export function open(path: string): Task<FileHandle>;
export function open(path: string, options: OpenOptions): Task<FileHandle>;
export function readdirEntries(path: string): Task<Dirent[]>;
export function readdirEntries(path: string, options: ReadDirectoryEntriesOptions): Task<Dirent[]>;
export function readlink(path: string): Task<string>;
export function truncate(path: string, length: int64): Task<void>;
export function utimes(path: string, atimeSeconds: float64, mtimeSeconds: float64): Task<void>;
export function watch(path: string): AsyncSequence<WatchEvent>;
export function watch(path: string, options: WatchOptions): AsyncSequence<WatchEvent>;
```

These are the task forms of the same `node:fs` operations, with the same behavior, ownership and error rules; `open` resolves a `FileHandle` that the task owns until the caller closes it, and every validation failure, including unknown flags and out-of-range mode, is inside the returned task. `readdirEntries` is the `Dirent[]` form of `readdir`, matching `readdirEntriesSync`. `watch` is the promise-module form: it returns an `AsyncSequence<WatchEvent>` produced by a Tsonic async generator in `src/fs/watch.ts` over the native watch iterator; the generator yields each owned `WatchEvent` value copy, closing the sequence closes the watcher, and watcher failure ends the sequence with that error. The backend converts the platform async iterator to a sequence. Shared classes (`Dirent`, `ReadDirectoryEntriesOptions`, `OpenOptions`, `StatOptions`, `constants`, `WatchEvent`, `WatchOptions`, `StreamOptions`, `WriteStreamOptions`, `FileHandle`, `FSWatcher`) are those of `node:fs` and imported from there; the stream classes are those of `node:stream`. No `Sync` suffix exists here; there are no sync functions in this module. The `writeFile` bytes overload takes `owned<uint8[]>` and retains the input until the task settles.

**Omissions.** Numeric descriptors expose process-private host identities. The public handle keeps them private. A callback version of each task would duplicate its completion channel.

The installed clients under `contract/cases/fs/promises/` are `bytes.ts`,
`directories.ts`, `folders.ts`, `missing.ts`, `operations.ts`, `text.ts` and
`watch.ts`. The operations case compares file and tree copy decisions,
link targets, timestamp preservation, read and write access and recursive
directory results. Exercise synchronous and task forms on the same tree.
A file handle closes only after work it has accepted, even when the
caller drops a close task.
The task tests must cover open, read, write, nullable lstat, typed directory
entries, access, chmod, utimes, byte append, watch events and early close.
Check that validation fails at `await` and writes keep the bytes through
completion. Each signature and named error code requires a case.

### Construction boundary

The handle inputs of factory-created classes belong to the private module
`src/fs/handles.ts` or `src/fs/watch-host.d.ts`. Only this package can name them. The constructor
transfers ownership without exposing a platform object.

Check directory and junction link kinds, invalid kinds, incompatible copy
flags, default glob exclusions, an explicitly auto-closing stream,
nonfinite times and an invalid path when opening a stream.
Use a named pipe in `contract/cases/fs/streams.ts` to check that an
inclusive end of zero reads just one byte and that an explicit start
of zero fails with `ESPIPE` on both reads and writes.

With both watch options absent a missing path still reports ENOENT.
The native iterator cancels an outstanding read on return. Both the
pending and subsequent reads then report completion.

The final close of a live private descriptor supplies a valid descriptor
number and callback. Node reports I/O failure through that callback.
Native checks cover operating system errors after a descriptor has gone
away and rejected operations on a closed handle.

Directory entries, glob results and watch events use the handles in
the common LLD, JavaScript sequence boundaries. Keep file opening
lazy. Close watch by aborting the pending read before returning the
underlying iterator. Convert names and entry flags in Tsonic.

### Files of fs

- `contract/cases/fs/promises/options.out`, `contract/cases/fs/promises/options.ts`
- `contract/cases/fs/append.out`, `contract/cases/fs/append.ts`
- `contract/cases/fs/link-kinds.out`, `contract/cases/fs/link-kinds.ts`
- `contract/cases/fs/bytes.out`, `contract/cases/fs/bytes.ts`
- `contract/cases/fs/empty.out`, `contract/cases/fs/empty.ts`
- `contract/cases/fs/errors/copy-over.out`, `contract/cases/fs/errors/copy-over.ts`
- `contract/cases/fs/errors/exists-already.out`, `contract/cases/fs/errors/exists-already.ts`
- `contract/cases/fs/errors/mkdir-missing-parent.out`, `contract/cases/fs/errors/mkdir-missing-parent.ts`
- `contract/cases/fs/errors/not-empty.out`, `contract/cases/fs/errors/not-empty.ts`
- `contract/cases/fs/errors/read-missing.out`, `contract/cases/fs/errors/read-missing.ts`
- `contract/cases/fs/errors/rm-missing.out`, `contract/cases/fs/errors/rm-missing.ts`
- `contract/cases/fs/errors/symlink-missing.out`, `contract/cases/fs/errors/symlink-missing.ts`
- `contract/cases/fs/errors/wrong-encoding.out`, `contract/cases/fs/errors/wrong-encoding.ts`
- `contract/cases/fs/handles/zero.out`, `contract/cases/fs/handles/zero.ts`
- `contract/cases/fs/handles/close.out`, `contract/cases/fs/handles/close.ts`
- `contract/cases/fs/handles/handle.out`, `contract/cases/fs/handles/handle.ts`
- `contract/cases/fs/handles/options.out`, `contract/cases/fs/handles/options.ts`
- `contract/cases/fs/handles/sync.out`, `contract/cases/fs/handles/sync.ts`
- `contract/cases/fs/nested-folders.out`, `contract/cases/fs/nested-folders.ts`
- `contract/cases/fs/directory-defaults.out`, `contract/cases/fs/directory-defaults.ts`
- `contract/cases/fs/option-values.out`, `contract/cases/fs/option-values.ts`
- `contract/cases/fs/promises/bytes.out`, `contract/cases/fs/promises/bytes.ts`
- `contract/cases/fs/promises/directories.out`, `contract/cases/fs/promises/directories.ts`
- `contract/cases/fs/promises/folders.out`, `contract/cases/fs/promises/folders.ts`
- `contract/cases/fs/promises/missing.out`, `contract/cases/fs/promises/missing.ts`
- `contract/cases/fs/promises/operations.out`, `contract/cases/fs/promises/operations.ts`
- `contract/cases/fs/promises/text.out`, `contract/cases/fs/promises/text.ts`
- `contract/cases/fs/promises/watch.out`, `contract/cases/fs/promises/watch.ts`
- `contract/cases/fs/rename.out`, `contract/cases/fs/rename.ts`
- `contract/cases/fs/stat-everywhere.out`, `contract/cases/fs/stat-everywhere.ts`
- `contract/cases/fs/stats.out`, `contract/cases/fs/stats.ts`
- `contract/cases/fs/streams.out`, `contract/cases/fs/streams.ts`
- `contract/cases/fs/symlink-stat.out`, `contract/cases/fs/symlink-stat.ts`
- `contract/cases/fs/text-utf8.out`, `contract/cases/fs/text-utf8.ts`
- `contract/cases/fs/recursive-watch.out`, `contract/cases/fs/recursive-watch.ts`
- `contract/cases/fs/watch.out`, `contract/cases/fs/watch.ts`
- `src/fs/host.js`, `src/fs/host.d.ts`, `src/fs.ts`
- `src/fs/from-node.mjs`, `src/fs/from-node.ts`
- `src/fs/handles-host.js`, `src/fs/handles-host.d.ts`, `src/fs/handles.ts`
- `src/fs/options.ts`
- `src/fs/promises-host.js`, `src/fs/promises-host.d.ts`, `src/fs/promises.ts`
- `src/fs/stats.ts`
- `src/fs/stream-open-host.js`, `src/fs/stream-open-host.d.ts`, `src/fs/stream-open.ts`
- `src/fs/streams.ts`
- `src/fs/watcher.ts`
- `src/fs/watch-host.js`, `src/fs/watch-host.d.ts`, `src/fs/watch.ts`
