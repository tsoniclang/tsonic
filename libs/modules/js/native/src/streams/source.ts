import { AsyncSequence } from "lang:sequences";
import { ReadableStreamSource } from "./model";
import { NativeReadableStream, NativeReadableStreamDefaultController, ReadableStreamDefaultController } from "./read";

function begin(handle: NativeReadableStreamDefaultController): void {
    let guard = handle.state.value.lock();
    guard.value.running = true;
}

function finish(handle: NativeReadableStreamDefaultController): void {
    let guard = handle.state.value.lock();
    guard.value.running = false;
    guard.value.notify();
}

function fail(handle: NativeReadableStreamDefaultController, message: string): void {
    let guard = handle.state.value.lock();
    if (guard.value.cancelled !== null) {
        guard.value.cancelError = message;
    } else {
        guard.value.fail(message);
    }
}

function cancelled(handle: NativeReadableStreamDefaultController): string | null {
    let guard = handle.state.value.lock();
    return guard.value.cancelled;
}

export async function demand(
    handle: owned<NativeReadableStreamDefaultController>,
    previous: uint64 | null,
    pull: boolean,
): Task<uint64 | null> {
    while (true) {
        let wait: Task<void>;
        {
            let guard = handle.state.value.lock();
            if (guard.value.ending) {
                return null;
            }
            if (pull && guard.value.wants() && (previous === null || previous !== guard.value.revision)) {
                return guard.value.revision;
            }
            wait = guard.value.changed.next();
        }
        await move(wait);
    }
}

async function callbacks(
    handle: owned<NativeReadableStreamDefaultController>,
    source: owned<ReadableStreamSource>,
): Task<void> {
    begin(handle);
    try {
        const controller = new ReadableStreamDefaultController(handle);
        if (source.start !== null) {
            await source.start(controller);
        }
        let previous: uint64 | null = null;
        while (true) {
            previous = await demand(handle.clone(), previous, source.pull !== null);
            if (previous === null) {
                break;
            }
            if (source.pull !== null) {
                await source.pull(controller);
            }
        }
        const reason = cancelled(handle);
        if (reason !== null && source.cancel !== null) {
            await source.cancel(reason);
        }
    } catch (error) {
        fail(handle, error.message);
    } finally {
        finish(handle);
    }
}

export function readable(source: owned<ReadableStreamSource>, capacity: int64): NativeReadableStream {
    const handle = new NativeReadableStreamDefaultController(capacity);
    const work = callbacks(handle.clone(), move(source));
    return new NativeReadableStream(handle, move(work));
}

async function advance(
    handle: owned<NativeReadableStreamDefaultController>,
    source: owned<AsyncSequence<uint8[]>>,
): Task<void> {
    begin(handle);
    try {
        const controller = new ReadableStreamDefaultController(handle);
        if ((await demand(handle.clone(), null, true)) === null) {
            return;
        }
        for await (const chunk of move(source)) {
            if (cancelled(handle) !== null) {
                return;
            }
            controller.enqueue(move(chunk));
            if ((await demand(handle.clone(), null, true)) === null) {
                return;
            }
        }
        controller.close();
    } catch (error) {
        fail(handle, error.message);
    } finally {
        finish(handle);
    }
}

export function sequence(source: owned<AsyncSequence<uint8[]>>): NativeReadableStream {
    const handle = new NativeReadableStreamDefaultController(0);
    const work = advance(handle.clone(), move(source));
    return new NativeReadableStream(handle, move(work));
}

export function bytes(data: owned<uint8[]>): NativeReadableStream {
    const handle = new NativeReadableStreamDefaultController(1);
    const controller = new ReadableStreamDefaultController(handle);
    controller.enqueue(move(data));
    controller.close();
    return new NativeReadableStream(handle, null);
}
