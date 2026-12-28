## js:globals

Streams, controllers, readers, writers and `PipeToOptions` implement
`Copyable`. Copies of handles share the stream and its lock. Pipe
options copy the individual fields, including the handle to the same
signal. A controller stored for later delivery must be copied explicitly.
The platform may own the shared state or the library may own it.
Releasing a source owner does not close a pending read. The reader
holds the stream until the controller closes or fails it, the reader
is cancelled, or the lock is released. A pending write observes its
sink's outcome. Releasing the JavaScript promise for an operation leaves
it running. Use `reader.cancel(reason)` to cancel a read.

### Web streams

`src/streams/model.ts` owns stream strategies, pipe options, callback
records and read results on both targets. Controller names in this
file are type imports. Each target defines the operations of its own
controllers and stream endpoints.

Concrete byte-oriented web stream globals. Chunks are `uint8[]`. There are no
generic or untyped chunk streams and no `DuplexLike` wrapper. `node:stream`
wrappers remain in `node-js`. Use `Readable.from(web.values())` and
`ReadableStream.from(node.values())` to connect the two stream families.

```ts
export class StreamStrategy implements ImplicitlyCopyable {
    constructor(highWaterMark: int64);
    readonly highWaterMark: int64;
}

export class PipeToOptions implements Copyable {
    constructor();
    preventClose: boolean | null;
    preventAbort: boolean | null;
    preventCancel: boolean | null;
    signal: AbortSignal | null;
}

export class ReadableStreamDefaultController implements Copyable {
    constructor(handle: NativeReadableStreamDefaultController);
    enqueue(chunk: owned<uint8[]>): void;
    close(): void;
    error(message: string): void;
    desiredSize(): int64 | null;
}

export class ReadableStreamSource {
    constructor();
    start: ((controller: ReadableStreamDefaultController) => Task<void>) | null;
    pull: ((controller: ReadableStreamDefaultController) => Task<void>) | null;
    cancel: ((reason: string) => Task<void>) | null;
}

export class ReadableStreamReadResult {
    constructor(done: boolean, value: owned<uint8[] | null>);
    readonly done: boolean;
    readonly value: uint8[] | null;
}

export class ReadableStreamDefaultReader implements Copyable {
    constructor(handle: NativeReadableStreamDefaultReader, lease: owned<Shared<StreamLifetime> | null>);
    read(): Task<ReadableStreamReadResult>;
    cancel(reason: string): Task<void>;
    releaseLock(): void;
    closed(): Task<void>;
}

export class ReadableStream implements Copyable {
    constructor(handle: NativeReadableStream);
    constructor(source: owned<AsyncSequence<uint8[]>>, lifetime: owned<StreamLifetime>);
    constructor(handle: NativeReadableStream, lease: owned<Shared<StreamLifetime> | null>);
    constructor();
    constructor(source: owned<ReadableStreamSource>);
    constructor(source: owned<ReadableStreamSource>, strategy: StreamStrategy);
    static from(source: owned<AsyncSequence<uint8[]>>): ReadableStream;
    static from(data: owned<uint8[]>): ReadableStream;
    values(): AsyncSequence<uint8[]>;
    getReader(): ReadableStreamDefaultReader;
    locked(): boolean;
    cancel(reason: string): Task<void>;
    pipeTo(destination: WritableStream): Task<void>;
    pipeTo(destination: WritableStream, options: PipeToOptions): Task<void>;
    pipeThrough(transform: TransformStream): ReadableStream;
    tee(): ReadableStream[];
}

export class WritableStreamDefaultController implements Copyable {
    constructor(handle: NativeWritableStreamDefaultController);
    error(message: string): void;
    signal(): AbortSignal;
}

export class WritableStreamSink {
    constructor();
    write: ((chunk: owned<uint8[]>, controller: WritableStreamDefaultController) => Task<void>) | null;
    close: (() => Task<void>) | null;
    abort: ((reason: string) => Task<void>) | null;
}

export class WritableStreamDefaultWriter implements Copyable {
    constructor(handle: NativeWritableStreamDefaultWriter);
    write(chunk: owned<uint8[]>): Task<void>;
    close(): Task<void>;
    abort(reason: string): Task<void>;
    releaseLock(): void;
    closed(): Task<void>;
    ready(): Task<void>;
    desiredSize(): int64 | null;
}

export class WritableStream implements Copyable {
    constructor(handle: NativeWritableStream);
    constructor();
    constructor(sink: owned<WritableStreamSink>);
    constructor(sink: owned<WritableStreamSink>, strategy: StreamStrategy);
    pipeFrom(source: NativeReadableStream, options: PipeToOptions): Task<void>;
    getWriter(): WritableStreamDefaultWriter;
    locked(): boolean;
    abort(reason: string): Task<void>;
    close(): Task<void>;
}

export class TransformStreamDefaultController implements Copyable {
    constructor(handle: NativeTransformStreamDefaultController);
    enqueue(chunk: owned<uint8[]>): void;
    terminate(): void;
    error(message: string): void;
    desiredSize(): int64 | null;
}

export class TransformStreamTransformer {
    constructor();
    start: ((controller: TransformStreamDefaultController) => Task<void>) | null;
    transform: ((chunk: owned<uint8[]>, controller: TransformStreamDefaultController) => Task<void>) | null;
    flush: ((controller: TransformStreamDefaultController) => Task<void>) | null;
}

export class TransformStream implements Copyable {
    constructor();
    constructor(transformer: owned<TransformStreamTransformer>);
    constructor(transformer: owned<TransformStreamTransformer>, writableStrategy: StreamStrategy, readableStrategy: StreamStrategy);
    pipeFrom(source: NativeReadableStream, lease: owned<Shared<StreamLifetime> | null>): ReadableStream;
    readable(): ReadableStream;
    writable(): WritableStream;
}

export class CompressionStream implements Copyable {
    constructor(format: string);
    readable(): ReadableStream;
    writable(): WritableStream;
}

export class DecompressionStream implements Copyable {
    constructor(format: string);
    readable(): ReadableStream;
    writable(): WritableStream;
}
```

```ts
// src/streams/handles.ts (internal handles, not exported from globals.ts)
export declare class NativeReadableStream implements ImplicitlyCopyable {
    private constructor();
}
export interface StreamLifetime {
    finish(): void;
}
export declare class NativeReadableStreamDefaultController implements ImplicitlyCopyable {
    private constructor();
}
export declare class NativeReadableStreamDefaultReader implements ImplicitlyCopyable {
    private constructor();
}
export declare class NativeWritableStreamDefaultController implements ImplicitlyCopyable {
    private constructor();
}
export declare class NativeWritableStreamDefaultWriter implements ImplicitlyCopyable {
    private constructor();
}
export declare class NativeTransformStreamDefaultController implements ImplicitlyCopyable {
    private constructor();
}
```

`streams.ts` keeps `NativeWritableStream`, `NativeTransformStream` and
`NativePipeAbort` private to the module. The [abort contract](abort.md)
defines `AbortSignal`.

**Behavior.** These wrappers follow the platform WHATWG byte-stream rules.
A `ReadableStreamSource`, `WritableStreamSink` and `TransformStreamTransformer`
each have an empty constructor and settable nullable function fields. A null
field means that callback is not installed. The stream takes ownership of the
current non-null field values when it is constructed from the source, sink or
transformer. An absent source `start`,
`pull` or `cancel` does nothing. An absent sink `write` discards a chunk, an
absent `close` or `abort` completes. An absent transformer `transform` passes
the chunk through unchanged, and an absent `start` or `flush` does nothing.
A `ReadableStream` is read through one `getReader()` or through `values()` at a
time. `ReadableStreamDefaultReader.read()` resolves with a result whose `done`
is true at EOF and whose `value` is an owned byte array for a chunk.
`releaseLock` unlocks without closing. `cancel(reason)` cancels and waits.
`locked()` reports a held reader or writer. `tee()` returns two byte streams.
`pipeTo` has a no-options form and an options form with a real `PipeToOptions`.
It writes every chunk to the destination and waits for completion. By default
source close closes the destination, a source failure aborts the destination
and a destination failure cancels the source. `preventClose` true skips closing
the destination after source close, `preventAbort` true skips aborting the
destination after source failure and `preventCancel` true skips cancelling the
source after destination failure. An omitted or null option means false. An
omitted or null `signal` means no signal. Aborting a non-null signal fails the
pipe task with `Error` message beginning `AbortError` and applies the same
destination abort and source cancel rules unless their prevent flags are true.
`pipeThrough` connects a transform. `WritableStream` writes owned `uint8[]`
chunks through one `getWriter()` at a time. `write`, `close` and `abort`
return `Task`. `releaseLock` unlocks. `closed()` and `ready()` wait for the
writer state. `TransformStream` connects its writable side to its readable
side. The transformer callbacks are retained by the stream, and `enqueue`
moves ownership of each output chunk into the readable queue.

`ReadableStream.values()` acquires one reader during the call and returns an
`AsyncSequence<uint8[]>` backed by that reader. Each item is an owned chunk.
EOF ends the sequence. Closing the sequence early cancels the reader and
releases the lock. Calling `values()` on a locked stream fails with
`Error` prefix `ERR_STREAM_LOCKED`. `ReadableStream.from` has two overloads.
The sequence overload takes ownership of one `AsyncSequence<uint8[]>`, reads
chunks one at a time and enqueues each owned chunk. EOF closes the stream.
Cancelling the stream closes the sequence early and waits for any outstanding
source read to settle. The byte-array overload enqueues one owned byte array as
a chunk and closes.

`CompressionStream` and `DecompressionStream` are byte transforms for the
literal format names `gzip`, `deflate` and `deflate-raw`. Any other format
fails synchronously with `Error` prefix `ERR_INVALID_ARG_VALUE`.
`StreamStrategy.highWaterMark` must be non-negative. A negative value fails
with `ERR_INVALID_ARG_VALUE`. All stream controllers, readers and writers take
typed internal handles from `src/streams/handles.ts`. Validate compression
formats in Tsonic. Node accepts each of the three formats. Calls with
an invalid format never reach the platform constructor. Programs obtain them
through their stream constructors or callbacks.

**Ownership and errors.** Ordinary streams have explicit consumption,
cancel or abort paths. A fetch body additionally owns its cancellation
guard. A stream or reader capable of carrying that guard is `Copyable`.
Use `copy` to retain another owner. Only fetch bodies allocate a shared
lifetime. It follows the reader, pending read, iterator, pipe or tee branches
until the last owner releases it. No garbage collector finalizer is used. `enqueue` and `write` take `owned<uint8[]>`. Reader results return
owned `uint8[] | null`. The source, sink and transformer fields are read
synchronously when the stream is constructed and the installed callbacks are
retained by the stream. No loan crosses a callback or await. `pipeTo` reads its
options synchronously and retains only the signal handle until the task
settles. The bridge calls at most one stream callback at a time and waits for
its `Task` before invoking the next. Callbacks may be called later and repeatedly. A
callback failure is delivered to the relevant reader or writer `Task` and
errors the stream. No uncaught error is silently dropped. `releaseLock`,
`locked`, `desiredSize` and controller methods are synchronous.
`getReader()` or `getWriter()` after a lock is held fails with `Error` prefix
`ERR_STREAM_LOCKED`. Operations on a locked or released reader or writer fail
with the platform stream error text. Stream operations do not take a `mut`
receiver because each handle is an external resource.

**Library-only inputs.** The stream constructors taking native handles and
both `pipeFrom` methods accept types private to the library. This connects
each transform to its original two endpoints. Piping uses the platform
queues and backpressure directly. Byte streams use the platform tee directly.
For a default stream, the first branch to consume a given chunk receives
a copy. The other receives the original. Ordinary reads, iteration,
writes and transforms transfer the owned array without copying.

**JavaScript implementation.** `streams/host.js` wraps platform `ReadableStream`,
`WritableStream`, `TransformStream`, `CompressionStream`,
`DecompressionStream` and their readers, writers and controllers. Native
callback wrappers return a native Promise for each Tsonic task under
design section 8. No runtime conversion helper is added here.
Acquire the reader when `values()` is called. Use a byte cursor with
one next task and idempotent close. The generator closes it in finally.
A cursor dropped before the first advance also releases its reader.
`src/streams/sequence.ts` owns the Tsonic generator and the reverse
direction. For the latter a background loop waits for a request before
advancing. A wake reports the item, end or error. Only the retained
next callback signals cancellation and wakes a waiting producer. The JavaScript source releases
that callback on close, cancellation and failure, after a pending
call. Fetch uses the same source for both directions. See common LLD,
JavaScript sequence boundaries.

**Omissions.** `TextEncoderStream` and `TextDecoderStream` are omitted because
chunks are byte-only here. Encoding text is done with `TextEncoder` and
`TextDecoder` and byte streams. `ByteLengthQueuingStrategy` and
`CountQueuingStrategy` are omitted because `StreamStrategy` fixes the
high-water mark. Compression stream formats are limited to the three standard
names. The `node:zlib` module remains separate.

**Tests.** `contract/cases/streams/` covers locks, independent reader and
pipe branches, transform backpressure, abort, close and compression.
`test/native/streams/identity.mjs` checks byte identity. `test/native/streams/tee.mjs` checks both consumption orders and
cancellation and propagation of a source error to both branches at the
native boundary. Cancellation while a branch read is pending must end
that read and leave the other branch live. The pipe client aborts both
before and during transfer. Test a fetch body piped through to completion,
locks, the null desired size of an errored writer and the three supported
compression formats in both directions. A default iterator exit can
cancel without a reason. The platform combines two tee cancellations
into an ordered pair, exposed to a Tsonic source as the text of that pair.

For pipe setup and notification, use the same rule. A null reason
means that the signal is live. Every aborted signal supplies a text
reason, including empty text. Forward that reason unchanged to the pipe.

### Files of streams

- `contract/cases/streams/release.out`, `contract/cases/streams/release.ts`
- `contract/cases/streams/backpressure.out`, `contract/cases/streams/backpressure.ts`
- `contract/cases/streams/branches.out`, `contract/cases/streams/branches.ts`
- `contract/cases/streams/codec.out`, `contract/cases/streams/codec.ts`
- `contract/cases/streams/controllers.out`, `contract/cases/streams/controllers.ts`
- `contract/cases/streams/flush.out`, `contract/cases/streams/flush.ts`
- `contract/cases/streams/pipe.out`, `contract/cases/streams/pipe.ts`
- `contract/cases/streams/tee.out`, `contract/cases/streams/tee.ts`
- `src/streams/host.js`, `src/streams/host.d.ts`, `src/streams.ts`
- `src/streams/handles.ts`
- `src/streams/sequence.ts`
- `src/streams/model.ts`

### Native callback lifetime

The controller identifies its stream's retained functions. The subscription
helper takes ownership before the host constructor runs. End all retained
functions if construction fails. Start is a single call. Pull, write and
transform may run again. A controller close, error or termination, a
failed operation, cancellation, abort, sink close or final flush ends
the group, even if the application supplied no callback for that event.
A reader or writer releasing its lock leaves the stream usable. Never end
the group just for that operation.

The serial queue waits for each callback's promise. A callback that ends
its own stream retains its captures through completion or rejection.
Release all functions even if one release fails. Propagate a release
failure through the operation that ended it. Controller entries use weak
keys, since the index itself owns no stream. Check these transitions in
`test/native/streams/lifetime.mjs` and the installed release client.

### Files of native-streams

- `test/native/streams/identity.mjs`
- `test/native/streams/lifetime.mjs`
- `test/native/streams/tee.mjs`
