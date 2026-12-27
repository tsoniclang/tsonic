function twoi(x: int32): int32 { return x * 2; }
export function run(): uint32 { const a = new int32[comptime(twoi(4))](); let total: uint32 = 0; for (const x of a) total += 1; return total; }