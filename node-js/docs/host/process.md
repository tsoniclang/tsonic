## node:process

Product tree:

    src/process.ts               public node:process
    src/process/streams.ts       internal: shared stream wrappers for process stdio
    src/process/events.ts        internal: typed process listeners and EventSubscription wiring
    src/process/native.ts        internal platform declarations and Number conversions
    src/process/native-host.js       stream handles and platform records
    src/process/native-host.d.ts   contracts for the internal operations
    src/process/values.ts        snapshot values and environment validation
    src/process/host.js              environment, warnings, signals and standard stream helpers
    src/process/host.d.ts       contracts for declarations in process.ts
    docs/host/process.md

`src/process/streams.ts`, `events.ts`, `values.ts` and `native.ts` are listed in `tsonic.json` `internal`. `node:stream` supplies `Readable`/`Writable` and `node:events` supplies `EventSubscription`. Task/Promise conversion at the native boundary follows the common JavaScript backend design; no runtime is added here and native waits return Promises.

```ts
export class WriteStream implements WritableSink, StreamCompletion {
    constructor(error: boolean);
    write(text: string): void;
    write(data: owned<uint8[]>): Task<void>;
    end(): Task<void>;
    close(): void;
    isClosed(): boolean;
    destroyed(): boolean;
    writableEnded(): boolean;
    isTTY(): boolean;
    columns(): uint32 | null;
    rows(): uint32 | null;
    getWindowSize(): WindowSize;
    getColorDepth(): uint32;
    hasColors(count: uint32): boolean;
    hasColors(): boolean;
    clearLine(direction: int32): boolean;
    clearScreenDown(): boolean;
    cursorTo(x: int32, y: int32): boolean;
    cursorTo(x: int32): boolean;
    moveCursor(dx: int32, dy: int32): boolean;
    writable(): Writable;
    onError(listener: owned<(error: Error) => void>): origins<EventSubscription, listener>;
    onDrain(listener: owned<() => void>): origins<EventSubscription, listener>;
    onResize(listener: owned<() => void>): origins<EventSubscription, listener>;
    finished(): Task<void>;
}

export class ReadStream implements ReadableSource, StreamCompletion {
    constructor(handle: owned<ReadStreamHandle>);
    read(): Task<uint8[] | null>;
    readText(): Task<string | null>;
    close(): void;
    isClosed(): boolean;
    destroyed(): boolean;
    isTTY(): boolean;
    isRaw(): boolean;
    setRawMode(enabled: boolean): void;
    readable(): Readable;
    onError(listener: owned<(error: Error) => void>): origins<EventSubscription, listener>;
    values(): AsyncSequence<uint8[]>;
    finished(): Task<void>;
}

export class WarningOptions {
    constructor();
    type: string | null;
    code: string | null;
    detail: string | null;
}

export class ResourceUsage {
    constructor(userCPUTime: int64, systemCPUTime: int64, maxRSS: int64, sharedMemorySize: int64, unsharedDataSize: int64, unsharedStackSize: int64, minorPageFault: int64, majorPageFault: int64, swappedOut: int64, fsRead: int64, fsWrite: int64, ipcSent: int64, ipcReceived: int64, signalsCount: int64, voluntaryContextSwitches: int64, involuntaryContextSwitches: int64);
    readonly userCPUTime: int64;
    readonly systemCPUTime: int64;
    readonly maxRSS: int64;
    readonly sharedMemorySize: int64;
    readonly unsharedDataSize: int64;
    readonly unsharedStackSize: int64;
    readonly minorPageFault: int64;
    readonly majorPageFault: int64;
    readonly swappedOut: int64;
    readonly fsRead: int64;
    readonly fsWrite: int64;
    readonly ipcSent: int64;
    readonly ipcReceived: int64;
    readonly signalsCount: int64;
    readonly voluntaryContextSwitches: int64;
    readonly involuntaryContextSwitches: int64;
}

export class MemoryUsage {
    constructor(rss: int64, heapTotal: int64, heapUsed: int64, external: int64, arrayBuffers: int64);
    readonly rss: int64;
    readonly heapTotal: int64;
    readonly heapUsed: int64;
    readonly external: int64;
    readonly arrayBuffers: int64;
}

export class CpuUsage {
    constructor(user: int64, system: int64);
    readonly user: int64;
    readonly system: int64;
}

export class ProcessEnv {
    constructor(handle: owned<ProcessEnvHandle>);
    get(name: string): string | null;
    has(name: string): boolean;
    set(name: string, value: string): void;
    unset(name: string): void;
    names(): string[];
}

export function argv(): string[];
export function execArgv(): string[];
export function execPath(): string;
export function cwd(): string;
export function chdir(directory: string): void;
export function env(name: string): string | null;
export function environment(): ProcessEnv;
export function exit(code: int32): never;
export function exitCode(): int32 | null;
export function setExitCode(code: int32 | null): void;
export function pid(): int32;
export function ppid(): int32;
export function platform(): string;
export function arch(): string;
export function version(): string;
export function versions(): Map<string, string>;
export function release(): string;
export function title(): string;
export function setTitle(title: string): void;
export function uptime(): float64;
export function hrtime(): int64;
export function memoryUsage(): MemoryUsage;
export function cpuUsage(): CpuUsage;
export function cpuUsage(previous: CpuUsage): CpuUsage;
export function threadCpuUsage(): CpuUsage;
export function threadCpuUsage(previous: CpuUsage): CpuUsage;
export function resourceUsage(): ResourceUsage;
export function availableMemory(): int64;
export function constrainedMemory(): int64;
export function stdout(): WriteStream;
export function stderr(): WriteStream;
export function stdin(): ReadStream;
export function emitWarning(warning: string): void;
export function emitWarning(warning: string, type: string): void;
export function emitWarning(warning: string, type: string, code: string): void;
export function emitWarning(warning: string, options: WarningOptions): void;
export function emitWarning(warning: Error): void;
export function emitWarning(warning: Error, options: WarningOptions): void;
export function onWarning(listener: owned<(warning: Error, type: string, code: string | null, detail: string | null) => void>): origins<EventSubscription, listener>;
export function abort(): never;
export function getuid(): uint32;
export function geteuid(): uint32;
export function getgid(): uint32;
export function getegid(): uint32;
export function getgroups(): uint32[];
export function setuid(id: uint32): void;
export function setuid(user: string): void;
export function seteuid(id: uint32): void;
export function seteuid(user: string): void;
export function setgid(id: uint32): void;
export function setgid(group: string): void;
export function setegid(id: uint32): void;
export function setegid(group: string): void;
export function setgroups(groups: uint32[]): void;
export function setgroups(groups: string[]): void;
export function initgroups(user: string, extraGroup: uint32): void;
export function initgroups(user: string, extraGroup: string): void;
export function initgroups(user: uint32, extraGroup: uint32): void;
export function initgroups(user: uint32, extraGroup: string): void;
export function kill(pid: int32, signal: string): boolean;
export function onExit(listener: owned<(code: int32) => void>): origins<EventSubscription, listener>;
export function onBeforeExit(listener: owned<(code: int32) => void>): origins<EventSubscription, listener>;
export function onUncaughtException(listener: owned<(message: string, code: string) => void>): origins<EventSubscription, listener>;
export function onUnhandledRejection(listener: owned<(message: string) => void>): origins<EventSubscription, listener>;
export function onSignal(signal: string, listener: owned<() => void>): origins<EventSubscription, listener>;
export function umask(): uint32;
export function umask(mask: uint32): uint32;
```

### JavaScript implementation

`initGroups` takes the user and group each as `string | uint32`. The
platform accepts either name or number independently.

`src/process/host.js` adapts the live environment, process events, warnings
and terminal data. The environment, event and warning declarations in
`src/process.ts` use `src/process/host.d.ts`. The stream declarations in
`src/process/native.ts` use `src/process/native-host.d.ts`.
`src/process/native-host.js` re-exports their implementations from
`src/process/host.js`.

| Native export | Why it is not expressible by the description | Rules facts |
| --- | --- | --- |
| `readEnvironment(name)` | Reads a live arbitrary-key environment entry without exposing the environment object | `fails: false`, `reenters: false`, `thread: "program"` |
| `writeOut(text)` / `writeError(text)` | Synchronous text to process stdout/stderr for `WriteStream.write(text): void` | `fails: true`, `reenters: false`, `thread: "program"` |
| `environmentNames()` | Returns a copied key list; the environment object is not in the public form | `fails: false`, `reenters: false`, `thread: "program"` |
| `setEnvironment(name, value)` / `removeEnvironment(name)` | Assigns/deletes arbitrary text keys in the live environment; descriptions have no dynamic keyed mutation form | `fails: true`, `reenters: false`, `thread: "program"` |
| `onExitNative` / `onBeforeExitNative` / `onUncaughtNative` / `onUnhandledNative` / `onSignalNative(signal, listener)` | Node event argument arrays are `Unknown[]`; bridge extracts typed code/message and returns an unsubscribe closure | `fails: true` for signal registration, false otherwise, `reenters: false`, `thread: "program"`, `calls` later, `accepts: native` |
| `stdoutIsTTY()` / `stderrIsTTY()`, `stdoutColumns()` / `stdoutRows()`, `stderrColumns()` / `stderrRows()` | Reads live platform terminal flags and dimensions; absence maps to `null` | `fails: false`, `reenters: false`, `thread: "program"` |
| `stdinIsTTY()` | Reads the platform input terminal flag | `fails: false`, `reenters: false`, `thread: "program"` |
| `onOutputResize(isError, listener)` | Attaches the fixed `resize` event to the selected process output stream and returns an unsubscribe closure | `fails: false`, `reenters: false`, `thread: "program"`, `calls` later, `accepts: native` |
| `emitWarningNative(warning, isError, type, code, detail)` / `onWarningNative(listener)` | Builds Node's warning options record and extracts the Error fields and type/code/detail from warning event arguments | `fails: true` for emit and `false` for subscription, `reenters: false`, `thread: "program"`, `calls` later on listener, `accepts: native` |

The program imports the simple `process` operations from their platform
descriptions, including pid, argv, cwd, chdir, uptime and exit. The internal
adapter projects platform records into typed snapshots, handles optional
host functions and exposes the live standard streams. It keeps no duplicate
terminal state. The standard output sink borrows the descriptor. Its close
and end operations detach the wrapper. Both views share the same Writable
and `writableEnded()` reads the stream's end request flag. A callback
subscription uses EventSubscription and its native remover.
An existing signal can still reject listener registration. The adapter
preserves the platform error code, including EINVAL. Nothing runs at import.

Use `subscribe` for process events through exit and for stream events
through source close. Subscription close ends its own captured listener
once, including when another wrapper keeps the underlying stream open.
Check captured values for a signal, warning, drain and resize without
emitting an event. Also check input and output errors, uncaught exceptions
and rejections. A rejected registration ends the callback before returning
the error.

### Behavior and contract

- `WriteStream.write(text): void` is synchronous. Asynchronous writers use the byte overload with `Task<void>` and `writable()` returns the shared `node:stream` `Writable` over the same process output. `write` takes `owned<uint8[]>` because the platform may keep the buffer until flush; the shared stream adapter retains the owned bytes until completion.
- **No process-wide close on stdio.** `WriteStream.close()` and `end()` affect only that wrapper: they stop new writes after pending work, `isClosed()`/`writableEnded()` report the wrapper state, and the process's own stdout/stderr descriptors stay open for the rest of the program. A shared `Writable` obtained from `writable()` follows the same rule; closing it does not close process stdout/stderr. `stdin()` returns a `ReadStream` wrapper over the shared `Readable`; closing that wrapper does not close process stdin. Writing after close fails with `ERR_STREAM_DESTROYED`. `close()` is synchronous and idempotent.
- `stdin()` is lazy and creates no handle at import. `ReadStream`'s constructor accepts only the internal handle type from `src/process/native.ts`. `ReadStream.read(): Task<uint8[] | null>` returns `null` only at EOF; `readText()` decodes UTF-8 incrementally across chunks. `stdout()`/`stderr()` return `WriteStream` wrappers; `writable()` yields the shared stream type and `readable()` yields the shared readable.
- `WriteStream.isTTY()` is true when the underlying output is a terminal. `columns()` and `rows()` return the live terminal width and height in cells as `uint32`, or `null` when the output is not a TTY or reports no size. `onResize` subscribes to the output stream's `resize` event and returns `EventSubscription`; closing the subscription stops future calls. Non-TTY outputs emit no resize.
- `ReadStream` and `WriteStream` are also exported by [node:tty](../io/tty.md).
  The input reports raw mode and can change it on a terminal. The output
  supports terminal dimensions, color depth and cursor control. The stream
  views are for byte I/O. They do not expose terminal state.
  Closing a wrapper leaves the descriptor and raw mode owned by the process.
- `WarningOptions` fields default to `null`: `type` null uses Node's default warning type, `code` and `detail` null mean absent. `emitWarning` delivers each warning to registered `onWarning` listeners on the program thread as an `Error` message plus the resolved type, code or `null`, and detail or `null`. Node's built-in warning reporter runs before user listeners even if a listener is present. A listener installed during delivery first sees the next warning. An Error argument supplies its own name, code and detail, ignoring the supplied options. Wrong option types fail with `ERR_INVALID_ARG_TYPE`, invalid text fails with `ERR_INVALID_ARG_VALUE`, and a listener failure is observed without becoming an unobserved rejection.
- `resourceUsage()` returns a copied snapshot whose CPU times are microseconds, `maxRSS` is kilobytes and size fields are bytes; fault, I/O, IPC, signal and context-switch fields are counts. `availableMemory()` and `constrainedMemory()` return bytes as `int64`; `constrainedMemory()` returns `0` when the platform reports no memory constraint. `threadCpuUsage()` returns the current thread's microsecond user/system snapshot and `threadCpuUsage(previous)` subtracts the previous snapshot in the same way as `cpuUsage`. Values beyond the checked `int64` range fail with `ERR_OUT_OF_RANGE`.
- `getuid`, `geteuid`, `getgid`, `getegid` return current `uint32` ids and `getgroups` returns a copied `uint32[]`. `setuid`, `seteuid`, `setgid`, `setegid` accept a `uint32` id or a user/group name, `setgroups` accepts ids or names, and `initgroups` accepts a user id or name plus a group id or name. Each changes the process credentials or throws Node's or the platform's `Error` with its code at the start; no wrapper-invented `ENOSYS` is promised.
- `abort()` follows the `exit` thread rule: outside the first thread it fails with `ERR_WORKER_UNSUPPORTED_OPERATION`; on the first thread it terminates the program with the platform abort signal and never returns.
- `validateSignal` in `process/events.ts` checks membership in the host signal table. On POSIX hosts the standard names include `SIGINT`, `SIGTERM`, `SIGKILL`, `SIGQUIT`, `SIGHUP`, `SIGSTOP`, `SIGCONT`, `SIGPIPE`, `SIGUSR1` and `SIGUSR2`. Other names such as `SIGWINCH` and `SIGBREAK` depend on the host. Both `kill` and `onSignal` require the exact name. Child operations allow the case variants that Node accepts. An unknown name fails with `ERR_UNKNOWN_SIGNAL`. Node can reject a known signal as uncatchable.
- Calling `exit` outside the first thread fails with `ERR_WORKER_UNSUPPORTED_OPERATION`. On the first thread it terminates the program and never returns. `setExitCode(null)` clears the value; `exitCode()` reads it.
- `hrtime()` returns nanoseconds as `int64` from an arbitrary monotonic origin; the value fits `int64` for a process lifetime and is not truncated. `memoryUsage()` values are bytes as `int64`; `cpuUsage()` values are microseconds as `int64`; `cpuUsage(previous)` subtracts the previous snapshot as Node does. A value beyond the `int64` checked range fails with `ERR_OUT_OF_RANGE`.
- `versions()` is a copied `Map`; changing it does not change the process. `environment()` returns the live environment through `ProcessEnv`: `get` returns `null` when absent, `has` checks presence including an empty value, `set` stores text, `unset` removes it, and `names()` returns a copied key list. Keys and values are text. NUL in either fails with `ERR_INVALID_ARG_VALUE` because Node truncates at NUL and can access a different variable or store a different value. `env(name)` reads the same live environment.
- Event registration returns `EventSubscription`; `close()` removes only the registered listener and is idempotent; `isClosed()` reports it. An unknown signal cannot register an inert listener. There is no shared emitter object, no string event dispatch and no `Unknown[]` argument. Listeners are `owned` callbacks that run on the program thread and are not called after their subscription is closed. `onUncaughtException` installs a listener and delivers the error message and code; Node's process behavior when no listener is installed is unchanged.
- `umask()` reads the current mask and `umask(mask)` sets it, returning the previous mask as Node does. On Windows the result or error is Node's; no wrapper-invented `ENOSYS` is promised.
- Errors are `Error` values whose message starts with the Node or platform code (`ENOENT`, `EACCES`, `ERR_INVALID_ARG_TYPE`, `ERR_INVALID_ARG_VALUE`, `ERR_OUT_OF_RANGE`, `ERR_WORKER_UNSUPPORTED_OPERATION`, `ERR_UNKNOWN_SIGNAL`, `ERR_INVALID_STATE`, `ERR_TTY_INIT_FAILED`, `ENOTTY`). No message text is parsed to build codes.

### Omissions

- `process.report`, diagnostic report records, `process.debugPort` and inspector entry points: `inspector` and `inspector/promises` are excluded by `docs/scope.md`; report objects are open host records with no closed typed field set.
- `process.connected`, `process.channel`, IPC, `process.send`, `process.disconnect`: the form has no raw channel handle or arbitrary serialized value; typed child-process and worker messages carry portable data.
- `process.dlopen`, `process.binding`, `process._linkedBinding`, `process.setUncaughtExceptionCaptureCallback`: the first three require native libraries or raw host handles that the form forbids; the capture callback is a Node execution-context hook with no portable equivalent.
- `process.setSourceMapsEnabled`, `process.noDeprecation`/`traceDeprecation`/`throwDeprecation`: source maps depend on the module loader excluded in `docs/scope.md` (`module`), and deprecation flags are host runtime flags rather than values of this library.
- `process.stdio`, raw file descriptors and `process.stdin.fd`: raw descriptors are platform handles, which the public form cannot contain.
- `process.getActiveResourcesInfo`: `docs/scope.md` excludes `async_hooks` and resource-graph inspection because a portable task has no Node resource identity.
- `process.features`, `process.allowedNodeEnvironmentFlags`, `process.permission` and `process.execve`: these expose host-defined capability keys, a runtime policy graph or process-image replacement with no closed typed value or return to the caller.
- Process events other than the listed ones (`rejectionHandled`, `multipleResolves`, `newListener`/`removeListener`): the form has no string event dispatch or shared emitter object; typed `on*` subscriptions are the event surface.

### Tests

The installed clients in `contract/cases/process/` are `env.ts`,
`handles.ts`, `snapshots.ts`, `values.ts` and `warnings.ts`. `test/platform/process.mjs` supplies the identity,
status and live host checks as installed clients. The test requirements include the
following checks.

- Check argv text, cwd and chdir round trips and ENOENT. Exercise absent
  and empty environment values, arbitrary names, child visibility of
  updates and removals, copied name lists and NUL refusal.
- Observe exit codes from a child, worker rejection of exit and abort,
  and the abort signal in a separate child. Verify process and parent
  identifiers, platform, immutable version snapshots and import behavior.
- Write text and bytes to the standard outputs, read input to EOF and
  check errors after closing. Closing each wrapper leaves the process
  descriptor available. Exercise terminal dimensions, resize unsubscribe,
  raw mode and non-terminal errors. On Linux run the installed status
  client in a pseudo-terminal, set the input raw and exit with status
  zero. Compare every saved terminal flag with the state after exit.
  Also check nested exit from an exit listener.
- Verify monotonic time, memory and resource usage, available and
  constrained memory, CPU snapshots and differences, thread CPU time
  and user and group lookup failures.
- Exercise signal rejection and ignored signals, exit notification,
  uncaught exceptions, unhandled rejections, warning options, registration
  during the first warning with delivery on the next five warnings, and
  subscription removal. Compare the POSIX mask round trip and the
  Windows result with Node.

### Construction boundary

The handle inputs of factory-created classes belong to the private module
`src/process/native.ts`. Only this package can name them. The constructor
transfers ownership without exposing a platform object.

The JavaScript implementation takes the exit status, process title,
release name, terminal flags, memory queries and exit events directly
from Node. Typed writes of the exit status accept an int32 or undefined.
The stream wrapper checks for a terminal before changing raw mode.
Terminal dimensions are nullable and converted once in the wrapper.
The CPU queries with a previous snapshot can fail. Both adapters preserve
the Node code, including `ERR_INVALID_ARG_VALUE` for a negative field.
Check both CPU errors, a final incomplete UTF-8 sequence, API errors
on a pipe, stderr listeners and direct exit with an explicit code. A single availability check for POSIX credentials rejects
an absent operation with `ERR_UNSUPPORTED_OPERATION`. A present operation
retains its own failure. In a Node worker the setters are present and
report `ERR_WORKER_UNSUPPORTED_OPERATION`.
The installed `tty/standard.ts` case checks both output dimensions, color capability, cursor
operations and raw mode. The pipe case reads through EOF. A process signal
test targets only the client itself.

A signal-zero existence check for an absent process on Linux must
report ESRCH without delivering a signal.

The status client is run a second time in a Linux child with core dumps
disabled. Its abort path must terminate with SIGABRT. Text writes report
failures on the standard streams. The warning inputs are restricted to
text, Error and string options, so there is no invalid options branch.
Reading the current mask uses the no-argument form, also in a worker.

### Files of process

- `contract/cases/process/streams-release.out`, `contract/cases/process/streams-release.ts`
- `contract/cases/process/warning-release.out`, `contract/cases/process/warning-release.ts`
- `contract/cases/process/signal-release.out`, `contract/cases/process/signal-release.ts`
- `contract/cases/process/env.out`, `contract/cases/process/env.ts`
- `contract/cases/process/handles.out`, `contract/cases/process/handles.ts`
- `contract/cases/process/pipes.out`, `contract/cases/process/pipes.ts`
- `contract/cases/process/snapshots.out`, `contract/cases/process/snapshots.ts`
- `contract/cases/process/values.out`, `contract/cases/process/values.ts`
- `contract/cases/process/variables.out`, `contract/cases/process/variables.ts`
- `contract/cases/process/warnings.out`, `contract/cases/process/warnings.ts`, `contract/cases/process/warnings.warnings`
- `src/process/host.js`, `src/process/host.d.ts`, `src/process.ts`
- `src/process/environment.ts`
- `src/process/events.ts`
- `src/process/native-host.js`, `src/process/native-host.d.ts`, `src/process/native.ts`
- `src/process/streams.ts`
- `src/process/values.ts`

### Process memory by provider

JavaScript exposes Node's memoryUsage() snapshot as MemoryUsage.
Native providers expose memoryUsage.rss() only. They do not report
the JavaScript heap, external allocations or array buffer totals.
