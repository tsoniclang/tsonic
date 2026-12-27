function record(a: int32, b: mut<int32>): int32 { b = 9; return a; }
export function run(): int32 { let n: int32 = 4; const old = n; return record(old, n); }