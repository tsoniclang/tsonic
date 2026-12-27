function f<N extends comptime<uint32>>(x: int32): int32 { const h: (v: int32) => int32 = v => v << comptime(N); return h(x); }
export function run(): int32 { return f<31>(1); }