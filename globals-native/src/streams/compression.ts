import { Compression } from "common:compression";
import { TransformStreamTransformer } from "./model";
import { NativeReadableStreamDefaultController, ReadableStreamDefaultController } from "./read";
import { ReadableStream } from "./readable";
import { demand } from "./source";
import { NativeTransformStream, TransformStreamDefaultController } from "./transform";
import { WritableStream } from "./writable";

async function deliver(
    output: owned<NativeReadableStreamDefaultController>, codec: owned<Compression>, bytes: owned<uint8[]>, finish: boolean
): Task<void> {
    codec.put(move(bytes), finish);
    const controller = new ReadableStreamDefaultController(output);
    while (true) {
        const chunk = codec.next();
        if (chunk === null) return;
        if (await demand(copy(output), null, true) === null) throw new Error("The transform has ended");
        controller.enqueue(move(chunk));
    }
}

function stream(format: string, decompress: boolean): NativeTransformStream {
    let callbacks = new TransformStreamTransformer();
    if (format !== "gzip" && format !== "deflate" && format !== "deflate-raw") {
        throw new Error("ERR_INVALID_ARG_VALUE: Unsupported compression format: " + format);
    }
    const codec = new Compression(format, decompress, false);
    const end = copy(codec);
    const output = new NativeReadableStreamDefaultController(0);
    const write = copy(output);
    const flush = copy(output);
    callbacks.transform = move((bytes: owned<uint8[]>, controller: TransformStreamDefaultController): Task<void> => {
        return deliver(copy(write), copy(codec), move(bytes), false);
    });
    callbacks.flush = move((controller: TransformStreamDefaultController): Task<void> => {
        return deliver(copy(flush), copy(end), [], true);
    });
    return new NativeTransformStream(move(callbacks), 1, output);
}

export class CompressionStream implements Copyable {
    private readonly handle: NativeTransformStream;
    constructor(format: string) { this.handle = stream(format, false); }
    readable(): ReadableStream { return new ReadableStream(this.handle.output); }
    writable(): WritableStream { return new WritableStream(this.handle.input); }
}

export class DecompressionStream implements Copyable {
    private readonly handle: NativeTransformStream;
    constructor(format: string) { this.handle = stream(format, true); }
    readable(): ReadableStream { return new ReadableStream(this.handle.output); }
    writable(): WritableStream { return new WritableStream(this.handle.input); }
}

export class ContentDecoder {
    private readonly codec: Compression;

    constructor(format: string, first: uint8) {
        const raw = format === "deflate" && (first & 15) !== 8;
        this.codec = new Compression(raw ? "deflate-raw" : format, true, format === "gzip");
    }

    put(bytes: owned<uint8[]>, finish: boolean): void {
        this.codec.put(move(bytes), finish);
    }

    next(): uint8[] | null { return this.codec.next(); }
}
