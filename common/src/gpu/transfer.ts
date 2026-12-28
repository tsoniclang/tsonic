import {
    type NativeBuffer, type NativeQueue, type Pin,
    allocate, zero, recording, snapshot, sendPin, readPin, pin, clonePin, pinnedLoad, pinnedStore,
    materialize, materializeInto, canReach, enablePeer, order, blit, repeat
} from "platform:gpu";
import { done } from "./completion";

export function empty<T extends Plain>(queue: NativeQueue, count: uint32): NativeBuffer<T> {
    const buffer = allocate<T>(queue, count);
    if (count !== 0) zero<T>(buffer);
    return buffer;
}

function crossQueue(source: NativeQueue, target: NativeQueue): void {
    if (source !== target && (recording(source) || recording(target))) {
        throw new Error("Recorded copies must use a single queue");
    }
}

export function writeTo<T extends Plain>(queue: NativeQueue, buffer: NativeBuffer<T>, values: Slice<T>): void {
    if (buffer.count !== values.count) throw new Error("GPU write length does not match the buffer");
    if (queue.device !== buffer.home.device) throw new Error("GPU write uses another device");
    crossQueue(buffer.home, queue);
    if (values.count !== 0) sendPin<T>(queue, buffer, snapshot<T>(queue, values));
}

export function upload<T extends Plain>(queue: NativeQueue, values: Slice<T>): NativeBuffer<T> {
    const buffer = allocate<T>(queue, values.count);
    writeTo<T>(queue, buffer, values);
    return buffer;
}

export function fill<T extends Plain>(buffer: NativeBuffer<T>, value: T): void {
    if (buffer.count !== 0) repeat<T>(buffer, value);
}

export function copyTo<T extends Plain>(source: NativeBuffer<T>, destination: NativeBuffer<T>): void {
    if (source.count !== destination.count) throw new Error("GPU copy lengths differ");
    if (source.count === 0) return;
    const from = source.home;
    const to = destination.home;
    crossQueue(from, to);
    if (source.allocation === destination.allocation) {
        if (source.start === destination.start) return;
        const gap = source.start > destination.start ? source.start - destination.start : destination.start - source.start;
        if (gap < source.count) {
            const scratch = allocate<T>(from, source.count);
            blit<T>(scratch, source);
            blit<T>(destination, scratch);
            return;
        }
    }
    if (to.device !== from.device) {
        if (!canReach(to, from.device)) {
            const data = pin<T>(from, source.count, false);
            readPin<T>(source, data);
            order(to, from);
            sendPin<T>(to, destination, data);
            order(from, to);
            return;
        }
        enablePeer(to, from);
    }
    if (from !== to) order(to, from);
    blit<T>(destination, source);
}

function readable(queue: NativeQueue): void {
    if (recording(queue)) throw new Error("A GPU recording cannot contain a read");
}

async function receive<T extends Plain>(buffer: NativeBuffer<T>, values: owned<T[] | null>): Task<T[]> {
    readable(buffer.home);
    const data = pin<T>(buffer.home, buffer.count, false);
    if (buffer.count !== 0) readPin<T>(buffer, data);
    await done(buffer.home);
    if (values === null) return materialize<T>(data);
    return materializeInto<T>(data, move(values));
}

export function download<T extends Plain>(buffer: NativeBuffer<T>): Task<T[]> {
    return receive<T>(buffer, null);
}

export async function downloadInto<T extends Plain>(buffer: NativeBuffer<T>, values: owned<T[]>): Task<T[]> {
    if (values.count !== buffer.count) throw new Error("GPU read length does not match the buffer");
    return await receive<T>(buffer, move(values));
}

export class Staging<T extends Plain> {
    private readonly home: NativeQueue;
    private readonly size: uint32;
    private data: Pin<T>;
    private readonly issued: Atomic<boolean>;

    constructor(queue: NativeQueue, count: uint32) {
        this.home = queue;
        this.size = count;
        this.data = pin<T>(queue, count, true);
        this.issued = new Atomic<boolean>(false);
    }

    count(): uint32 { return this.size; }

    load(index: uint32): T {
        if (index >= this.size) throw new Error("GPU staging index out of range");
        return pinnedLoad<T>(this.data, index);
    }

    store(this: mut<Staging<T>>, index: uint32, value: T): void {
        if (index >= this.size) throw new Error("GPU staging index out of range");
        if (this.issued.load()) {
            this.data = clonePin<T>(this.data);
            this.issued.store(false);
        }
        pinnedStore<T>(this.data, index, value);
    }

    private check(buffer: NativeBuffer<T>): void {
        if (this.size !== buffer.count) throw new Error("GPU staging length does not match the buffer");
        if (this.home !== buffer.home) throw new Error("GPU staging and buffer must use the same queue");
    }

    issue(buffer: NativeBuffer<T>): void {
        this.check(buffer);
        if (this.size === 0) return;
        this.issued.store(true);
        sendPin<T>(this.home, buffer, this.data);
    }

    static async receive<V extends Plain>(buffer: NativeBuffer<V>, values: owned<Staging<V>>): Task<Staging<V>> {
        values.check(buffer);
        readable(buffer.home);
        if (buffer.count !== 0) readPin<V>(buffer, values.data);
        await done(buffer.home);
        values.issued.store(false);
        return move(values);
    }
}
