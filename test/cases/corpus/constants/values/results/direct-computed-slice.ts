function sum(l: Slice<int32>): int32 { let n = 0; for (const x of l) n += x; return n; }
export function run(): int32 { return sum(comptime([1, 2])); }