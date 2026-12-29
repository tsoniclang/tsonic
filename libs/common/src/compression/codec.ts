import { replace } from "../ownership";
import { pooled } from "../threads";
import { coding, Coding, Options, Delivery } from "./options";
import { Input } from "./input";
import { Deflate } from "./deflate";
import { Inflate } from "./framing";
import { BrotliWriter } from "./brotli/writer";
import { BrotliReader } from "./brotli/reader";
import { ZstdWriter } from "./zstd/writer";
import { ZstdReader } from "./zstd/reader";

type Engine = Deflate | Inflate | ZstdReader | ZstdWriter | BrotliReader | BrotliWriter;

function engine(settings: Coding, dictionary: owned<uint8[] | null>, members: boolean, strict: boolean): Engine {
    const method = settings.method;
    if (method === "brotliDecompress" || method === "brotliCompress") {
        if (dictionary !== null) {
            throw new Error("ERR_INVALID_ARG_VALUE: Unsupported Brotli dictionary");
        }
        if (method === "brotliCompress") {
            return new BrotliWriter(settings.level, settings.windowBits, settings.mode);
        }
        return new BrotliReader();
    }
    if (method === "zstdCompress" || method === "zstdDecompress") {
        if (dictionary !== null) {
            throw new Error("ERR_INVALID_ARG_VALUE: Unsupported Zstandard dictionary");
        }
        if (method === "zstdCompress") {
            return new ZstdWriter(settings.level);
        }
        return new ZstdReader();
    }
    if (method === "inflate" || method === "inflateRaw" || method === "gunzip" || method === "unzip") {
        return new Inflate(settings, move(dictionary), members, strict);
    }
    if (method === "deflate" || method === "deflateRaw" || method === "gzip") {
        return new Deflate(settings, dictionary);
    }
    throw new Error("ERR_INVALID_ARG_VALUE: The compression method is not supported");
}

export class Codec {
    private engine: Engine;
    private input: Input;
    private readonly delivery: Delivery;
    private output: uint8[] | null;

    constructor(
        method: string,
        options: Options,
        dictionary: owned<uint8[] | null>,
        members: boolean,
        strict: boolean,
    ) {
        this.delivery = new Delivery(options);
        this.engine = engine(coding(method, options), move(dictionary), members, strict);
        this.input = new Input();
        this.output = null;
    }

    put(this: mut<Codec>, bytes: owned<uint8[]>, finish: boolean): void {
        this.input.begin(move(bytes), finish);
    }

    private pull(this: mut<Codec>): uint8[] {
        const flush = this.input.final() ? this.delivery.finish : this.delivery.flush;
        if (is<BrotliWriter>(this.engine)) {
            return this.engine.pull(this.input, this.delivery.chunk, flush);
        }
        if (is<BrotliReader>(this.engine)) {
            return this.engine.pull(this.input, this.delivery.chunk, flush);
        }
        if (is<ZstdWriter>(this.engine)) {
            return this.engine.pull(this.input, this.delivery.chunk, flush);
        }
        if (is<ZstdReader>(this.engine)) {
            return this.engine.pull(this.input, this.delivery.chunk, flush);
        }
        if (is<Inflate>(this.engine)) {
            return this.engine.pull(this.input, this.delivery.chunk, flush);
        }
        return this.engine.pull(this.input, this.delivery.chunk, flush);
    }

    next(this: mut<Codec>): uint8[] | null {
        if (!this.input.ready()) {
            return null;
        }
        try {
            const bytes = this.pull();
            if (bytes.len() !== 0) {
                return move(bytes);
            }
            if (this.input.ready()) {
                throw new Error("Compression made no progress");
            }
            return null;
        } catch (error) {
            this.input.fail(error.message);
            throw move(error);
        }
    }

    collect(this: mut<Codec>, bytes: owned<uint8[]>): uint8[] {
        this.put(move(bytes), true);
        let result: uint8[] = [];
        while (true) {
            const output = this.next();
            if (output === null) {
                return move(result);
            }
            if (output.len() > this.delivery.maximum - result.len()) {
                throw new Error("ERR_BUFFER_TOO_LARGE: The buffer exceeds maxOutputLength");
            }
            if (result.len() === 0) {
                result = move(output);
            } else {
                for (const byte of output) {
                    result.push(byte);
                }
            }
        }
    }

    stage(this: mut<Codec>): void {
        const bytes = this.next();
        this.output = move(bytes);
    }

    take(this: mut<Codec>): uint8[] | null {
        return replace(this.output, null);
    }
}

type Request = { codec: Codec; data: uint8[] };

function collect(request: owned<Request>): uint8[] {
    const { codec, data } = move(request);
    let current = move(codec);
    return current.collect(move(data));
}

export function task(codec: owned<Codec>, data: owned<uint8[]>): Task<uint8[]> {
    const request: Request = { codec: move(codec), data: move(data) };
    return pooled<uint8[]>(() => collect(move(request)));
}

function advance(state: owned<Codec>): Codec {
    let codec = move(state);
    codec.stage();
    return move(codec);
}

export function step(state: owned<Codec>, data: owned<uint8[] | null>, final: boolean): Task<Codec> {
    let codec = move(state);
    if (data !== null) {
        codec.put(move(data), final);
    }
    return pooled<Codec>(() => advance(move(codec)));
}
