import { Clone } from "lang:capabilities";
import { AsyncSequence } from "lang:sequences";
import {
    ReadableSource,
    StreamCompletion,
    StreamStage,
    WritableSink
} from "./contracts";
import { Transform } from "./transform/stage";
import { valuesOf } from "./values";

async function identityChunk(chunk: owned<uint8[]>): Task<uint8[]> {
    return move(chunk);
}

export class PassThrough implements ReadableSource, WritableSink, StreamStage, StreamCompletion, Clone {
    private readonly inner: Transform;

    constructor() {
        this.inner = new Transform((chunk: owned<uint8[]>): Task<uint8[]> => identityChunk(move(chunk)));
    }

    read(): Task<uint8[] | null> {
        return this.inner.read();
    }

    values(): AsyncSequence<uint8[]> {
        return valuesOf((this).clone());
    }

    write(data: owned<uint8[]>): Task<void> {
        return this.inner.write(move(data));
    }

    async write(data: string): Task<void> {
        const inner = this.inner.clone();
        await inner.write(data);
    }

    end(): Task<void> {
        return this.inner.end();
    }

    finished(): Task<void> {
        return this.inner.finished();
    }

    close(): void {
        this.inner.close();
    }

    isClosed(): boolean {
        return this.inner.isClosed();
    }
}
