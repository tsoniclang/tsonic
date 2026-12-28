## node:child_process

Product tree:

    src/child_process.ts             public node:child_process
    src/child_process/options.ts     internal: option value conversion and signal validation
    src/process/environment.ts      nullable environment snapshot shared with worker_threads
    src/child_process/native.ts       option, result and exit records
    src/child_process/platform.ts     ChildProcess and stream adoption
    src/child_process/bindings.ts     private launch declarations
    src/child_process/bindings-host.js    process and event bindings
    src/child_process/bindings-host.d.ts  handle identity, failure and callback rules
    contract/cases/child_process/            installed programs
    test/platform/echo.mjs                    local child fixture copied by test/support/run.mjs

The private options, native and platform modules are listed in tsonic.json. Use the existing stream and event modules directly. Text and byte result names stand for Node's encoding-dependent result types. The wait operation expresses the task for the exit or failure event.

```ts
export class ExecFileOptions {
    constructor();
    cwd: string | null;
    env: Map<string, string> | null;
    timeout: uint32 | null;
    maxBuffer: uint32 | null;
    killSignal: string | null;
    shell: boolean | string | null;
    windowsHide: boolean | null;
    windowsVerbatimArguments: boolean | null;
}

export class SpawnOptions {
    constructor();
    cwd: string | null;
    env: Map<string, string> | null;
    stdin: string | null;
    stdout: string | null;
    stderr: string | null;
    detached: boolean | null;
    shell: boolean | string | null;
    windowsHide: boolean | null;
    windowsVerbatimArguments: boolean | null;
    timeout: uint32 | null;
    killSignal: string | null;
}

export class ExecFileSyncOptions {
    constructor();
    cwd: string | null;
    env: Map<string, string> | null;
    timeout: uint32 | null;
    maxBuffer: uint32 | null;
    killSignal: string | null;
    shell: boolean | string | null;
    windowsHide: boolean | null;
    windowsVerbatimArguments: boolean | null;
}

export class SpawnSyncOptions {
    constructor();
    cwd: string | null;
    env: Map<string, string> | null;
    input: uint8[] | null;
    stdin: string | null;
    stdout: string | null;
    stderr: string | null;
    timeout: uint32 | null;
    maxBuffer: uint32 | null;
    killSignal: string | null;
    shell: boolean | string | null;
    detached: boolean | null;
    windowsHide: boolean | null;
    windowsVerbatimArguments: boolean | null;
}

export class ExecResult {
    constructor(stdout: string, stderr: string, exitCode: int32 | null, signal: string | null);
    readonly stdout: string;
    readonly stderr: string;
    readonly exitCode: int32 | null;
    readonly signal: string | null;
}

export class ExecFileBytesResult {
    constructor(stdout: owned<uint8[]>, stderr: owned<uint8[]>, exitCode: int32 | null, signal: string | null);
    readonly stdout: uint8[];
    readonly stderr: uint8[];
    readonly exitCode: int32 | null;
    readonly signal: string | null;
}

export class SpawnSyncResult {
    constructor(pid: int32 | null, status: int32 | null, signal: string | null, stdout: owned<uint8[]>, stderr: owned<uint8[]>, errorCode: string | null);
    readonly pid: int32 | null;
    readonly status: int32 | null;
    readonly signal: string | null;
    readonly stdout: uint8[];
    readonly stderr: uint8[];
    readonly errorCode: string | null;
}

export class ChildExit {
    constructor(exitCode: int32 | null, signal: string | null);
    readonly exitCode: int32 | null;
    readonly signal: string | null;
}

export class ChildProcess {
    constructor(handle: owned<ChildProcessHandle>);
    readonly stdin: Writable | null;
    readonly stdout: Readable | null;
    readonly stderr: Readable | null;
    readonly pid: int32 | null;
    killed(): boolean;
    exitCode(): int32 | null;
    signalCode(): string | null;
    wait(): Task<ChildExit>;
    kill(signal: string): boolean;
    ref(): void;
    unref(): void;
    onExit(listener: owned<(code: int32 | null, signal: string | null) => void>): origins<EventSubscription, listener>;
    onClose(listener: owned<(code: int32 | null, signal: string | null) => void>): origins<EventSubscription, listener>;
    onError(listener: owned<(error: Error) => void>): origins<EventSubscription, listener>;
    onSpawn(listener: owned<() => void>): origins<EventSubscription, listener>;
}

export function execFile(file: string): Task<ExecResult>;
export function execFile(file: string, options: ExecFileOptions): Task<ExecResult>;
export function execFile(file: string, args: owned<string[]>): Task<ExecResult>;
export function execFile(file: string, args: owned<string[]>, options: ExecFileOptions): Task<ExecResult>;
export function execFileBytes(file: string): Task<ExecFileBytesResult>;
export function execFileBytes(file: string, options: ExecFileOptions): Task<ExecFileBytesResult>;
export function execFileBytes(file: string, args: owned<string[]>): Task<ExecFileBytesResult>;
export function execFileBytes(file: string, args: owned<string[]>, options: ExecFileOptions): Task<ExecFileBytesResult>;
export function execFileSync(file: string): ExecResult;
export function execFileSync(file: string, options: ExecFileSyncOptions): ExecResult;
export function execFileSync(file: string, args: Slice<string>): ExecResult;
export function execFileSync(file: string, args: Slice<string>, options: ExecFileSyncOptions): ExecResult;
export function execFileSyncBytes(file: string): ExecFileBytesResult;
export function execFileSyncBytes(file: string, options: ExecFileSyncOptions): ExecFileBytesResult;
export function execFileSyncBytes(file: string, args: Slice<string>): ExecFileBytesResult;
export function execFileSyncBytes(file: string, args: Slice<string>, options: ExecFileSyncOptions): ExecFileBytesResult;
export function exec(command: string): Task<ExecResult>;
export function exec(command: string, options: ExecFileOptions): Task<ExecResult>;
export function execSync(command: string): ExecResult;
export function execSync(command: string, options: ExecFileSyncOptions): ExecResult;
export function spawn(file: string): ChildProcess;
export function spawn(file: string, options: SpawnOptions): ChildProcess;
export function spawn(file: string, args: Slice<string>): ChildProcess;
export function spawn(file: string, args: Slice<string>, options: SpawnOptions): ChildProcess;
export function spawnSync(file: string): SpawnSyncResult;
export function spawnSync(file: string, options: SpawnSyncOptions): SpawnSyncResult;
export function spawnSync(file: string, args: Slice<string>): SpawnSyncResult;
export function spawnSync(file: string, args: Slice<string>, options: SpawnSyncOptions): SpawnSyncResult;
```

### JavaScript implementation

The public overloads, argument conversion, result records and decoding
are shared by both providers. The platform module supplies `ChildProcess`. The private bindings own
`spawnProcess`, `spawnSyncProcess` and `execFileNative`. The root only
re-exports the public class. The four option forms build the same private `NativeOptions` snapshot.
The environment is copied after validating the requested signal. Keep
the environment map outside the scalar settings until that step.

Node's child-process event arguments and options need a typed native file. One private handle holds the process and its exit promise. Register once on spawn, remember a start failure for any later wait and remove the exit listener when a start fails. An error after the child starts is an error event. It cannot replace the eventual exit. Each wait reads the same completion and gets its own ChildExit. A listener owns its subscription callback through the removal closure.

Use a single typed synchronous spawn result for all sync forms. Preserve stdout and stderr as bytes. A timeout that terminates the child reports the termination signal. Other native errors keep their platform code even when the operation also sent a signal. In particular synchronous output overflow reports ENOBUFS on Node. The async platform operation yields a promise of the corresponding output and exit status. The library performs text decoding.

### Behavior and contract

- `execFile` and `exec` return a `Task` and never throw at the call. A child that starts and exits with a non-zero code completes the task normally with `stdout`, `stderr`, `exitCode` and `signal`. A child that cannot start fails inside the task with the platform code (`ENOENT`, `EACCES`, `ERR_INVALID_ARG_VALUE`). `maxBuffer` exceeded fails with `ERR_CHILD_PROCESS_STDIO_MAXBUFFER`. `ExecResult` includes `exitCode` and `signal`; `execSync` returns `ExecResult` with the same fields. `ExecFileBytesResult` is the byte-output form; there is no `encoding` option and text output is always decoded as UTF-8 with replacement characters, as Node's default text mode does. The no-argument forms use an empty argument list; the options-only forms take concrete options objects.
- `exec` runs the command through the platform shell. `execFile` uses no shell unless `options.shell` is `true` or a shell path. `shell: false` or `null` disables the shell, `shell: true` uses the platform default shell, and non-empty text `shell` names that shell executable; an empty shell string also disables shell execution, even for `exec` and `execSync` on Node 26.13.1. The shell receives the command and args as Node does.
- `execFileSync` and `execSync` return the result for a non-zero exit (`exitCode` set, `signal` null); they fail with the platform code when the process cannot start or `maxBuffer` is exceeded. `spawnSync` returns `SpawnSyncResult` in all cases after validation: a non-zero exit has `status` set and `errorCode: null`; a start failure has `status: null`, `signal: null`, empty arrays and `errorCode` set; maxBuffer failure sets `errorCode` to the platform code (`ENOBUFS` on Node). `spawnSync` returns owned `uint8[]` output and reads `options.input` synchronously; the input array is not retained after return and no `Slice` is stored in the options class.
- `env` maps text keys to text values; `null` inherits the current process environment. The map is copied at call time. A NUL in a key or value fails with `ERR_INVALID_ARG_VALUE` to prevent truncation of environment entries. `cwd` must be a directory; missing gives `ENOENT`, a file gives `ENOTDIR`.
- `timeout` is milliseconds and sends `killSignal` after that time; the result reports the signal and partial output. `killSignal` and `kill` use the host signal names in [node:process](process.md), case-insensitively. An unknown name fails with `ERR_UNKNOWN_SIGNAL`. `maxBuffer` is bytes and defaults to Node's value when `null`; the host validates the requested size. `windowsVerbatimArguments` is a boolean passed to Node for its platform quoting rule.
- For `spawn` and `spawnSync`, `stdin`, `stdout` and `stderr` are chosen separately. Each is `"pipe"`, `"ignore"`, `"inherit"` or `null` (which means `"pipe"`); other text fails with `ERR_INVALID_ARG_VALUE`. `ipc` needs an IPC handle outside this form. Node 26.13.1 can terminate the host on a synchronous `overlapped` stream on Linux. For `spawn`, a `pipe` is exposed through the shared streams: `stdin` is `Writable`, `stdout` and `stderr` are `Readable`. With `"ignore"` or `"inherit"`, the corresponding field is `null`. Inherited stdio shares the process's own handles and never closes them when a wrapper is closed. All nullable pipe fields are checked by the caller before reading or writing.
- Shared stream contract: `Readable.read(): Task<uint8[] | null>` returns `null` only at EOF; `Writable.write(data: owned<uint8[]>)`, `write(data: string)` and `end()` return `Task<void>`; `close(): void` is explicit and `isClosed(): boolean` reports it. Writes after close fail with `ERR_STREAM_DESTROYED`. Closing a wrapper never closes process-wide stdio. `src/child_process/platform.ts` imports the shared factories directly from `src/stream/platform.ts`.
- Child processes are created only when `spawn`/`exec*` is called; nothing runs at import. `spawn` creates the child synchronously and returns the handle. Listener methods return `node:events` `EventSubscription`; closing the subscription removes only that listener. Callbacks run on the program thread and are not called after their subscription is closed. `wait()` resolves to `ChildExit` on exit and fails with the platform code if the process cannot start; a non-zero exit is a normal result, not a failure.
- `kill` validates the signal and returns `false` when the process has already exited. `pid` is `null` before start or after start failure. `exitCode()`/`signalCode()` read the final values after exit and `null` before.
- Paths, arguments, environment and shell choice are text. Bytes are only pipe I/O and raw sync output/input; ownership follows `Slice` for the synchronous `spawn`/`spawnSync`/`execFileSync` arguments and `owned<uint8[]>` for bytes retained by an asynchronous call. Errors are `Error` with the platform or Node code at the start.

### Omissions

- `fork`, `ChildProcess.channel`, `ChildProcess.connected`, `disconnect`, `send`, IPC serialization and `ipc` stdio entries: these require a raw channel handle and arbitrary serialized values; worker threads cover portable typed message passing.
- `stdio` array entries, file descriptors, `passFds` and `stdio` stream objects: raw descriptors and platform stream objects are not in the public form; the separate `stdin`/`stdout`/`stderr` choices cover pipe, ignore and inherit.
- `abort`/`AbortSignal` options, callback forms of `execFile`/`spawn` and `serialization`: the library has no user-defined cancellation runtime, async results are `Task` only, and arbitrary object serialization has no closed value type.
- Numeric `killSignal` values are host-dependent. The typed form uses names.
- Encodings other than UTF-8 text and raw bytes: the form has UTF-8 text and raw bytes only.
- `execFileSync`/`execSync` streaming output and `SpawnSyncResult.output` descriptor array: the synchronous result form is complete owned text or bytes, with no mixed per-descriptor record.
- `ChildProcess.stdio` and `ChildProcessWithoutNullStreams`/`ChildProcessByStdio` distinct classes: the form has one `ChildProcess` with nullable pipe accessors and no duplicate class aliases.

### Required scenarios for `contract/cases/child_process`

`child-exec-file-text`, `child-exec-file-bytes-output`, `child-exec-file-no-args`, `child-exec-file-options-only`, `child-exec-file-args-quoting`, `child-exec-file-nonzero-exit-code`, `child-exec-file-nonzero-result`, `child-exec-file-missing-error`, `child-exec-file-cwd-missing`, `child-exec-file-env-map`, `child-exec-file-env-inherit`, `child-exec-file-env-nul-error`, `child-exec-file-timeout-signal`, `child-exec-file-maxbuffer-error`, `child-exec-shell-command`, `child-exec-file-no-shell`, `child-shell-path`, `child-shell-empty-disabled`, `child-exec-file-sync-text`, `child-exec-file-sync-bytes`, `child-exec-file-sync-no-args`, `child-exec-file-sync-nonzero-exit-code`, `child-exec-sync-exit-code`, `child-spawn-no-args`, `child-spawn-options-only`, `child-spawn-pipes-stream-read`, `child-spawn-stdin-write-bytes`, `child-spawn-stdin-write-text`, `child-spawn-stdin-end`, `child-spawn-stderr-read`, `child-spawn-nonzero-wait-exit`, `child-spawn-wait-exit`, `child-spawn-wait-start-error`, `child-spawn-exit-event`, `child-spawn-close-event`, `child-spawn-error-event`, `child-spawn-event-subscription-close`, `child-spawn-kill-signal`, `child-spawn-kill-invalid`, `child-spawn-stdin-ignore-null-pipe`, `child-spawn-stdout-ignore-null-pipe`, `child-spawn-stderr-inherit-null-pipe`, `child-spawn-per-stream-choices-invalid`, `child-windows-verbatim-option`, `child-spawn-sync-input-bytes`, `child-spawn-sync-status`, `child-spawn-sync-spawn-error`, `child-spawn-sync-maxbuffer-error`, `child-stdio-close-not-process-wide`, `child-no-import-side-effect`.


### Construction boundary

The handle inputs of factory-created classes belong to the private module
`src/child_process/bindings.ts`. Only this package can name them. The constructor
transfers ownership without exposing a platform object.

For spawnSync, execFileSync and execFile, let a grandchild inherit both
output pipes. Test timeout and output overflow separately. Each call
must finish before that grandchild exits and retain the expected signal,
partial output or overflow error.

A client stops only a child that it starts, verifies the exit signal,
and checks that a repeated kill after exit reports false.

Check byte input, an argument slice, a timeout with a signal, an invalid
file name at spawn and at await, and the absence of an exit code before exit.
Node supplies an error code for failed starts and rejected options.

The test runner sets `TSONIC_TEST_NODE` to its absolute Node executable.
Both targets use this only for external Node fixtures such as `echo.mjs`.
Executable names, working directory, limits and streams are passed through
the public API. Check plain processes with `/bin/cat`, `/usr/bin/printf`
and `/bin/sh` as well. Use `/usr/bin/true` for the overloads and find
`dd` on PATH for the blocked writer. Check a changed directory against
the full path of the fixture's `src` folder. The shell search path must
include `/bin` on macOS. Cover a full input pipe while both output pipes
are busy, an environment PATH, delayed close after exit and both output
limits. Wait explicitly for each expected listener before main returns.

### Files of child_process

- `contract/cases/child_process/execfile.out`, `contract/cases/child_process/execfile.ts`
- `contract/cases/child_process/inherited.out`, `contract/cases/child_process/inherited.ts`
- `contract/cases/child_process/input.out`, `contract/cases/child_process/input.ts`
- `contract/cases/child_process/duplex.out`, `contract/cases/child_process/duplex.ts`
- `contract/cases/child_process/missing.out`, `contract/cases/child_process/missing.ts`
- `contract/cases/child_process/option-values.out`, `contract/cases/child_process/option-values.ts`
- `contract/cases/child_process/options.out`, `contract/cases/child_process/options.ts`
- `contract/cases/child_process/overflow.out`, `contract/cases/child_process/overflow.ts`
- `contract/cases/child_process/overloads.out`, `contract/cases/child_process/overloads.ts`
- `contract/cases/child_process/spawn.out`, `contract/cases/child_process/spawn.ts`
- `contract/cases/child_process/sync.out`, `contract/cases/child_process/sync.ts`
- `src/child_process.ts`
- `src/child_process/native.ts`
- `src/child_process/options.ts`
- `src/child_process/bindings-host.js`, `src/child_process/bindings-host.d.ts`, `src/child_process/bindings.ts`
- `src/child_process/platform.ts`
