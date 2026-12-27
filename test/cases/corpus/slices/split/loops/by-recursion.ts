function fill(part: mut<Slice<int32>>, n: int32): void { for (let i: uint32 = 0; i < part.count; i += 1) part[i] = n; }
function total(part: Slice<int32>): int32 { let n = 0; for (const x of part) n = n * 10 + x; return n; }
function paint(part: mut<Slice<int32>>, n: int32): void { if (part.count < 2) return; let [low, high]: mut<Slice<int32>> = part.split(2); fill(low, n); paint(high, n + 1); }
export function run(): int32 { let xs: int32[] = [0, 0, 0, 0, 0]; paint(xs, 1); return total(xs); }