import type { uint32 } from "./core.js";
import { SourceText } from "./text.js";

export type InputList<Value> = readonly Value[];
export type InputBytes = Uint8Array;
export type ByteWidth = number;

export function validInputs<Value>(items: InputList<Value>): boolean {
    return Array.isArray(items);
}

export function inputCount<Value>(items: InputList<Value>): uint32 {
    return items.length;
}

export function inputAt<Value>(items: InputList<Value>, index: uint32): Value | null {
    return items[index] ?? null;
}

export function validBytes(bytes: InputBytes): boolean {
    return bytes instanceof Uint8Array && bytes.buffer instanceof ArrayBuffer && !bytes.buffer.detached;
}

export function byteWidth(bytes: InputBytes): ByteWidth {
    return bytes.byteLength;
}

export function decode(bytes: InputBytes, remaining: uint32): SourceText | "invalid-utf8" | "text-limit" {
    return SourceText.decode(bytes, remaining);
}
