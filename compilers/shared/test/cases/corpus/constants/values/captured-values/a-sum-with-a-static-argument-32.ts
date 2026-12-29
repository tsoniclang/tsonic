function f<N extends comptime<uint32>>(x: int32): int32 { const a: uint32 = N + 1; const h: (v: int32) => int32 = v => v << a; return h(x); }
export function run(): int32 { return f<31>(1); }