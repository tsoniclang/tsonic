import { toBytes } from "common:text";
import { Mutex } from "common:mutex";
import { Rc } from "common:rc";
import { Clone } from "lang:capabilities";
import { AsyncSequence } from "lang:sequences";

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

export class Duplex implements ReadableSource, WritableSink, StreamStage, StreamCompletion, Clone {
    private readonly readerCore: ReadableCore;
    private readonly writerCore: WritableCore;
    private readonly state: Rc<Mutex<DuplexState>>;
    private readonly completion: Completion;

    constructor(reader: owned<ReadableSource>, writer: owned<WritableSink>) {
        const completion = new Completion(true, true);
        this.completion = completion.clone();
        this.readerCore = new ReadableCore(move(reader), completion.clone());
        this.writerCore = new WritableCore(move(writer), completion.clone());
        this.state = new Rc<Mutex<DuplexState>>(new Mutex<DuplexState>(new DuplexState()));
    }

    constructor(reader: owned<ReadableSource>, writer: owned<WritableSink>, completion: Completion) {
        this.completion = completion.clone();
        this.readerCore = new ReadableCore(move(reader), completion.clone());
        this.writerCore = new WritableCore(move(writer), completion.clone());
        this.state = new Rc<Mutex<DuplexState>>(new Mutex<DuplexState>(new DuplexState()));
    }

    read(): Task<uint8[] | null> {
        return this.readerCore.read();
    }

    values(): AsyncSequence<uint8[]> {
        return valuesOf((this).clone());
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
        const completion = this.completion.clone();
        return completion.finished();
    }

    close(): void {
        const state = this.state.clone();
        {
            let guard = state.value.lock();
            if (guard.value.closed) {
                return;
            }
            guard.value.closed = true;
        }
        const readerCore = this.readerCore.clone();
        const writerCore = this.writerCore.clone();
        let failureText: string | null = null;
        try {
            readerCore.close();
        } catch (error) {
            failureText = error.message;
        }
        try {
            writerCore.close();
        } catch (error) {
            failureText = chooseError(failureText, error.message);
        }
        if (failureText !== null) {
            throw new Error(move(failureText));
        }
    }

    isClosed(): boolean {
        const state = this.state.clone();
        let guard = state.value.lock();
        return guard.value.closed;
    }
}
