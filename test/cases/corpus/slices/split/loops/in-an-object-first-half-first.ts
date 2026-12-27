function fill(part: mut<Slice<int32>>, n: int32): void { for (let i: uint32 = 0; i < part.count; i += 1) part[i] = n; }
function total(part: Slice<int32>): int32 { let n = 0; for (const x of part) n = n * 10 + x; return n; }
class Rest { part: mut<Slice<int32>>; constructor(part: mut<Slice<int32>>) { this.part = part; } }
export function run(): int32 { let xs: int32[] = [0, 0, 0, 0, 0]; let rest = new Rest(xs); let n = 0; while (rest.part.count > 1) { n += 1; let [low, high]: mut<Slice<int32>> = rest.part.split(2); fill(low, n); high[0] = 9; rest = new Rest(high); } return total(xs); }