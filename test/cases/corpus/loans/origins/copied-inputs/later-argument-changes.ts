function up(n: mut<int32>): int32 { n += 1; return n; }
function two(a: int32, b: int32): int32 { return a * 10 + b; }
export function run(): int32 { let n: int32 = 1; return two(n, up(n)); }