function fill(part: mut<Slice<int32>>, n: int32): void { for (let i: uint32 = 0; i < part.count; i += 1) part[i] = n; }
function total(part: Slice<int32>): int32 { let n = 0; for (const x of part) n = n * 10 + x; return n; }
class Rest { part: borrow<Slice<int32>>; constructor(part: Slice<int32>) { this.part = part; } }
export function run(): int32 { let xs: int32[] = [1, 2, 3, 4, 5]; let rest = new Rest(xs); let n = 0; while (rest.part.count > 1) { const [low, high] = rest.part.split(2); n = n * 10 + low[1]; rest = new Rest(high); } return n * 10 + rest.part[0]; }