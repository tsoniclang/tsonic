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

// Keep the caller's first row observation while admission sorts its indices.
export class InputWindow<Value> {
    readonly #observed: (Value | null)[] = [];
    readonly #items: InputList<Value>;

    constructor(items: InputList<Value>) {
        this.#items = items;
    }

    at(index: uint32): Value | null {
        if (index === this.#observed.length) this.#observed.push(inputAt(this.#items, index));
        return this.#observed[index] ?? null;
    }
}

export function inputWindow<Value>(items: InputList<Value>): InputWindow<Value> {
    return new InputWindow(items);
}

export function observedAt<Value>(rows: InputWindow<Value>, index: uint32): Value | null {
    return rows.at(index);
}

// An exact managed view keeps its backing alive. This operation reads no bytes.
export function holdBytes(bytes: InputBytes): InputBytes | null {
    return bytes instanceof Uint8Array && bytes.buffer instanceof ArrayBuffer && !bytes.buffer.detached ? bytes : null;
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
