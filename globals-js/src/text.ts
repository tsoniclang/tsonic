import { TextEncoder as CommonEncoder } from "common:text/codecs";
import {
    nativeCreateTextDecoder, nativeDecode, nativeDecodeInput, type NativeTextDecoder
} from "./text/codec.js";

export class TextEncoder {
    readonly encoding: string;

    constructor() {
        this.encoding = "utf-8";
    }

    encode(text: string): uint8[] {
        return text.toBytes();
    }

    encodeInto(text: string, destination: mut<Slice<uint8>>): TextEncodeIntoResult {
        const counts = new CommonEncoder().encodeInto(text, destination);
        const end = text.at8(counts.written);
        if (end === null) throw new Error("Encoder split a character");
        return new TextEncodeIntoResult(text.offset16(end), counts.written);
    }
}

export class TextEncodeIntoResult {
    readonly read: uint32;
    readonly written: uint32;

    constructor(read: uint32, written: uint32) {
        this.read = read;
        this.written = written;
    }
}

export class TextDecoderOptions {
    fatal: boolean | null;
    ignoreBOM: boolean | null;

    constructor() {
        this.fatal = null;
        this.ignoreBOM = null;
    }
}

export class TextDecodeOptions {
    stream: boolean | null;

    constructor() {
        this.stream = null;
    }
}

export class TextDecoder {
    private readonly decoder: NativeTextDecoder;
    readonly encoding: string;
    readonly fatal: boolean;
    readonly ignoreBOM: boolean;

    constructor() {
        const handle = nativeCreateTextDecoder("utf-8", false, false);
        this.encoding = handle.encoding();
        this.fatal = handle.fatal();
        this.ignoreBOM = handle.ignoreBOM();
        this.decoder = move(handle);
    }

    constructor(label: string) {
        const handle = nativeCreateTextDecoder(label, false, false);
        this.encoding = handle.encoding();
        this.fatal = handle.fatal();
        this.ignoreBOM = handle.ignoreBOM();
        this.decoder = move(handle);
    }

    constructor(label: string, options: TextDecoderOptions) {
        const handle = nativeCreateTextDecoder(label, options.fatal ?? false, options.ignoreBOM ?? false);
        this.encoding = handle.encoding();
        this.fatal = handle.fatal();
        this.ignoreBOM = handle.ignoreBOM();
        this.decoder = move(handle);
    }

    decode(this: mut<TextDecoder>): string {
        return nativeDecode(this.decoder);
    }

    decode(this: mut<TextDecoder>, input: Slice<uint8>): string {
        return nativeDecodeInput(this.decoder, input, false);
    }

    decode(this: mut<TextDecoder>, input: Slice<uint8>, options: TextDecodeOptions): string {
        return nativeDecodeInput(this.decoder, input, options.stream ?? false);
    }
}
