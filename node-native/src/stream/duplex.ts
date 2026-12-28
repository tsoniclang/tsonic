import { Copyable } from "lang:capabilities";
import { AsyncSequence } from "lang:sequences";
import { Mutex } from "lang:threads";
import { Completion } from "./completion";
import {
    ReadableSource,
    StreamCompletion,
    StreamStage,
    WritableSink
} from "./contracts";
import { ReadableCore } from "./readable-core";
import { chooseError } from "./state";
import { valuesOf } from "./values";
import { WritableCore } from "./writable-core";

class DuplexState {
    closed: boolean;

    constructor() {
        this.closed = false;
    }
}

export class Duplex implements ReadableSource, WritableSink, StreamStage, StreamCompletion, Copyable {
    private readonly readerCore: ReadableCore;
    private readonly writerCore: WritableCore;
    private readonly state: Shared<Mutex<DuplexState>>;
    private readonly completion: Completion;

    constructor(reader: owned<ReadableSource>, writer: owned<WritableSink>) {
        const completion = new Completion(true, true);
        this.completion = copy(completion);
        this.readerCore = new ReadableCore(move(reader), copy(completion));
        this.writerCore = new WritableCore(move(writer), copy(completion));
        this.state = new Shared<Mutex<DuplexState>>(new Mutex<DuplexState>(new DuplexState()));
    }

    constructor(reader: owned<ReadableSource>, writer: owned<WritableSink>, completion: Completion) {
        this.completion = copy(completion);
        this.readerCore = new ReadableCore(move(reader), copy(completion));
        this.writerCore = new WritableCore(move(writer), copy(completion));
        this.state = new Shared<Mutex<DuplexState>>(new Mutex<DuplexState>(new DuplexState()));
    }

    read(): Task<uint8[] | null> {
        return this.readerCore.read();
    }

    values(): AsyncSequence<uint8[]> {
        return valuesOf(copy(this));
    }

    write(data: owned<uint8[]>): Task<void> {
        return this.writerCore.write(move(data));
    }

    write(data: string): Task<void> {
        const bytes = data.toBytes();
        return this.writerCore.write(move(bytes));
    }

    end(): Task<void> {
        return this.writerCore.end();
    }

    finished(): Task<void> {
        const completion = copy(this.completion);
        return completion.finished();
    }

    close(): void {
        const state = copy(this.state);
        {
            using guard = state.value.lock();
            if (guard.value.closed) {
                return;
            }
            guard.value.closed = true;
        }
        const readerCore = copy(this.readerCore);
        const writerCore = copy(this.writerCore);
        let failureText: string | null = null;
        try {
            readerCore.close();
        } catch (error) {
            failureText = copy(error.message);
        }
        try {
            writerCore.close();
        } catch (error) {
            failureText = chooseError(failureText, copy(error.message));
        }
        if (failureText !== null) {
            throw new Error(move(failureText));
        }
    }

    isClosed(): boolean {
        const state = copy(this.state);
        using guard = state.value.lock();
        return guard.value.closed;
    }
}
