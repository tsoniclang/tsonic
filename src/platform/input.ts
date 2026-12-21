import { invalidRange, isUint32, type uint32 } from "./core.js";

export type InputList<Value> = readonly Value[];
export type InputBytes = Uint8Array;
export type ByteWidth = number;

export function singleInput<Value>(item: Value): InputList<Value> {
    return [item];
}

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

export function requestWidth(count: uint32): ByteWidth {
    if (!isUint32(count)) invalidRange("Invalid counter width");
    return count;
}

export function narrowWidth(width: ByteWidth): uint32 | null {
    return isUint32(width) ? width : null;
}

export function byteWidth(bytes: InputBytes): ByteWidth {
    return bytes.byteLength;
}
