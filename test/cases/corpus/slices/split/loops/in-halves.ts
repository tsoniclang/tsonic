function fill(part: mut<Slice<int32>>, n: int32): void { for (let i: uint32 = 0; i < part.count; i += 1) part[i] = n; }
function total(part: Slice<int32>): int32 { let n = 0; for (const x of part) n = n * 10 + x; return n; }
function paint(part: mut<Slice<int32>>, n: int32): int32 { if (part.count === 0) return n; if (part.count === 1) { part[0] = n; return n + 1; } let [low, high]: mut<Slice<int32>> = part.split(part.count / 2); const next = paint(low, n); return paint(high, next); }
export function run(): int32 { let xs: int32[] = [0, 0, 0, 0, 0]; paint(xs, 1); return total(xs); }