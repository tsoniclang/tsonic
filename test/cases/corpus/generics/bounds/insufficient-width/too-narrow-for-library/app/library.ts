export function recurse(n: int32): int32 {
    if (n === 0) return 0;
    return checked(n + recurse(n - 1));
}
export function sum(n: int32): int32 {
    let value: int32 = 0;
    for (let i: int32 = 1; i <= n; i += 1) value = checked(value + i);
    return value;
}
export function width<N extends comptime<uint32>>(): uint32 {
    let values = new uint32[N]();
    values[3] = N;
    return values[3];
}