import { NativeBrotli, nativeBrotli, putBrotli, nextBrotli } from "./brotli";
import { TransformStreamTransformer } from "./model";
import { NativeReadableStreamDefaultController, ReadableStreamDefaultController } from "./read";
import { ReadableStream } from "./readable";
import { demand } from "./source";
import { NativeTransformStream, TransformStreamDefaultController } from "./transform";
import { WritableStream } from "./writable";

declare class NativeCodec implements ImplicitlyCopyable {
    private constructor();
}

declare function nativeCodec(window: int32, decompress: boolean, members: boolean): NativeCodec;
declare function nativePut(codec: NativeCodec, data: owned<uint8[]>, finish: boolean): void;
declare function nativeNext(codec: NativeCodec): uint8[] | null;

function window(format: string): int32 {
    if (format === "gzip") return 31;
    if (format === "deflate") return 15;
    if (format === "deflate-raw") return -15;
    throw new Error("ERR_INVALID_ARG_VALUE: Unsupported compression format: " + format);
}

async function deliver(
    output: owned<NativeReadableStreamDefaultController>, codec: NativeCodec, bytes: owned<uint8[]>, finish: boolean
): Task<void> {
    nativePut(codec, move(bytes), finish);
    const controller = new ReadableStreamDefaultController(output);
    while (true) {
        const chunk = nativeNext(codec);
        if (chunk === null) return;
        if (await demand(copy(output), null, true) === null) throw new Error("The transform has ended");
        controller.enqueue(move(chunk));
    }
}

function stream(format: string, decompress: boolean): NativeTransformStream {
    let callbacks = new TransformStreamTransformer();
    const codec = nativeCodec(window(format), decompress, false);
    const output = new NativeReadableStreamDefaultController(0);
    const write = copy(output);
    const flush = copy(output);
    callbacks.transform = move((bytes: owned<uint8[]>, controller: TransformStreamDefaultController): Task<void> => {
        return deliver(copy(write), codec, move(bytes), false);
    });
    callbacks.flush = move((controller: TransformStreamDefaultController): Task<void> => {
        return deliver(copy(flush), codec, [], true);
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
    private readonly codec: NativeCodec | NativeBrotli;

    constructor(format: string, first: uint8) {
        if (format === "br") this.codec = nativeBrotli();
        else {
            const raw = format === "deflate" && (first & 15) !== 8;
            this.codec = nativeCodec(window(raw ? "deflate-raw" : format), true, format === "gzip");
        }
    }

    put(bytes: owned<uint8[]>, finish: boolean): void {
        if (is<NativeBrotli>(this.codec)) putBrotli(this.codec, move(bytes), finish);
        else nativePut(this.codec, move(bytes), finish);
    }

    next(): uint8[] | null {
        if (is<NativeBrotli>(this.codec)) return nextBrotli(this.codec);
        return nativeNext(this.codec);
    }
}
