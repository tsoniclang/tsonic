import { toBytes } from "common:text";
import { Rc } from "common:rc";
import { Clone } from "lang:capabilities";
import { AsyncSequence } from "lang:sequences";
import { getDefaultHighWaterMark } from "../../stream";
import {
    ReadableSource,
    StreamCompletion,
    StreamStage,
    WritableSink
} from "../contracts";
import { Duplex } from "../duplex";
import { TransformEndpoint } from "../endpoint";
import { TransformEngine } from "./core";
import { TransformDefinition } from "./state";
import { valuesOf } from "../values";

class DuplexEndpoint implements TransformEndpoint {
    private readonly duplex: Duplex;

    constructor(duplex: owned<Duplex>) {
        this.duplex = move(duplex);
    }

    read(): Task<uint8[] | null> {
        return this.duplex.read();
    }

    write(data: owned<uint8[]>): Task<void> {
        return this.duplex.write(move(data));
    }

    end(): Task<void> {
        return this.duplex.end();
    }

    close(): void {
        this.duplex.close();
    }

    finished(): Task<void> {
        return this.duplex.finished();
    }

    isClosed(): boolean {
        return this.duplex.isClosed();
    }
}

export class Transform implements ReadableSource, WritableSink, StreamStage, StreamCompletion, Clone {
    private readonly box: Rc<TransformEndpoint>;

    constructor(transform: owned<(chunk: owned<uint8[]>) => Task<uint8[]>>) {
        const highWaterMark = getDefaultHighWaterMark(false);
        let flush: (() => Task<uint8[]>) | null = null;
        const definition = new TransformDefinition(move(transform), move(flush));
        const engine = new TransformEngine(move(definition), highWaterMark);
        let endpoint: TransformEndpoint = move(engine);
        this.box = new Rc<TransformEndpoint>(move(endpoint));
    }

    constructor(
        transform: owned<(chunk: owned<uint8[]>) => Task<uint8[]>>,
        flush: owned<() => Task<uint8[]>>
    ) {
        const highWaterMark = getDefaultHighWaterMark(false);
        let stored: (() => Task<uint8[]>) | null = move(flush);
        const definition = new TransformDefinition(move(transform), move(stored));
        const engine = new TransformEngine(move(definition), highWaterMark);
        let endpoint: TransformEndpoint = move(engine);
        this.box = new Rc<TransformEndpoint>(move(endpoint));
    }

    constructor(duplex: owned<Duplex>) {
        const adapter = new DuplexEndpoint(move(duplex));
        let endpoint: TransformEndpoint = move(adapter);
        this.box = new Rc<TransformEndpoint>(move(endpoint));
    }

    read(): Task<uint8[] | null> {
        const box = this.box.clone();
        return box.value.read();
    }

    values(): AsyncSequence<uint8[]> {
        return valuesOf((this).clone());
    }

    write(data: owned<uint8[]>): Task<void> {
        const box = this.box.clone();
        return box.value.write(move(data));
    }

    write(data: string): Task<void> {
        const bytes = data.toBytes();
        const box = this.box.clone();
        return box.value.write(move(bytes));
    }

    end(): Task<void> {
        const box = this.box.clone();
        return box.value.end();
    }

    finished(): Task<void> {
        const box = this.box.clone();
        return box.value.finished();
    }

    close(): void {
        const box = this.box.clone();
        box.value.close();
    }

    isClosed(): boolean {
        const box = this.box.clone();
        return box.value.isClosed();
    }
}
