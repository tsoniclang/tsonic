import { invalidRange, isUint32, type mut, type uint32 } from "./core.js";

export type Words = Uint32Array;

export function emptyWords(): Words {
    return new Uint32Array(0);
}

export function growWords(source: Words, used: uint32, capacity: uint32): Words {
    if (!isUint32(used) || !isUint32(capacity) || used > source.length || capacity < source.length) {
        invalidRange("Invalid packed buffer growth");
    }
    const next = new Uint32Array(capacity);
    next.set(source.subarray(0, used));
    return next;
}

export function wordCapacity(source: Words): uint32 {
    return source.length;
}

export function readWord(source: Words, index: uint32): uint32 {
    const value = source[index];
    if (value === undefined) invalidRange("Invalid packed buffer read");
    return value;
}

export function writeWord(target: mut<Words>, index: uint32, value: uint32): void {
    if (!isUint32(index) || index >= target.length || !isUint32(value)) invalidRange("Invalid packed buffer write");
    target[index] = value;
}
