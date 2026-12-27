function fill(part: mut<Slice<int32>>, n: int32): void { for (let i: uint32 = 0; i < part.count; i += 1) part[i] = n; }
function total(part: Slice<int32>): int32 { let n = 0; for (const x of part) n = n * 10 + x; return n; }
function step(n: mut<int32>): uint32 { n += 1; return 1; }
export function run(): int32 { let xs: int32[] = [1, 2, 3]; let [low, high]: mut<Slice<int32>> = xs.split(step(xs[0])); return total(low) * 100 + total(high); }