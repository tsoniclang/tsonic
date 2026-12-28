import { attr, native } from "lang:attributes";
import { Plain } from "lang:capabilities";
import { unsafe } from "lang:unsafe";
import { comptime } from "lang:comptime";
import { listMemory, arrayMemory } from "common:memory";

attr(native({ requires: { text: "Write all elements before reading, copying, exposing or relocating the list." } }));
export function unfilled<T extends Plain>(count: uint32): T[] {
    return unsafe(() => listMemory<T>(count));
}

attr(native({ requires: { text: "Write all elements before reading, copying or exposing the array." } }));
export function unfilledArray<T extends Plain, N extends comptime<uint32>>(): T[N] {
    return unsafe(() => arrayMemory<T, N>());
}
