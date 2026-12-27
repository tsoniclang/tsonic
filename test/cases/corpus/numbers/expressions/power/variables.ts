function p(n: int32, e: uint32): int32 { return n ** e; }
export function run(): int32 { return p(2, 10) + p(-2, 31) + p(0, 0); }