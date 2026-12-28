# Byte streams

## node:stream

The interfaces describe operations on a live endpoint. A pipeline must be
able to read from a file and write to an HTTP response, socket or process
stdout. Every supplying class declares its claims explicitly. The operation
owns any interface value used after suspension. Supplying a copyable handle
shares the underlying endpoint with the caller. Moving a unique wrapper
transfers its use.

```ts
export interface ReadableSource {
    read(): Task<uint8[] | null>;
    close(): void;
}
export interface WritableSink {
    write(data: owned<uint8[]>): Task<void>;
    end(): Task<void>;
    close(): void;
}
export interface StreamCompletion {
    finished(): Task<void>;
}
export interface StreamStage {
    read(): Task<uint8[] | null>;
    write(data: owned<uint8[]>): Task<void>;
    end(): Task<void>;
    close(): void;
}

export class Readable implements ReadableSource, StreamCompletion, Copyable {
    constructor(source: owned<AsyncSequence<uint8[]>>);
    constructor(source: owned<ReadableSource>);
    isDisturbed(): boolean;
    static from(source: owned<AsyncSequence<uint8[]>>): Readable;
    static from(source: owned<Sequence<uint8[]>>): Readable;
    static from(data: owned<uint8[]>): Readable;
    static from(text: string): Readable;
    read(): Task<uint8[] | null>;
    values(): AsyncSequence<uint8[]>;
    pipe(destination: owned<WritableSink>): Task<void>;
    finished(): Task<void>;
    close(): void;
    isClosed(): boolean;
}
export class Writable implements WritableSink, StreamCompletion, Copyable {
    constructor(sink: owned<WritableSink>);
    write(data: owned<uint8[]>): Task<void>;
    write(data: string): Task<void>;
    end(): Task<void>;
    finished(): Task<void>;
    close(): void;
    writableEnded(): boolean;
    isClosed(): boolean;
}
export class Duplex implements ReadableSource, WritableSink, StreamStage, StreamCompletion, Copyable {
    constructor(reader: owned<ReadableSource>, writer: owned<WritableSink>);
    constructor(reader: owned<ReadableSource>, writer: owned<WritableSink>, completion: Completion);
    read(): Task<uint8[] | null>;
    values(): AsyncSequence<uint8[]>;
    write(data: owned<uint8[]>): Task<void>;
    write(data: string): Task<void>;
    end(): Task<void>;
    finished(): Task<void>;
    close(): void;
    isClosed(): boolean;
}
export class Transform implements ReadableSource, WritableSink, StreamStage, StreamCompletion, Copyable {
    constructor(duplex: owned<Duplex>);
    constructor(transform: owned<(chunk: owned<uint8[]>) => Task<uint8[]>>);
    constructor(transform: owned<(chunk: owned<uint8[]>) => Task<uint8[]>>, flush: owned<() => Task<uint8[]>>);
    read(): Task<uint8[] | null>;
    values(): AsyncSequence<uint8[]>;
    write(data: owned<uint8[]>): Task<void>;
    write(data: string): Task<void>;
    end(): Task<void>;
    finished(): Task<void>;
    close(): void;
    isClosed(): boolean;
}
export class PassThrough implements ReadableSource, WritableSink, StreamStage, StreamCompletion, Copyable {
    constructor();
    read(): Task<uint8[] | null>;
    values(): AsyncSequence<uint8[]>;
    write(data: owned<uint8[]>): Task<void>;
    write(data: string): Task<void>;
    end(): Task<void>;
    finished(): Task<void>;
    close(): void;
    isClosed(): boolean;
}

export function pipeline(source: owned<ReadableSource>, destination: owned<WritableSink>): Task<void>;
export function pipeline(source: owned<ReadableSource>, stage: owned<StreamStage>, destination: owned<WritableSink>): Task<void>;
export function pipeline(source: owned<ReadableSource>, stages: owned<StreamStage[]>, destination: owned<WritableSink>): Task<void>;
export function finished(stream: owned<StreamCompletion>): Task<void>;
export function compose(first: owned<StreamStage>, ...others: owned<StreamStage[]>): Duplex;
export function getDefaultHighWaterMark(objectMode: boolean): uint32;
export function setDefaultHighWaterMark(objectMode: boolean, value: uint32): void;
export function isDisturbed(stream: Readable): boolean;
```

`Writable.writableEnded()` reports whether end was requested, including
when writes are still pending. All copies observe the same request flag.

The write requirement is the byte operation. Text overloads on concrete
classes use UTF-8. The established synchronous text write on process stdout
remains available. A duplex supplies both roles and can also sit in the
middle. The separate completion requirement prevents overload ambiguity for
duplex streams. It observes completion without reading or discarding bytes.

A copy of a Readable, Writable, Duplex, Transform or PassThrough shares the
same position, buffers and completion. Closing any handle closes that endpoint
once. Otherwise the last owner releases it. The method `Readable.isDisturbed()`
is a Tsonic addition and supplies the result of Node's free function.
An owned source may supply a reader directly. A duplex may supply a transform
for platform codecs such as zlib. Raw platform ports stay private.

The reader owns its iterator and requests one item at a time.
A pending platform read watches readiness only. Closing the stream detaches
the watch and rejects its pending read. The same rule covers
sockets and all other stream adapters. A read returns
independent bytes, including an empty chunk, or null only at EOF. A second
concurrent read fails with ERR_STREAM_BUSY. A write owns its bytes through
completion. It settles when the sink accepts them under backpressure. End
flushes in order and completes the write side. A premature close is idempotent
and fails pending operations with ERR_STREAM_PREMATURE_CLOSE. Preserve the
first host error when it precedes close. After EOF, a read gives null.
Closing a borrowed process stream only releases the wrapper.

A values iterator keeps an endpoint handle for its lifetime and closes it
on early exit. The async sequence carries no borrowed receiver across a wait.
`Readable.from(web.values())` imports no globals module. Program transforms
run in order, one invocation at a time, with the optional flush called once
after input EOF. A callback error reaches both endpoints and the pipeline.

Pipeline and pipe own the forwarding task. Start downstream reads before
waiting on upstream writes. Keep at most one pending write per link. Stages
are ordered, including an empty list. Drain each stage at EOF and end the
destination. On failure or explicit close stop the outstanding transfers
and close every endpoint once. Observe all failures according to the language
cleanup order. A composed duplex writes into the first stage and reads from
the last. It owns the intervening transfers. No detached background work
survives closing the duplex. High-water marks use the native stream setting.
A count outside the getter result type fails with ERR_OUT_OF_RANGE.

## node:stream/promises

```ts
export { pipeline, finished } from "../stream";
```

## node:stream/consumers

```ts
export function bytes(source: owned<ReadableSource>): Task<uint8[]>;
export function text(source: owned<ReadableSource>): Task<string>;
export function text(source: owned<ReadableSource>, encoding: string): Task<string>;
```

Consume to EOF and honor early close and errors like a pipeline. Text defaults
to UTF-8, with decoder state spanning chunk boundaries. For a bad encoding
fail the task with ERR_UNKNOWN_ENCODING. JSON belongs to the JSON library.

## node:stream/web

The web stream classes belong to js:globals. Repeating them here would require
a dependency between independently installed libraries. Use values and from
to transfer an async sequence directly. The portable form has no object-mode
stream of arbitrary JavaScript values or prototype-based subclass callbacks.

## Files

`src/stream.ts` exports the public declarations. `src/stream/contracts.ts`
owns the four public interfaces. `src/stream/pipeline.ts` owns pipeline,
finished and the shared transfer loop. `src/stream/composition.ts` owns
compose. It supplies the private Completion input to Duplex so a failed
transfer can wake finished() even when no read is active. Only the two
outer ports own the transfer task. The task holds the stages, and no
stage holds that task. An ordinary Duplex creates its own completion. `src/stream/consumers.ts` and `src/stream/promises.ts` are public
subpaths. These algorithms are written in Tsonic. `src/events/wake.ts`
supplies a wait without transporting data. `src/stream/platform.ts` adapts
host endpoints to the interfaces. It re-exports the two private
handle types so the factories and their callers stay portable.
Copy the port explicitly when a reader, writer or pending read
shares it. The JavaScript wait ends on delivery, explicit close or failure.
`src/stream/native.ts` declares the handles and individual platform
operations. `src/stream/native.mjs` and `src/stream/native.rules.json`
supply the JavaScript implementations and call contracts.
The shared entry makes two high-water mark
calls with uint32 values. `src/stream.mjs` and `src/stream.rules.json`
adapt these calls to the host stream module.
Host callbacks never implement pipeline policy or program transformations.

## Waiting, termination and platform callbacks

The first end request reserves its turn in the same queue as writes.
Further end calls wait for the result of that request. Explicit close fails
the outstanding operations with `ERR_STREAM_PREMATURE_CLOSE`. A promise
left by an exceptional exit continues to run. The shared source also
supports targets with deterministic task release. On those targets a
released queued write relinquishes only its turn. Releasing an active
write or the first end, even while queued, fails the stream. Wake the queue, repeated
end calls, completion waiters and readers on failure. A later call to
read, write or end after premature close reports `ERR_STREAM_DESTROYED`.
An end that completed normally may be awaited again. Writing after end
reports `ERR_STREAM_WRITE_AFTER_END`.

Every waiter either observes a stored failure, sees its result or takes
a ticket while holding the lock. Remove that ticket when waiting ends,
including on failure. Release the lock before waking a caller.
`WaiterSet` stores the tickets both for ordered turns and for groups
released together. Only the first turn is active. A successful read or
write completion is idempotent. The shared completion of a duplex keeps
its first failure even when the other side later completes successfully.
`src/stream/state.ts` owns the shared write queue. It checks submissions,
records the first end request and selects the next ticket. Each endpoint
keeps this queue under its own lock with its error and completion state.
A transform delivers buffered bytes before EOF. Completion waits for
both end and consumption of the last chunk. Derive completion from
the write side having ended and the output queue being empty. Wake
completion waiters on whichever of the two transitions is last.
No additional read is required. A close in that state is normal even
when the reader waiting for EOF has yet to resume.

ReadableCore alone rejects concurrent reads, caches EOF and marks the
handle disturbed. Its read state admits a read under one lock before
the endpoint is called. A successful transform turn leaves its ticket
and gathers reader, writer and completion notifications under the
transform lock. Wake them after releasing the lock. The sequence source supplies one item per request.
An unconsumed or pending request stays with the source if its reader task
closes. The next read takes that item.

In `src/stream/sequence-source.ts`, closing the endpoint records premature
close under the lock and discards any unconsumed item. Outside the lock,
release the pump task and wake both the demand and the reader. Releasing
a JavaScript promise leaves it running. The pump checks the stored failure
before each pull and before accepting the item. It exits the loop on close,
so the iterator runs its cleanup without another pull. If a call to `next()`
is already pending, its result is discarded when it settles.

Writer and transform operations each share one submission path for data and end. A null payload means end.
A zero length array is a data item.

The high-water mark setter takes a nonnegative integer by type. All
`uint32` values are valid for Node. The JavaScript getter checks that a
host value is an integer from 0 through 4294967295. A native dependency
can set a larger value in Node. Reject that read with ERR_OUT_OF_RANGE
before conversion to uint32. Check both modes with the maximum and the
next integer and restore the original values. The setter passes its
uint32 through unchanged.

The JavaScript bridge adopts Node byte streams. Each read copies a
Buffer or Uint8Array to an independent byte array. The native writer
uses one completion path for write and end. Observe errors, close and the
Node callback until the first result, then remove listeners. A Node
callback precedes successful close. A close event that arrives with an
operation still pending therefore means premature close. A late
callback cannot change that result. For an owned stream, close destroys
the stream. The error listener lives with that stream. Closing a
borrowed wrapper removes its listener unless the stream has already
recorded a failure. The write callback can report failure before Node
emits its error event. Closing the wrapper synchronously after catching
that failure must not leave a queued error unhandled. There need not be
a close event. The native stream checks exercise a failed write followed
by immediate close under both ownership modes with `emitClose: false`,
an errored stream, paused reads, unconsumed bytes, late callbacks,
normal finish and premature close.

## Cases

Under contract/cases/stream exercise a file sent to a server response, client
request and stdout, a socket in each role, gzip followed by gunzip, five
stages, a slow sink, a program transform and a failing flush. Check a split
UTF-8 character, empty data, EOF, a previously ended stream, close during a
pending read, simultaneous failures, early break and explicit close. Repeat
pipeline and finished via the promises subpath. Verify zero lost wake-ups and
that no subscription or native handle remains when a case ends.
`stream/break.ts` checks that breaking after one item closes the source
without another pull and that a close during a pending `next()` discards
the item and runs the generator's `finally` block.


The installed cases `stream/compose/pipeline.ts`, `stream/compose/close.ts` and
`stream/compose/order.ts` cover one stage, several stages, final flush, transform
failure, closing a pending read, last-owner release, and reverse-order
cleanup when an intermediate stage throws.

The host adapter borrows individual process readers and writers. A duplex
owns its native endpoint. The installed clients verify repeated end,
write after end, sequence failure after a chunk and the closed state
of a transform backed by a duplex. Check concurrent writes,
end during a write, a second end joining it, close during
a transform, buffered chunks under backpressure and iterator failure.
Verify the outcomes of both the pending tasks and completion. Hold
a write on an explicit event until close, checking registration and
detachment. Exercise close before a reader, while the reader is
waiting and after it observes EOF. Check completion after the last
chunk, including an empty byte array, and failure on discarded output. Include a
duplex whose first side fails, early EOF and failed first-stage operations
of a composition, queue compaction, and an incomplete UTF-8 final chunk.
An aggregate larger than one uint32-sized byte array fails at the first
chunk that would overflow the count and closes the source.

### Files of stream

- `contract/cases/stream/cleanup.out`, `contract/cases/stream/cleanup.ts`
- `contract/cases/stream/lifecycle.out`, `contract/cases/stream/lifecycle.ts`
- `contract/cases/stream/writers.out`, `contract/cases/stream/writers.ts`
- `contract/cases/stream/waiting.out`, `contract/cases/stream/waiting.ts`
- `contract/cases/stream/pressure.out`, `contract/cases/stream/pressure.ts`
- `contract/cases/stream/iteration.out`, `contract/cases/stream/iteration.ts`
- `contract/cases/stream/aliases.out`, `contract/cases/stream/aliases.ts`
- `contract/cases/stream/break.out`, `contract/cases/stream/break.ts`
- `contract/cases/stream/compose/close.out`, `contract/cases/stream/compose/close.ts`
- `contract/cases/stream/compose/order.out`, `contract/cases/stream/compose/order.ts`
- `contract/cases/stream/compose/pipeline.out`, `contract/cases/stream/compose/pipeline.ts`
- `contract/cases/stream/consumers.out`, `contract/cases/stream/consumers.ts`
- `contract/cases/stream/direct.out`, `contract/cases/stream/direct.ts`
- `contract/cases/stream/drained.out`, `contract/cases/stream/drained.ts`
- `contract/cases/stream/dispatch.out`, `contract/cases/stream/dispatch.ts`
- `contract/cases/stream/failed-stage.out`, `contract/cases/stream/failed-stage.ts`
- `contract/cases/stream/flush.out`, `contract/cases/stream/flush.ts`
- `contract/cases/stream/last-owner.out`, `contract/cases/stream/last-owner.ts`
- `contract/cases/stream/many.out`, `contract/cases/stream/many.ts`
- `contract/cases/stream/pending.out`, `contract/cases/stream/pending.ts`
- `src/stream.mjs`, `src/stream.rules.json`, `src/stream.ts`
- `src/stream/completion.ts`
- `src/stream/composition.ts`
- `src/stream/consumers.ts`
- `src/stream/contracts.ts`
- `src/stream/duplex.ts`
- `src/stream/endpoint.ts`
- `src/stream/pass-through.ts`
- `src/stream/pipeline.ts`
- `src/stream/native.mjs`, `src/stream/native.rules.json`, `src/stream/native.ts`
- `src/stream/platform.ts`
- `src/stream/promises.ts`
- `src/stream/readable-core.ts`
- `src/stream/readable.ts`
- `src/stream/sequence-source.ts`
- `src/stream/state.ts`
- `src/stream/transform/core.ts`
- `src/stream/transform/stage.ts`
- `src/stream/transform/state.ts`
- `src/stream/values.ts`
- `src/stream/writable-core.ts`
- `src/stream/writable.ts`
