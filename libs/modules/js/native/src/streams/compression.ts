import { Clone } from "lang:capabilities";
import { Compression, Format, Gzip, Deflate, Raw, Brotli } from "common:compression";
import { TransformStreamTransformer } from "./model";
import { NativeReadableStreamDefaultController, ReadableStreamDefaultController } from "./read";
import { ReadableStream } from "./readable";
import { demand } from "./source";
import { NativeTransformStream, TransformStreamDefaultController } from "./transform";
import { WritableStream } from "./writable";

async function deliver(
    output: owned<NativeReadableStreamDefaultController>,
    codec: owned<Compression>,
    bytes: owned<uint8[]>,
    finish: boolean,
): Task<void> {
    codec.put(move(bytes), finish);
    const controller = new ReadableStreamDefaultController(output);
    while (true) {
        const chunk = codec.next();
        if (chunk === null) {
            return;
        }
        if ((await demand(output.clone(), null, true)) === null) {
            throw new Error("The transform has ended");
        }
        controller.enqueue(move(chunk));
    }
}

function webFormat(name: string): Format {
    if (name === "gzip") {
        return new Gzip();
    }
    if (name === "deflate") {
        return new Deflate();
    }
    if (name === "deflate-raw") {
        return new Raw();
    }
    throw new Error("ERR_INVALID_ARG_VALUE: Unsupported compression format: " + name);
}

function responseFormat(name: string, first: uint8): Format {
    if (name === "br") {
        return new Brotli();
    }
    if (name === "deflate" && (first & 15) !== 8) {
        return new Raw();
    }
    return webFormat(name);
}

function stream(format: string, decompress: boolean): NativeTransformStream {
    let callbacks = new TransformStreamTransformer();
    const codec = new Compression(webFormat(format), decompress, false);
    const end = codec.clone();
    const output = new NativeReadableStreamDefaultController(0);
    const write = output.clone();
    const flush = output.clone();
    callbacks.transform = move((bytes: owned<uint8[]>, controller: TransformStreamDefaultController): Task<void> => {
        return deliver(write.clone(), codec.clone(), move(bytes), false);
    });
    callbacks.flush = move((controller: TransformStreamDefaultController): Task<void> => {
        return deliver(flush.clone(), end.clone(), [], true);
    });
    return new NativeTransformStream(move(callbacks), 1, output);
}

export class CompressionStream implements Clone {
    private readonly handle: NativeTransformStream;
    constructor(format: string) {
        this.handle = stream(format, false);
    }
    readable(): ReadableStream {
        return new ReadableStream(this.handle.output);
    }
    writable(): WritableStream {
        return new WritableStream(this.handle.input);
    }
}

export class DecompressionStream implements Clone {
    private readonly handle: NativeTransformStream;
    constructor(format: string) {
        this.handle = stream(format, true);
    }
    readable(): ReadableStream {
        return new ReadableStream(this.handle.output);
    }
    writable(): WritableStream {
        return new WritableStream(this.handle.input);
    }
}

export class ContentDecoder {
    private readonly codec: Compression;

    constructor(format: string, first: uint8) {
        this.codec = new Compression(responseFormat(format, first), true, format === "gzip");
    }

    put(bytes: owned<uint8[]>, finish: boolean): void {
        this.codec.put(move(bytes), finish);
    }

    next(): uint8[] | null {
        return this.codec.next();
    }
}
