declare function listMemory<T extends Plain>(count: uint32, kind: uint8): T[];
declare function arrayMemory<T extends Plain, N extends comptime<uint32>>(count: uint32, kind: uint8): T[N];

export function unfilled<T extends Plain>(count: uint32): T[] {
    const kind: uint8 = comptime(is<T>(uint8(0))) ? 1 : 0;
    return unsafe(() => listMemory<T>(count, kind));
}

export function unfilledArray<T extends Plain, N extends comptime<uint32>>(): T[N] {
    const kind: uint8 = comptime(is<T>(uint8(0))) ? 1 : comptime(is<T>(float16(0))) ? 2 : 0;
    return unsafe(() => arrayMemory<T, N>(N, kind));
}
