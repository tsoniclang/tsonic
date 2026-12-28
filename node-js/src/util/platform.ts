import { stripVTControlCharacters as stripVTText } from "util";
import {
    applyStyle, environmentEntries, nativeCreateTextDecoder, nativeDecode,
    nativeDecodeInput, type NativeTextDecoder
} from "./codec.js";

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
