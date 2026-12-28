import type { EnvironmentEntry } from "../process/environment";
import { stripVTControlCharacters as stripVTText } from "util";

declare function applyStyle(formats: Slice<string>, text: string): string;

declare function environmentEntries(content: string): EnvironmentEntry[];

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

export class TextEncodeIntoResult {
    readonly read: uint32;
    readonly written: uint32;

    constructor(read: uint32, written: uint32) {
        this.read = read;
        this.written = written;
    }
}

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

export class TextDecoder {
    private readonly decoder: NativeTextDecoder;
    readonly encoding: string;
    readonly fatal: boolean;
    readonly ignoreBOM: boolean;

    constructor(label: string | null, fatal: boolean | null, ignoreBOM: boolean | null) {
        const handle = nativeCreateTextDecoder(label ?? "utf-8", fatal ?? false, ignoreBOM ?? false);
        this.encoding = nativeDecoderEncoding(handle);
        this.fatal = nativeDecoderFatal(handle);
        this.ignoreBOM = nativeDecoderIgnoreBOM(handle);
        this.decoder = move(handle);
    }

    decode(this: mut<TextDecoder>): string {
        return nativeDecode(this.decoder);
    }

    decode(this: mut<TextDecoder>, data: Slice<uint8>): string {
        return nativeDecodeInput(this.decoder, data, false);
    }

    decode(this: mut<TextDecoder>, data: Slice<uint8>, stream: boolean): string {
        return nativeDecodeInput(this.decoder, data, stream);
    }
}

export function parseEnv(content: string): Map<string, string> {
    const entries = environmentEntries(content);
    let result = new Map<string, string>();
    for (const entry of entries) result.set(entry.name, entry.value);
    return move(result);
}

export function stripVTControlCharacters(text: string): string {
    return stripVTText(text);
}

export function styleText(format: string, text: string): string {
    const formats: string[] = [format];
    return applyStyle(formats, text);
}

export function styleText(formats: Slice<string>, text: string): string {
    return applyStyle(formats, text);
}
