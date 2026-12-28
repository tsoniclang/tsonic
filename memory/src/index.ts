import { Plain } from "lang:capabilities";
import { unsafe } from "lang:unsafe";
import { comptime } from "lang:comptime";
import { listMemory, arrayMemory } from "common:memory";

export function unfilled<T extends Plain>(count: uint32): T[] {
    return unsafe(() => listMemory<T>(count));
}

export function unfilledArray<T extends Plain, N extends comptime<uint32>>(): T[N] {
    return unsafe(() => arrayMemory<T, N>());
}
