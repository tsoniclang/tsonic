function made(): int32[] { return [3, 4]; }
function* g(): Sequence<int32> { for (const n of made()) { yield 1; yield n; } }
export function run(): int32 { let all: int32 = 0; for (const n of g()) all = all * 10 + n; return all; }