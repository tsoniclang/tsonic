// Owns TextEncoder, TextDecoder and their result and option value classes.

declare class NativeTextDecoder implements ImplicitlyCopyable {
}

declare function nativeCreateTextDecoder(
    label: string,
    fatal: boolean,
    ignoreBOM: boolean
): NativeTextDecoder;
declare function nativeDecoderEncoding(decoder: NativeTextDecoder): string;
declare function nativeDecoderFatal(decoder: NativeTextDecoder): boolean;
declare function nativeDecoderIgnoreBOM(decoder: NativeTextDecoder): boolean;
declare function nativeDecode(decoder: NativeTextDecoder): string;
declare function nativeDecodeInput(
    decoder: NativeTextDecoder,
    input: Slice<uint8>,
    stream: boolean
): string;
declare function nativeEncode(text: string): uint8[];
type NativeCounts = { read: uint32, written: uint32 };
declare function nativeEncodeInto(text: string, destination: mut<Slice<uint8>>): NativeCounts;

export class TextEncoder {
    readonly encoding: string;

    constructor() {
        this.encoding = "utf-8";
    }

    encode(text: string): uint8[] {
        return nativeEncode(text);
    }

    encodeInto(text: string, destination: mut<Slice<uint8>>): TextEncodeIntoResult {
        const counts = nativeEncodeInto(text, destination);
        return new TextEncodeIntoResult(counts.read, counts.written);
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
        this.encoding = nativeDecoderEncoding(handle);
        this.fatal = nativeDecoderFatal(handle);
        this.ignoreBOM = nativeDecoderIgnoreBOM(handle);
        this.decoder = move(handle);
    }

    constructor(label: string) {
        const handle = nativeCreateTextDecoder(label, false, false);
        this.encoding = nativeDecoderEncoding(handle);
        this.fatal = nativeDecoderFatal(handle);
        this.ignoreBOM = nativeDecoderIgnoreBOM(handle);
        this.decoder = move(handle);
    }

    constructor(label: string, options: TextDecoderOptions) {
        const handle = nativeCreateTextDecoder(label, options.fatal ?? false, options.ignoreBOM ?? false);
        this.encoding = nativeDecoderEncoding(handle);
        this.fatal = nativeDecoderFatal(handle);
        this.ignoreBOM = nativeDecoderIgnoreBOM(handle);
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
