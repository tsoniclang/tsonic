import { Copyable } from "lang:capabilities";
import { Mutex } from "lang:threads";
import { ByteQueue, capacityLeft } from "common:streams/bytes";
import { AbortController, AbortSignal } from "../abort";
import { Driver, NativeReadableStreamDefaultController, ReadableStreamDefaultController } from "./read";
import { Monitor, Waiters } from "./wait";

export class WriteState {
    readonly capacity: int64;
    readonly changed: Waiters;
    readonly abort: AbortController;
    queue: ByteQueue;
    offered: uint64;
    accepted: uint64;
    writing: boolean;
    closing: boolean;
    finished: boolean;
    error: string | null;
    abortReason: string | null;
    abortError: string | null;
    lock: uint64;
    next: uint64;

    constructor(capacity: int64) {
        this.capacity = capacity;
        this.changed = new Waiters();
        this.abort = new AbortController();
        this.queue = new ByteQueue();
        this.offered = 0;
        this.accepted = 0;
        this.writing = false;
        this.closing = false;
        this.finished = false;
        this.error = null;
        this.abortReason = null;
        this.abortError = null;
        this.lock = 0;
        this.next = 1;
    }

    size(): int64 {
        if (this.finished) return 0;
        return capacityLeft(this.capacity, this.offered - this.accepted);
    }

    fail(this: mut<WriteState>, reason: string): void {
        if (this.finished || this.error !== null) return;
        this.error = reason;
        this.queue.clear();
        this.changed.wake();
    }
}

export class NativeWritableStreamDefaultController implements Copyable {
    readonly state: Shared<Mutex<WriteState>>;

    constructor(capacity: int64) {
        this.state = new Shared<Mutex<WriteState>>(new Mutex<WriteState>(new WriteState(capacity)));
    }

    fail(message: string): void {
        using guard = this.state.value.lock();
        guard.value.fail(message);
    }
}

export class WritableStreamDefaultController implements Copyable {
    private readonly handle: NativeWritableStreamDefaultController;

    constructor(handle: NativeWritableStreamDefaultController) { this.handle = copy(handle); }
    error(message: string): void { this.handle.fail(message); }

    signal(): AbortSignal {
        using guard = this.handle.state.value.lock();
        return copy(guard.value.abort.signal);
    }
}

export class NativeWritableStream implements Copyable {
    readonly controller: NativeWritableStreamDefaultController;
    readonly driver: Shared<Driver>;
    readonly output: NativeReadableStreamDefaultController | null;

    constructor(controller: NativeWritableStreamDefaultController, work: owned<Task<void>>, output: NativeReadableStreamDefaultController | null) {
        this.controller = copy(controller);
        this.driver = new Shared<Driver>(new Driver(move(work)));
        this.output = copy(output);
    }

    locked(): boolean {
        using guard = this.controller.state.value.lock();
        return guard.value.lock !== 0;
    }
}

export class NativeWritableStreamDefaultWriter implements Copyable {
    readonly target: NativeWritableStream;
    readonly id: uint64;

    constructor(target: NativeWritableStream) {
        this.target = copy(target);
        using guard = target.controller.state.value.lock();
        if (guard.value.lock !== 0) throw new Error("ERR_STREAM_LOCKED: WritableStream is locked");
        this.id = guard.value.next;
        guard.value.lock = guard.value.next;
        guard.value.next += 1;
    }
}

function requestWrite(handle: NativeWritableStreamDefaultWriter, chunk: owned<uint8[]>): uint64 {
    using guard = handle.target.controller.state.value.lock();
    if (guard.value.lock !== handle.id) throw new Error("ERR_INVALID_STATE: writer released");
    const error = guard.value.error;
    if (error !== null) throw new Error(error);
    if (guard.value.closing) throw new Error("ERR_INVALID_STATE: writer closed");
    guard.value.queue.push(move(chunk));
    guard.value.offered += 1;
    guard.value.changed.wake();
    return guard.value.offered;
}

async function write(handle: owned<NativeWritableStreamDefaultWriter>, chunk: owned<uint8[]>): Task<void> {
    const ticket = requestWrite(handle, move(chunk));
    while (true) {
        let wait: Task<void>;
        {
            using guard = handle.target.controller.state.value.lock();
            if (guard.value.accepted >= ticket) return;
            const error = guard.value.error;
            if (error !== null && (!guard.value.writing || guard.value.accepted + 1 !== ticket)) throw new Error(error);
            wait = guard.value.changed.next();
        }
        await move(wait);
    }
}

export async function status(handle: owned<NativeWritableStreamDefaultWriter>, ready: boolean, monitor: owned<Monitor | null>): Task<void> {
    while (true) {
        if (monitor !== null) monitor.check();
        let wait: Task<void>;
        {
            using guard = handle.target.controller.state.value.lock();
            if (guard.value.lock !== handle.id) throw new Error("ERR_INVALID_STATE: writer released");
            const error = guard.value.error;
            if (error !== null) throw new Error(error);
            if (guard.value.finished || (ready && (guard.value.closing || guard.value.size() > 0))) return;
            if (monitor === null) wait = guard.value.changed.next();
            else wait = guard.value.changed.either(monitor.changed());
        }
        await move(wait);
    }
}

function requestEnd(target: NativeWritableStream, id: uint64, reason: string | null): void {
    let controller: AbortController;
    {
        using guard = target.controller.state.value.lock();
        if (guard.value.lock !== id) throw new Error("ERR_STREAM_LOCKED: writer is not active");
        if (reason === null) {
            const error = guard.value.error;
            if (error !== null) throw new Error(error);
            if (guard.value.closing) throw new Error("ERR_INVALID_STATE: writer closed");
            guard.value.closing = true;
            guard.value.changed.wake();
            return;
        }
        if (guard.value.finished || guard.value.error !== null) return;
        guard.value.abortReason = reason;
        guard.value.fail(reason);
        controller = copy(guard.value.abort);
    }
    if (target.output !== null) new ReadableStreamDefaultController(target.output).error(reason);
    controller.abort(reason);
}

export async function endWrite(target: owned<NativeWritableStream>, id: uint64, reason: string | null): Task<void> {
    requestEnd(target, id, reason);
    while (true) {
        let wait: Task<void>;
        {
            using guard = target.controller.state.value.lock();
            if (guard.value.finished) {
                const error = reason === null ? guard.value.error : guard.value.abortError;
                if (error !== null) throw new Error(error);
                return;
            }
            wait = guard.value.changed.next();
        }
        await move(wait);
    }
}

export class WritableStreamDefaultWriter implements Copyable {
    private readonly handle: NativeWritableStreamDefaultWriter;

    constructor(handle: NativeWritableStreamDefaultWriter) { this.handle = copy(handle); }
    write(chunk: owned<uint8[]>): Task<void> { return write(copy(this.handle), move(chunk)); }
    close(): Task<void> { return endWrite(copy(this.handle.target), this.handle.id, null); }
    abort(reason: string): Task<void> { return endWrite(copy(this.handle.target), this.handle.id, reason); }
    closed(): Task<void> { return status(copy(this.handle), false, null); }
    ready(): Task<void> { return status(copy(this.handle), true, null); }

    releaseLock(): void {
        using guard = this.handle.target.controller.state.value.lock();
        if (guard.value.lock !== this.handle.id) return;
        guard.value.lock = 0;
        guard.value.changed.wake();
    }

    desiredSize(): int64 | null {
        using guard = this.handle.target.controller.state.value.lock();
        if (guard.value.lock !== this.handle.id) throw new Error("ERR_INVALID_STATE: writer released");
        if (guard.value.error !== null) return null;
        return guard.value.size();
    }
}
