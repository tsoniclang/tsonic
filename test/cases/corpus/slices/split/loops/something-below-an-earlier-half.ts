function fill(part: mut<Slice<int32>>, n: int32): void { for (let i: uint32 = 0; i < part.count; i += 1) part[i] = n; }
function total(part: Slice<int32>): int32 { let n = 0; for (const x of part) n = n * 10 + x; return n; }
class One { n: mut<int32>; constructor(n: mut<int32>) { this.n = n; } }
export function run(): int32 { let xs: int32[] = [1, 2, 3]; let y = 0; let kept = new One(y); for (let i: uint32 = 1; i < 3; i += 1) { let [low, high]: mut<Slice<int32>> = xs.split(i); high[0] = 5; kept.n = 6; kept = new One(low[0]); } return total(xs); }