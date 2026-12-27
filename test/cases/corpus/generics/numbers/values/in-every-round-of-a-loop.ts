function f<N extends comptime<int32>>(xs: int32[4]): int32 {
    let t = 0;
    for (let i = 0; i < 3; i += 1) { const b: int32 = N; const c = i; t += xs[uint32(b)] + xs[uint32(c)]; }
    return t;
}
export function run(): int32 { return f<1>([5, 6, 7, 8]); }