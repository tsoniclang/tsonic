import { chooseLeft, chooseRight, type Choice } from "./choice.js";
import { invalidRange, isUint32, type uint32 } from "./core.js";
import type { InputBytes } from "./input.js";
import { SourceText } from "./text.js";

export function decodeSource(bytes: InputBytes, byteLimit: uint32): Choice<SourceText, boolean> {
    if (!isUint32(byteLimit)) invalidRange("Invalid source byte limit");
    const size = bytes.byteLength;
    if (size > byteLimit) return chooseRight<SourceText, boolean>(true);
    const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
    try {
        const text = decoder.decode(bytes);
        if (text.length === 0xffff_ffff) return chooseRight<SourceText, boolean>(true);
        return chooseLeft<SourceText, boolean>(new SourceText(text, size));
    } catch (error) {
        if (error instanceof TypeError) return chooseRight<SourceText, boolean>(false);
        if (error instanceof RangeError) return chooseRight<SourceText, boolean>(true);
        throw error;
    }
}
