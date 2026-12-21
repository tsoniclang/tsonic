import { invalidRange, isUint32, type uint32 } from "./core.js";
import type { InputBytes } from "./input.js";
import { SourceText } from "./text.js";

export function decodeSource(bytes: InputBytes, byteLimit: uint32): SourceText | "invalid-utf8" | "text-limit" {
    if (!isUint32(byteLimit)) invalidRange("Invalid source byte limit");
    const size = bytes.byteLength;
    if (size > byteLimit) return "text-limit";
    const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
    try {
        const text = decoder.decode(bytes);
        if (text.length === 0xffff_ffff) return "text-limit";
        return new SourceText(text, size);
    } catch (error) {
        if (error instanceof TypeError) return "invalid-utf8";
        if (error instanceof RangeError) return "text-limit";
        throw error;
    }
}
