import { toBytes } from "common:text";
import { Clone } from "lang:capabilities";
import { Sequence, AsyncSequence } from "lang:sequences";
import { Completion } from "./completion";
import {
    ReadableSource,
    StreamCompletion,
    WritableSink
} from "./contracts";
import { pipeline } from "./pipeline";
import { ReadableCore } from "./readable-core";
import { SequenceSource } from "./sequence-source";
import { valuesOf } from "./values";

async function* sequenceToAsync(
    source: owned<Sequence<uint8[]>>
): AsyncSequence<uint8[]> {
    yield* move(source);
}

async function* singleChunk(data: owned<uint8[]>): AsyncSequence<uint8[]> {
    yield move(data);
}

export class Readable implements ReadableSource, StreamCompletion, Clone {
    private readonly core: ReadableCore;

    constructor(source: owned<AsyncSequence<uint8[]>>) {
        const sequence = new SequenceSource(move(source));
        const completion = new Completion(true, false);
        this.core = new ReadableCore(move(sequence), completion.clone());
    }

    constructor(source: owned<ReadableSource>) {
        const completion = new Completion(true, false);
        this.core = new ReadableCore(move(source), completion.clone());
    }

    static from(source: owned<AsyncSequence<uint8[]>>): Readable {
        return new Readable(move(source));
    }

    static from(source: owned<Sequence<uint8[]>>): Readable {
        const sequence = sequenceToAsync(move(source));
        return new Readable(move(sequence));
    }

    static from(data: owned<uint8[]>): Readable {
        const sequence = singleChunk(move(data));
        return new Readable(move(sequence));
    }

    static from(text: string): Readable {
        const data = text.toBytes();
        const sequence = singleChunk(move(data));
        return new Readable(move(sequence));
    }

    read(): Task<uint8[] | null> {
        return this.core.read();
    }

    values(): AsyncSequence<uint8[]> {
        return valuesOf((this).clone());
    }

    pipe(destination: owned<WritableSink>): Task<void> {
        let source: ReadableSource = (this).clone();
        return pipeline(move(source), move(destination));
    }

    finished(): Task<void> {
        return this.core.finished();
    }

    close(): void {
        this.core.close();
    }

    isClosed(): boolean {
        return this.core.isClosed();
    }

    isDisturbed(): boolean {
        return this.core.disturbed();
    }
}
