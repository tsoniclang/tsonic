import { TextEncoder as CommonEncoder } from "common:text/codecs";
import { stripVTControlCharacters as stripVTText } from "util";
import {
    applyStyle, environmentEntries, nativeCreateTextDecoder, nativeDecode,
    nativeDecodeInput, type NativeTextDecoder
} from "./codec.js";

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
        return text.toBytes();
    }

    encodeInto(text: string, destination: mut<Slice<uint8>>): TextEncodeIntoResult {
        const counts = new CommonEncoder().encodeInto(text, destination);
        const end = text.at8(counts.written);
        if (end === null) throw new Error("Encoder split a character");
        return new TextEncodeIntoResult(text.offset16(end), counts.written);
    }
}

export class TextDecoder {
    private readonly decoder: NativeTextDecoder;
    readonly encoding: string;
    readonly fatal: boolean;
    readonly ignoreBOM: boolean;

    constructor(label: string | null, fatal: boolean | null, ignoreBOM: boolean | null) {
        const handle = nativeCreateTextDecoder(label ?? "utf-8", fatal ?? false, ignoreBOM ?? false);
        this.encoding = handle.encoding();
        this.fatal = handle.fatal();
        this.ignoreBOM = handle.ignoreBOM();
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
    for (const entry of entries) result.set(entry.name(), entry.value());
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
