import { Atomic } from "common:atomic";
import { drop } from "lang:classes";

import { ReadableSource, WritableSink } from "./contracts";

export interface TransformEndpoint {
    read(): Task<uint8[] | null>;
    write(data: owned<uint8[]>): Task<void>;
    end(): Task<void>;
    close(): void;
    finished(): Task<void>;
    isClosed(): boolean;
}

export class ReadableEndpoint {
    private readonly closed: Atomic<boolean>;
    readonly source: origins<ReadableSource, source>;

    constructor(source: owned<ReadableSource>) {
        this.closed = new Atomic<boolean>(false);
        this.source = move(source);
    }

    read(): Task<uint8[] | null> {
        return this.source.read();
    }

    close(): void {
        if (this.closed.load()) {
            return;
        }
        this.closed.store(true);
        this.source.close();
    }

    @drop
    release(this: mut<ReadableEndpoint>): void {
        try {
            this.close();
        } catch {}
    }
}

export class WritableEndpoint {
    private readonly closed: Atomic<boolean>;
    readonly sink: origins<WritableSink, sink>;

    constructor(sink: owned<WritableSink>) {
        this.closed = new Atomic<boolean>(false);
        this.sink = move(sink);
    }

    write(data: owned<uint8[]>): Task<void> {
        return this.sink.write(move(data));
    }

    end(): Task<void> {
        return this.sink.end();
    }

    close(): void {
        if (this.closed.load()) {
            return;
        }
        this.closed.store(true);
        this.sink.close();
    }

    @drop
    release(this: mut<WritableEndpoint>): void {
        try {
            this.close();
        } catch {}
    }
}
