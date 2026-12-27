function same(i: uint32): uint32 { return i; }
function f<N extends comptime<uint32>>(xs: int32[4], i: uint32): int32 { const at: uint32 = N; try { return xs[at]; } catch { return 99; } }
export function run(): int32 { return f<9>([1, 2, 3, 4], 9); }