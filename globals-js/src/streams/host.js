import { keep, reportError } from "../subscriptions/kept.mjs";
// Owns the thin JavaScript platform bridge for the web stream globals.

function reasonText(reason) {
    if (typeof reason === "string") return reason;
    if (reason === null || reason === undefined) return "";
    if (typeof reason.message === "string") return reason.message;
    return String(reason);
}

function sizeToInt64(value) {
    if (value === null || value === undefined) return null;
    return String(value);
}

const lifetimes = new WeakMap();

function propagate(error) {
    throw error;
}

// One queue for all the operations of a stream. Terminal operations run
// even with no user callback, so that they release the other functions.
function construct(create, operations) {
    let chain = Promise.resolve();
    const held = [];
    const handlers = {};
    function end() {
        let failed;
        for (const call of held) {
            try { call.end(); }
            catch (error) { failed = error; }
        }
        if (failed !== undefined) throw failed;
    }
    for (const [name, callback, final] of operations) {
        if (!callback && !final) continue;
        const call = callback ? keep(callback, propagate) : null;
        if (call) held.push(call);
        handlers[name] = (...args) => {
            const next = chain.then(async () => {
                let success = false;
                try {
                    if (!final) lifetimes.set(args.at(-1), end);
                    if (name === "abort" || name === "cancel") args = args.map(reasonText);
                    if (call) await call(...args);
                    success = true;
                } finally {
                    if (final || !success) end();
                    else if (name === "start") call.end();
                }
            });
            chain = next.then(() => {}, () => {});
            return next;
        };
    }
    try { return create(handlers); }
    catch (error) {
        end();
        throw error;
    }
}

function finish(controller) {
    lifetimes.get(controller)?.();
    lifetimes.delete(controller);
}

export function nativeReadableStreamEmpty() {
    return new ReadableStream();
}

export function nativeReadableStreamCreate(start, pull, cancel) {
    return nativeReadableStreamCreateWithStrategy(start, pull, cancel, 1);
}

export function nativeReadableStreamCreateWithStrategy(start, pull, cancel, highWaterMark) {
    return construct(source => new ReadableStream(source, { highWaterMark: Number(highWaterMark) }),
        [["start", start], ["pull", pull], ["cancel", cancel, true]]);
}

export function nativeReadableStreamFromSequence(next) {
    const call = keep(next, propagate);
    return ReadableStream.from({
        [Symbol.asyncIterator]() { return this; },
        async next() {
            try {
                const value = await call();
                if (value !== null) return { done: false, value };
                call.end();
                return { done: true };
            } catch (error) {
                call.end();
                throw error;
            }
        },
        async return() {
            call.end();
            return { done: true };
        }
    });
}

export function nativeReadableStreamFromBytes(data) {
    return new ReadableStream({
        start(controller) {
            controller.enqueue(data);
            controller.close();
        }
    });
}

export class ByteCursor {
    constructor(iterator) { this.iterator = iterator; }

    async next() {
        if (!this.iterator) return null;
        const item = await this.iterator.next();
        if (!item.done) return item.value;
        this.iterator = null;
        return null;
    }

    async close() {
        const iterator = this.iterator;
        this.iterator = null;
        await iterator?.return?.();
    }

    abandon() { this.close().catch(reportError); }
}

export function nativeReadableStreamValues(stream) {
    return new ByteCursor(stream.values());
}

export function nativeReadableStreamGetReader(stream) {
    return stream.getReader();
}

export function nativeReadableStreamLocked(stream) {
    return stream.locked;
}

export async function nativeReadableStreamCancel(stream, reason) {
    await stream.cancel(reason);
}

export function nativeReadableStreamTee(stream) {
    const branches = stream.tee();
    // Byte streams already isolate the two owners. BYOB readers are only
    // available on byte streams. Release the probe without pulling data.
    try {
        branches[0].getReader({ mode: "byob" }).releaseLock();
        return branches;
    } catch (error) {
        if (!(error instanceof TypeError)) throw error;
    }

    // Either branch may be faster. Give the first consumer a copy before
    // it can mutate the original still queued for its sibling.
    const delivered = new WeakSet();
    return branches.map(branch => {
        const reader = branch.getReader();
        let reading = false, closed = false, cancelled = false;
        return new ReadableStream({
            start(controller) {
                // A final read may close the branch before delivering its value.
                reader.closed.then(() => {
                    closed = true;
                    if (!reading && !cancelled) controller.close();
                }, error => controller.error(error));
            },
            async pull(controller) {
                reading = true;
                const { done, value } = await reader.read();
                reading = false;
                if (cancelled) return;
                if (!done) {
                    if (delivered.delete(value)) controller.enqueue(value);
                    else {
                        delivered.add(value);
                        controller.enqueue(new Uint8Array(value));
                    }
                }
                if (closed) controller.close();
            },
            cancel(reason) {
                cancelled = true;
                return reader.cancel(reason);
            }
        }, { highWaterMark: 0 });
    });
}

export function nativeReadableControllerEnqueue(controller, chunk) {
    controller.enqueue(chunk);
}

export function nativeReadableControllerClose(controller) {
    controller.close();
    finish(controller);
}

export function nativeReadableControllerError(controller, message) {
    controller.error(new Error(message));
    finish(controller);
}

export function nativeReadableControllerDesiredSize(controller) {
    return sizeToInt64(controller.desiredSize);
}

export async function nativeReaderRead(reader) {
    const result = await reader.read();
    const value = result.value === undefined || result.value === null ? null : result.value;
    return { done: result.done === true, value };
}

export async function nativeReaderCancel(reader, reason) {
    await reader.cancel(reason);
}

export function nativeReaderReleaseLock(reader) {
    reader.releaseLock();
}

export async function nativeReaderClosed(reader) {
    await reader.closed;
}

export function nativeWritableStreamEmpty() {
    return new WritableStream();
}

export function nativeWritableStreamCreate(write, close, abort) {
    return nativeWritableStreamCreateWithStrategy(write, close, abort, 1);
}

export function nativeWritableStreamCreateWithStrategy(write, close, abort, highWaterMark) {
    return construct(sink => new WritableStream(sink, { highWaterMark: Number(highWaterMark) }),
        [["write", write], ["close", close, true], ["abort", abort, true]]);
}

export function nativeWritableStreamGetWriter(stream) {
    return stream.getWriter();
}

export function nativeWritableStreamLocked(stream) {
    return stream.locked;
}

export async function nativeWritableStreamAbort(stream, reason) {
    await stream.abort(reason);
}

export async function nativeWritableStreamClose(stream) {
    await stream.close();
}

export function nativeWritableControllerError(controller, message) {
    controller.error(new Error(message));
    finish(controller);
}

export function nativeWritableControllerSignal(controller) {
    return controller.signal;
}

export async function nativeWriterWrite(writer, chunk) {
    await writer.write(chunk);
}

export async function nativeWriterClose(writer) {
    await writer.close();
}

export async function nativeWriterAbort(writer, reason) {
    await writer.abort(reason);
}

export function nativeWriterReleaseLock(writer) {
    writer.releaseLock();
}

export async function nativeWriterClosed(writer) {
    await writer.closed;
}

export async function nativeWriterReady(writer) {
    await writer.ready;
}

export function nativeWriterDesiredSize(writer) {
    return sizeToInt64(writer.desiredSize);
}

export function nativeTransformStreamCreate(start, transform, flush) {
    return nativeTransformStreamCreateWithStrategies(start, transform, flush, 1, 0);
}

export function nativeTransformStreamCreateWithStrategies(
    start, transform, flush, writableHighWaterMark, readableHighWaterMark
) {
    return construct(transformer => new TransformStream(transformer,
        { highWaterMark: Number(writableHighWaterMark) }, { highWaterMark: Number(readableHighWaterMark) }),
        [["start", start], ["transform", transform], ["flush", flush, true], ["cancel", null, true]]);
}

export function nativeTransformReadable(transform) { return transform.readable; }
export function nativeTransformWritable(transform) { return transform.writable; }
export function nativePipeThrough(source, transform) { source.pipeThrough(transform); }

export function nativeTransformControllerEnqueue(controller, chunk) {
    controller.enqueue(chunk);
}

export function nativeTransformControllerTerminate(controller) {
    controller.terminate();
    finish(controller);
}

export function nativeTransformControllerError(controller, message) {
    controller.error(new Error(message));
    finish(controller);
}

export function nativeTransformControllerDesiredSize(controller) {
    return sizeToInt64(controller.desiredSize);
}

export function nativeCompressionStreamCreate(format) {
    return new CompressionStream(format);
}

export function nativeDecompressionStreamCreate(format) {
    return new DecompressionStream(format);
}

export function nativeCreatePipeAbort() {
    return { controller: new AbortController() };
}

export function nativePipeAbortAbort(handle, reason) {
    if (handle.controller.signal.aborted) return;
    const message = reason === "" ? "AbortError" : "AbortError: " + reason;
    handle.controller.abort(new Error(message));
}

export function nativePipeTo(source, destination, flags, handle) {
    return source.pipeTo(destination, { ...flags, signal: handle.controller.signal });
}
