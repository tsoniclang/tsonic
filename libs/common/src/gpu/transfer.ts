import { Atomic } from "../atomic";
import { Plain } from "lang:capabilities";

import {
    type NativeBuffer,
    type NativeQueue,
    type Pin,
    viewRange,
    properties,
    allocate,
    zero,
    recording,
    snapshot,
    sendPin,
    readPin,
    pin,
    clonePin,
    pinnedLoad,
    pinnedStore,
    materialize,
    materializeInto,
    canReach,
    enablePeer,
    order,
    blit,
    repeat,
} from "platform:gpu";
import { done } from "./completion";

export function empty<T extends Plain>(queue: NativeQueue, count: uint32): NativeBuffer<T> {
    const buffer = allocate<T>(queue, count);
    if (count !== 0) {
        zero<T>(buffer);
    }
    return buffer;
}

function crossQueue(source: NativeQueue, target: NativeQueue): void {
    if (source !== target && (recording(source) || recording(target))) {
        throw new Error("Recorded copies must use a single queue");
    }
}

export function writeTo<T extends Plain>(queue: NativeQueue, buffer: NativeBuffer<T>, values: Slice<T>): void {
    const range = viewRange<T>(buffer);
    if (range.count !== values.len()) {
        throw new Error("GPU write length does not match the buffer");
    }
    if (properties(queue).device !== properties(range.home).device) {
        throw new Error("GPU write uses another device");
    }
    crossQueue(range.home, queue);
    if (values.len() !== 0) {
        sendPin<T>(queue, buffer, snapshot<T>(queue, values));
    }
}

export function upload<T extends Plain>(queue: NativeQueue, values: Slice<T>): NativeBuffer<T> {
    const buffer = allocate<T>(queue, values.len());
    writeTo<T>(queue, buffer, values);
    return buffer;
}

export function fill<T extends Plain>(buffer: NativeBuffer<T>, value: T): void {
    if (viewRange<T>(buffer).count !== 0) {
        repeat<T>(buffer, value);
    }
}

export function copyTo<T extends Plain>(source: NativeBuffer<T>, destination: NativeBuffer<T>): void {
    const a = viewRange<T>(source);
    const b = viewRange<T>(destination);
    if (a.count !== b.count) {
        throw new Error("GPU copy lengths differ");
    }
    if (a.count === 0) {
        return;
    }
    const from = a.home;
    const to = b.home;
    crossQueue(from, to);
    if (a.allocation === b.allocation) {
        if (a.start === b.start) {
            return;
        }
        const gap = a.start > b.start ? a.start - b.start : b.start - a.start;
        if (gap < a.count) {
            const scratch = allocate<T>(from, a.count);
            blit<T>(scratch, source);
            blit<T>(destination, scratch);
            return;
        }
    }
    if (from === to) {
        blit<T>(destination, source);
        return;
    }
    const origin = properties(from).device;
    if (properties(to).device !== origin) {
        if (!canReach(to, origin)) {
            const data = pin<T>(from, a.count, false);
            readPin<T>(source, data);
            order(to, from);
            sendPin<T>(to, destination, data);
            order(from, to);
            return;
        }
        enablePeer(to, from);
    }
    order(to, from);
    blit<T>(destination, source);
}

function readable(queue: NativeQueue): void {
    if (recording(queue)) {
        throw new Error("A GPU recording cannot contain a read");
    }
}

async function receive<T extends Plain>(buffer: NativeBuffer<T>, values: owned<T[] | null>): Task<T[]> {
    const range = viewRange<T>(buffer);
    readable(range.home);
    const data = pin<T>(range.home, range.count, false);
    if (range.count !== 0) {
        readPin<T>(buffer, data);
    }
    await done(range.home);
    if (values === null) {
        return materialize<T>(data);
    }
    return materializeInto<T>(data, move(values));
}

export function download<T extends Plain>(buffer: NativeBuffer<T>): Task<T[]> {
    return receive<T>(buffer, null);
}

export async function downloadInto<T extends Plain>(buffer: NativeBuffer<T>, values: owned<T[]>): Task<T[]> {
    if (values.len() !== viewRange<T>(buffer).count) {
        throw new Error("GPU read length does not match the buffer");
    }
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

    count(): uint32 {
        return this.size;
    }

    load(index: uint32): T {
        if (index >= this.size) {
            throw new Error("GPU staging index out of range");
        }
        return pinnedLoad<T>(this.data, index);
    }

    store(this: mut<Staging<T>>, index: uint32, value: T): void {
        if (index >= this.size) {
            throw new Error("GPU staging index out of range");
        }
        if (this.issued.load()) {
            this.data = clonePin<T>(this.data);
            this.issued.store(false);
        }
        pinnedStore<T>(this.data, index, value);
    }

    private check(buffer: NativeBuffer<T>): void {
        const range = viewRange<T>(buffer);
        if (this.size !== range.count) {
            throw new Error("GPU staging length does not match the buffer");
        }
        if (this.home !== range.home) {
            throw new Error("GPU staging and buffer must use the same queue");
        }
    }

    issue(buffer: NativeBuffer<T>): void {
        this.check(buffer);
        if (this.size === 0) {
            return;
        }
        this.issued.store(true);
        sendPin<T>(this.home, buffer, this.data);
    }

    static async receive<V extends Plain>(buffer: NativeBuffer<V>, values: owned<Staging<V>>): Task<Staging<V>> {
        values.check(buffer);
        readable(values.home);
        if (values.size !== 0) {
            readPin<V>(buffer, values.data);
        }
        await done(values.home);
        values.issued.store(false);
        return move(values);
    }
}
