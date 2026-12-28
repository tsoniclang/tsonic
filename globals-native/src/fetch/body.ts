import { Copyable } from "lang:capabilities";
import { AsyncSequence } from "lang:sequences";
import { Mutex } from "lang:threads";
import { joinBytes } from "../text/join";
import { ReadableStream, ReadableStreamDefaultReader } from "../streams";
import { Blob } from "./blob";
import { FormData } from "./formdata";
import { Multipart } from "./multipart";

function consumed(): never {
    throw new Error("ERR_BODY_USED: The body is already in use");
}

class BodyState {
    stream: ReadableStream | null;
    reader: ReadableStreamDefaultReader | null;
    used: boolean;
    chunked: boolean;

    constructor(stream: owned<ReadableStream | null>) {
        this.stream = move(stream);
        this.reader = null;
        this.used = false;
        this.chunked = false;
    }

    take(this: mut<BodyState>): ReadableStream | null {
        if (this.used) consumed();
        this.used = true;
        return replace(this.stream, null);
    }

    next(this: mut<BodyState>): ReadableStreamDefaultReader | null {
        if (!this.chunked) {
            const stream = this.take();
            this.chunked = true;
            if (stream !== null) this.reader = stream.getReader();
        }
        return copy(this.reader);
    }
}

function store(stream: owned<ReadableStream | null>): Shared<Mutex<BodyState>> {
    return new Shared<Mutex<BodyState>>(new Mutex<BodyState>(new BodyState(move(stream))));
}

async function collect(stream: owned<ReadableStream | null>): Task<uint8[]> {
    if (stream === null) return [];
    let chunks: uint8[][] = [];
    for await (const chunk of stream.values()) {
        if (chunk.count > 0) chunks.add(move(chunk));
    }
    if (chunks.count === 1) return chunks.remove(0);
    return joinBytes(chunks);
}

async function read(
    state: owned<Shared<Mutex<BodyState>>>, reader: owned<ReadableStreamDefaultReader | null>
): Task<uint8[] | null> {
    if (reader === null) return null;
    const result = await reader.read();
    if (!result.done) {
        const { done, value } = move(result);
        return move(value);
    }
    reader.releaseLock();
    using guard = state.value.lock();
    guard.value.reader = null;
    return null;
}

export class BodyHold implements Copyable {
    private readonly state: Shared<Mutex<BodyState>>;
    readonly type: string;
    readonly present: boolean;

    constructor() {
        this.state = store(null);
        this.type = "";
        this.present = false;
    }
    constructor(data: Slice<uint8>) {
        this.state = store(ReadableStream.from([...data]));
        this.type = "";
        this.present = true;
    }
    constructor(text: string) {
        this.state = store(ReadableStream.from(text.toBytes()));
        this.type = "text/plain;charset=UTF-8";
        this.present = true;
    }
    constructor(blob: Blob) {
        this.state = store(blob.stream());
        this.type = blob.type;
        this.present = true;
    }
    constructor(form: FormData) {
        const { bytes, type } = new Multipart(form);
        this.state = store(ReadableStream.from(move(bytes)));
        this.type = type;
        this.present = true;
    }
    constructor(stream: owned<ReadableStream>) {
        this.state = store(ReadableStream.from(stream.values()));
        this.type = "";
        this.present = true;
    }
    constructor(stream: owned<ReadableStream>, type: string) {
        this.state = store(move(stream));
        this.type = type;
        this.present = true;
    }

    used(): boolean {
        using guard = this.state.value.lock();
        return guard.value.used;
    }

    private take(): ReadableStream | null {
        using guard = this.state.value.lock();
        return guard.value.take();
    }

    body(): ReadableStream | null {
        return this.present ? this.take() : null;
    }

    values(): AsyncSequence<uint8[]> | null {
        const stream = this.body();
        return stream === null ? null : stream.values();
    }

    bytes(): Task<uint8[]> { return collect(this.take()); }

    readChunk(): Task<uint8[] | null> {
        let reader: ReadableStreamDefaultReader | null;
        {
            using guard = this.state.value.lock();
            reader = guard.value.next();
        }
        return read(copy(this.state), move(reader));
    }

    clone(): BodyHold {
        using guard = this.state.value.lock();
        if (guard.value.used) consumed();
        if (guard.value.stream === null) return new BodyHold();
        const branches = guard.value.stream.tee();
        guard.value.stream = copy(branches[0]);
        return new BodyHold(copy(branches[1]), this.type);
    }

    cancel(): void {
        let stream: ReadableStream | null;
        let reader: ReadableStreamDefaultReader | null;
        {
            using guard = this.state.value.lock();
            stream = replace(guard.value.stream, null);
            reader = replace(guard.value.reader, null);
            guard.value.used = true;
            guard.value.chunked = false;
        }
        if (reader !== null) {
            const pending = reader.cancel("");
            reader.releaseLock();
        } else if (stream !== null) {
            const pending = stream.cancel("");
        }
    }
}
