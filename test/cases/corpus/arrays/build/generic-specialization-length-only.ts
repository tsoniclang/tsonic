function empty<N extends comptime<uint32>>(): string[N] { return new string[N](); }
function packed<N extends comptime<uint32>>(): int32[N] { return [1, 2]; }
export function run(flag: boolean): int32 {
    const a = empty<0>();
    const b = packed<2>();
    return int32(a.slice(0).count + b.slice(0).count) + (flag ? b[0] : b[1]);
}