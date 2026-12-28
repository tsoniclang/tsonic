## node:worker_threads

Product tree:

    src/worker_threads.ts               public node:worker_threads
    src/worker_threads/options.ts       internal: WorkerOptions/ResourceLimits conversion
    src/process/environment.ts           nullable environment snapshot shared with child_process
    src/worker_threads/native.ts          private handle and record types
    src/worker_threads/native.rules.json  handle identities
    src/worker_threads/platform.ts        provider functions
    src/worker_threads/platform.mjs                platform operations and typed message delivery
    src/worker_threads/platform.rules.json         input, callback and failure facts
    contract/cases/worker_threads/               installed clients, including a compiled worker

The options and native modules are private. Use the existing stream adapters and EventSubscription directly.

```ts
export class ResourceLimits {
    constructor();
    maxOldGenerationSizeMb: uint32 | null;
    maxYoungGenerationSizeMb: uint32 | null;
    codeRangeSizeMb: uint32 | null;
    stackSizeMb: uint32 | null;
}

export class WorkerOptions {
    constructor();
    execArgv: string[] | null;
    env: Map<string, string> | null;
    argv: string[] | null;
    resourceLimits: ResourceLimits | null;
    stdin: boolean | null;
    stdout: boolean | null;
    stderr: boolean | null;
    workerData: string | uint8[] | null;
    name: string | null;
}

export class Worker {
    constructor(filename: string);
    constructor(filename: string, options: WorkerOptions);
    postMessage(data: string | uint8[]): void;
    postMessage(data: string | uint8[], port: MessagePort): void;
    terminate(): Task<int32>;
    ref(): void;
    unref(): void;
    threadId(): int32;
    resourceLimits(): ResourceLimits;
    threadName(): string | null;
    readonly stdin: Writable | null;
    readonly stdout: Readable;
    readonly stderr: Readable;
    onMessage(listener: owned<(message: owned<string | uint8[]>, ports: owned<MessagePort[]>) => void>): origins<EventSubscription, listener>;
    onMessageError(listener: owned<(error: Error) => void>): origins<EventSubscription, listener>;
    onError(listener: owned<(error: Error) => void>): origins<EventSubscription, listener>;
    onExit(listener: owned<(code: int32) => void>): origins<EventSubscription, listener>;
    onOnline(listener: owned<() => void>): origins<EventSubscription, listener>;
}

export class MessagePort {
    constructor(handle: owned<MessagePortHandle>);
    postMessage(worker: WorkerHandle, data: string | uint8[]): void;
    postMessage(data: string | uint8[]): void;
    postMessage(data: string | uint8[], port: MessagePort): void;
    close(): void;
    isClosed(): boolean;
    start(): void;
    onMessage(listener: owned<(message: owned<string | uint8[]>, ports: owned<MessagePort[]>) => void>): origins<EventSubscription, listener>;
    onMessageError(listener: owned<(error: Error) => void>): origins<EventSubscription, listener>;
    onClose(listener: owned<() => void>): origins<EventSubscription, listener>;
}

export class MessageChannel {
    constructor();
    readonly port1: MessagePort;
    readonly port2: MessagePort;
}

export class BroadcastChannel {
    constructor(name: string);
    name(): string;
    postMessage(data: string | uint8[]): void;
    close(): void;
    isClosed(): boolean;
    onMessage(listener: owned<(message: owned<string | uint8[]>) => void>): origins<EventSubscription, listener>;
    onMessageError(listener: owned<(error: Error) => void>): origins<EventSubscription, listener>;
}

export function isMainThread(): boolean;
export function threadId(): int32;
export function parentPort(): MessagePort | null;
export function workerData(): string | uint8[] | null;
```

### JavaScript implementation

The JavaScript adapter is `src/worker_threads/platform.ts` with a native
file and rules beside it. The public module imports these functions.
Pin the public wrappers, worker options and records on the other target.
Keep the private handle declarations with their provider. Use `argv()[1]`
for a test that launches another invocation of the same entry. The V8
limit check belongs to `test/platform/worker-limits.ts`. The common
programs exercise each field, explicit waits and worker communication.

The reader omits WorkerOptions and describes untyped messages. The native file passes
typed options to Worker, reads the three stream handles at construction and returns
the effective resource limits by value. Node clones the borrowed message or worker
data while the call is active. Node clones the entire underlying buffer.
Before starting a worker or posting to a worker, port or broadcast channel,
copy a partial byte view into an array of exactly its visible length.
This excludes storage from a pool or spare list capacity. Pass through
text and byte arrays that already cover their buffer.
The event callback owns its message and its list of transferred endpoints. Each
additional owner receives separate bytes. A private symbol on the native endpoint identifies its one handle.
Every alias reads the same close and transfer state. A single native close
listener updates the handle. The receiver of a transfer gets a new endpoint. Each registration owns a listener through
its removal closure, accepts failure at the native boundary and runs on the
program thread. Termination returns a promise for the target to convert.

A Worker message event supplies only the payload. To transfer a port from
parentPort to the parent, post the record `{ data, port }` with that same port
in the transfer list. A JavaScript worker can send this record too. Ordinary
messages keep their original value. Other MessagePorts carry the ports in
`MessageEvent.ports`, including when a Worker sends to its child. A private
WorkerHandle as the first input of the port overload lets Worker transfer
a port without exposing a getter. Clients cannot supply that input.

### Behavior and contract

- On JavaScript a worker entry is a JavaScript module file path passed to `new Worker(filename, options)`. It is not a built-in Tsonic thread and not an `eval` code string. The language's own threads do not replace worker JS entry files; this module loads a real JS entry file, as Node does. `filename` is absolute or relative to the current working directory; a missing or unreadable file is reported through `onError` with the platform code (and then the exit event), not thrown from `new Worker`. `new Worker` creates the worker only when called. `options.eval` is omitted, not simulated.
- `isMainThread()` and `threadId()` are functions because their values exist only at run time; `isMainThread()` is true on the first thread and false in a worker. `parentPort()` is the worker's message port and `null` on the first thread. `workerData()` reads the typed data given to this worker and returns text, owned bytes or `null`. Nothing runs at import.
- `WorkerOptions` arrays and bytes are borrowed until construction returns (`execArgv`, `argv`, `workerData`); `env` is a text map copied at call time, `null` inherits the current environment. `argv` entries are text. `name` is copied text or `null`. `resourceLimits` fields are optional (`uint32 | null`, null means Node's default). Node flag text in `execArgv` is validated by Node and its code is preserved. `stdin`/`stdout`/`stderr` are `boolean | null`; null uses Node's default. `resourceLimits()` returns a copied `ResourceLimits` of the worker's effective limits, so changing it does not change the worker; `threadName()` returns the configured name or `null`.
- The value in workerData is either text, independent bytes or null. Both non-null forms are delivered by value.
- Messages are text or bytes only. `postMessage` copies bytes before returning; the sender may reuse its input. `onMessage` is one method on `Worker`, `MessagePort` and `BroadcastChannel`: it receives `message: owned<string | uint8[]>` (owned bytes for a byte message). Worker and port listeners also receive `ports: owned<MessagePort[]>`, empty when no port was transferred. An unsupported structured-clone value sent by a plain JS entry is never exposed as an `Unknown` value. The `postMessage(data, port)` overloads transfer one port: ownership moves to the receiver, the sender port is closed and later uses fail with `ERR_CLOSED_MESSAGE_PORT`. Listeners return `EventSubscription`; closing a subscription removes only that listener. After `terminate()` completes, no message listener is called. `MessagePort` must be started with `start()` when required by Node; `parentPort()` is already active.
- `terminate()` returns `Task<int32>` resolving to the worker exit code. A second call fails with `ERR_WORKER_ALREADY_TERMINATED`. Waiting for `onExit` is not required for termination to finish. `exitCode` is available through the `onExit` event; no platform worker object is exposed.
- Streams: `stdin` is a shared `Writable` when `stdin` is true and `null` otherwise. `stdout` and `stderr` are shared `Readable` streams as Node exposes them; with the option off Node forwards their data to the parent process output. The shared contract applies: `Readable.read(): Task<uint8[] | null>` returns `null` only at EOF; `Writable.write(data: owned<uint8[]>)`, `write(data: string)` and `end()` return `Task<void>`; `close(): void` and `isClosed(): boolean` are explicit. Writes after close fail with `ERR_STREAM_DESTROYED`. Closing a wrapper never closes process-wide stdio.
- `MessageChannel` is constructed by the caller and exposes `port1` and `port2` as owned readonly `MessagePort` handles; closing or transferring through either alias affects the same native port. `MessagePort` is supplied by `parentPort()` and `MessageChannel` (its constructor accepts only the internal handle from `src/worker_threads/native.ts`). `close()` is idempotent and makes later posts fail with `ERR_CLOSED_MESSAGE_PORT`; `isClosed()` reports it. `BroadcastChannel` is constructed by the caller with a text name, exposes that name through `name()` because a handle has no visible fields, delivers only within the same process, and has the same close/isClosed rules. No raw port or channel handle is public.
- Errors are `Error` values whose message starts with the Node or platform code. Every `onError` and `onMessageError` callback receives an `Error`, never text or a platform object. Listeners run on the program thread; their arguments are typed values, never `Unknown` or raw platform objects.

### Omissions

- Arbitrary structured clone (`workerData`/`postMessage` of objects, arrays, maps, errors), `SharedArrayBuffer`, `Atomics`, transferable `ArrayBuffer` entries, `markAsUntransferable` and `workerData` of any type: the form has no arbitrary object tree, shared memory or `Symbol`; text, owned bytes and transferred `MessagePort` handles carry portable data. A plain JS entry may still send other values to Node, but the wrapper never converts them into public values.
- `WorkerOptions.eval`, `eval` code strings, `SHARE_ENV`, `trackUnmanagedFds`: `eval` evaluation belongs to the JS contexts excluded by `docs/scope.md` (`vm`, `module`); `SHARE_ENV` is a `Symbol` and shared mutable environment is not in the form; unmanaged file-descriptor tracking is a raw host handle.
- `setEnvironmentData`/`getEnvironmentData`: process-wide values use arbitrary structured clone with no closed value type; explicit options and the process environment replace them.
- `worker.performance`, `cpuUsage`, `getHeapSnapshot`, `getHeapStatistics`, `startCpuProfile`, `startHeapProfile`: heap, CPU and profiling handles belong to `v8`, which `docs/scope.md` excludes, and have no portable value form.
- `receiveMessageOnPort`, `moveMessagePortToContext`, `MessageEvent` objects and `once` helpers: `receiveMessageOnPort` returns dynamic event records with transfer lists; `moveMessagePortToContext` requires JS contexts excluded by `docs/scope.md` (`vm`); `once` duplicates the single `EventSubscription` form.
- `workerData` and `postMessage` numeric/boolean/array primitives beyond text and bytes, and `worker.on('message')` string dispatch: the closed value union is `string | uint8[]` plus transferred ports; the form has no `Unknown` or string event dispatch.

### Required scenarios for `contract/cases/worker_threads`

`worker-is-main-thread`, `worker-thread-id-meaning`, `worker-spawn-text-message`, `worker-spawn-bytes-message`, `worker-message-copy-safety`, `worker-message-union-shape`, `worker-message-error-is-error`, `worker-data-text`, `worker-data-bytes`, `worker-data-both-error`, `worker-options-env`, `worker-options-argv`, `worker-options-exec-argv`, `worker-options-name`, `worker-options-resource-limits-null-defaults`, `worker-resource-limits-read`, `worker-resource-limits-copy`, `worker-thread-name`, `worker-options-stdin-null`, `worker-terminate-code`, `worker-terminate-twice-error`, `worker-exit-event`, `worker-error-event-missing-file`, `worker-stdin-write`, `worker-stdout-read`, `worker-stderr-read`, `worker-stdio-close-not-process-wide`, `worker-broadcast-text`, `worker-broadcast-bytes`, `worker-broadcast-name`, `worker-broadcast-close-error`, `worker-broadcast-is-closed`, `worker-channel-ports-present`, `worker-channel-port-transfer`, `worker-channel-close-alias`, `worker-channel-transfer-sender-closed`, `worker-port-on-message-ports`, `worker-parent-port-null-main`, `worker-parent-port-close-idempotent`, `worker-event-subscription-close`, `worker-no-import-side-effect`.


### Entry points

The caller names an independently built program by its platform path. A
project can supply that path at launch or obtain it relative to its installed
files. On JavaScript this is the emitted entry module. No compilation,
evaluation of supplied source text or resolution of Tsonic module names occurs
inside Worker. An in-program function that should run in parallel uses the
language thread facility. Check a built entry, missing file, failure before
the first message and normal termination.


### Construction boundary

The handle inputs of factory-created classes belong to the private module
`src/worker_threads/native.ts`. Only this package can name them. The constructor
transfers ownership without exposing a platform object.

Check an invalid worker path, posting after exit, effective limits after
exit, returned byte data and port transfer to the parent. A native test
sends unsupported payloads followed by supported ones on each transport
and closes a port or channel during delivery to a second listener.

The constructor without options always has null standard input. Only
the constructor with options needs to inspect the returned input stream.

An accepted Node worker termination resolves on exit or immediately
after exit. The wrapper rejects a repeated outstanding termination
before calling Node. Exiting with a nonzero status still resolves.

The event transport owns each port and broadcast subscription. Use
EventTarget registration for message events, so the transferred ports
are available and registration does not start a stopped message port.
Subscription close releases its callback once. Final port close or
the explicit close of a broadcast channel ends remaining callbacks.
A subscription made after the source has closed ends immediately.
Check captured owners before and after closing both subscriptions
and sources.

### Closing peers

A send to a peer which just closed does not raise a message error.
A send through a handle already marked closed fails. Dispatch every
received message before the worker exit event. The common final client
checks a burst of 1,000 messages, a worker that leaves its input unread
and sending just after peer close. The client also answers each of 100
ordered messages from an exiting worker and a closed channel peer.
A post before listener registration must preserve queued input. Verify
the full message counts at exit and at port close. On transfer, preserve
accepted messages and attached ports in order, including a partial large
write and input queued before a listener starts. A frame in delivery
stays with its current listener.
On macOS a sender that needs a port delivered before it exits must wait for an answer, since the system can drop a port still in transit at process exit.

A broadcast reaches only channels in the same process. Mojo runs each
worker in a separate process. Use a port for portable worker delivery.
On Mojo `ref()` and `unref()` do nothing. A worker alone never keeps
the program running.

### Worker input

When requested, the parent owns the input pipe to this worker. Calling
`end()` delivers EOF to the child. This pipe is never a process-wide
standard stream. Keep the shared output readers separate from that
owned input.

### Files of worker_threads

- `contract/cases/worker_threads/channel-release.out`, `contract/cases/worker_threads/channel-release.ts`
- `contract/cases/worker_threads/port-release.out`, `contract/cases/worker_threads/port-release.ts`
- `contract/cases/worker_threads/broadcast.out`, `contract/cases/worker_threads/broadcast.ts`
- `contract/cases/worker_threads/channel.out`, `contract/cases/worker_threads/channel.ts`
- `contract/cases/worker_threads/final.out`, `contract/cases/worker_threads/final.ts`
- `contract/cases/worker_threads/exit.out`, `contract/cases/worker_threads/exit.ts`
- `contract/cases/worker_threads/isolation.out`, `contract/cases/worker_threads/isolation.ts`
- `contract/cases/worker_threads/limits.out`, `contract/cases/worker_threads/limits.ts`
- `contract/cases/worker_threads/live.out`, `contract/cases/worker_threads/live.ts`
- `contract/cases/worker_threads/transfer-buffer.out`, `contract/cases/worker_threads/transfer-buffer.ts`
- `contract/cases/worker_threads/transfer.out`, `contract/cases/worker_threads/transfer.ts`
- `src/worker_threads.ts`
- `src/worker_threads/platform.mjs`, `src/worker_threads/platform.rules.json`, `src/worker_threads/platform.ts`
- `src/worker_threads/native.rules.json`, `src/worker_threads/native.ts`
- `src/worker_threads/options.ts`
