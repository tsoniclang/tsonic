import { Copyable } from "lang:capabilities";
import { drop } from "lang:classes";
import { AsyncSequence } from "lang:sequences";
import { branches } from "./branches";
import { reportError } from "../subscriptions/report";
import type { TransformStream } from "./transform";
import type { WritableStream } from "./writable";
import { retain } from "./pipe";
import { PipeToOptions, ReadableStreamSource, StreamStrategy } from "./model";
import {
    NativeReadableStream, NativeReadableStreamDefaultController, NativeReadableStreamDefaultReader,
    ReadableStreamDefaultReader, StreamLifetime, cancelRead
} from "./read";
import { bytes, readable, sequence } from "./source";

class Iteration {
    readonly handle: NativeReadableStreamDefaultReader;
    readonly reader: ReadableStreamDefaultReader;

    constructor(handle: NativeReadableStreamDefaultReader, lease: owned<Shared<StreamLifetime> | null>) {
        this.handle = copy(handle);
        this.reader = new ReadableStreamDefaultReader(handle, move(lease));
    }

    @drop
    stop(this: mut<Iteration>): void {
        try { this.handle.stop(""); } catch (error) { reportError(move(error)); }
        try { this.handle.release(); } catch (error) { reportError(move(error)); }
    }
}

async function* iterate(iteration: owned<Iteration>): AsyncSequence<uint8[]> {
    while (true) {
        const item = await iteration.reader.read();
        if (item.done) return;
        const { done, value } = move(item);
        if (value !== null) yield move(value);
    }
}

export class ReadableStream implements Copyable {
    private readonly lease: Shared<StreamLifetime> | null;
    private readonly handle: NativeReadableStream;

    constructor() {
        const handle = new NativeReadableStreamDefaultController(1);
        this.handle = new NativeReadableStream(handle, null);
        this.lease = null;
    }

    constructor(source: owned<ReadableStreamSource>) {
        this.lease = null;
        this.handle = readable(move(source), 1);
    }

    constructor(source: owned<ReadableStreamSource>, strategy: StreamStrategy) {
        this.lease = null;
        this.handle = readable(move(source), strategy.highWaterMark);
    }

    constructor(handle: NativeReadableStream) {
        this.handle = copy(handle);
        this.lease = null;
    }

    constructor(source: owned<AsyncSequence<uint8[]>>, lifetime: owned<StreamLifetime>) {
        this.handle = sequence(move(source));
        this.lease = new Shared<StreamLifetime>(move(lifetime));
    }

    constructor(handle: NativeReadableStream, lease: owned<Shared<StreamLifetime> | null>) {
        this.handle = copy(handle);
        this.lease = move(lease);
    }

    static from(source: owned<AsyncSequence<uint8[]>>): ReadableStream {
        return new ReadableStream(sequence(move(source)));
    }

    static from(data: owned<uint8[]>): ReadableStream {
        return new ReadableStream(bytes(move(data)));
    }

    values(): AsyncSequence<uint8[]> {
        const handle = new NativeReadableStreamDefaultReader(this.handle);
        return iterate(new Iteration(handle, copy(this.lease)));
    }

    getReader(): ReadableStreamDefaultReader {
        const handle = new NativeReadableStreamDefaultReader(this.handle);
        return new ReadableStreamDefaultReader(handle, copy(this.lease));
    }

    locked(): boolean { return this.handle.locked(); }
    cancel(reason: string): Task<void> { return cancelRead(copy(this.handle), 0, reason); }

    pipeTo(destination: WritableStream): Task<void> {
        return this.pipeTo(destination, new PipeToOptions());
    }
    pipeTo(destination: WritableStream, options: PipeToOptions): Task<void> {
        return retain(destination.pipeFrom(this.handle, options), copy(this.lease));
    }
    pipeThrough(transform: TransformStream): ReadableStream {
        return transform.pipeFrom(this.handle, copy(this.lease));
    }

    tee(): ReadableStream[] {
        return branches(this.handle, copy(this.lease));
    }
}
