function f<N extends comptime<uint32>>(x: int32): int32 { try { return x << comptime(N + 1); } catch { return 7; } }
const j = f<30>(1);
export function run(): int32 { return j; }