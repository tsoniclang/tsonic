function fill(part: mut<Slice<int32>>, n: int32): void { for (let i: uint32 = 0; i < part.count; i += 1) part[i] = n; }
function total(part: Slice<int32>): int32 { let n = 0; for (const x of part) n = n * 10 + x; return n; }
class Rest { part: mut<Slice<int32>>; constructor(part: mut<Slice<int32>>) { this.part = part; } }
export function run(left: boolean): int32 { let xs: int32[] = [1, 2, 3, 4]; let [low, high]: mut<Slice<int32>> = xs.split(2); let part: mut<Slice<int32>> = left ? low : high; let [a, b]: mut<Slice<int32>> = part.split(1); a[0] = 7; low[0] = 5; b[0] = 8; return total(xs); }