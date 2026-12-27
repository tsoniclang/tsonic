function fill(part: mut<Slice<int32>>, n: int32): void { for (let i: uint32 = 0; i < part.count; i += 1) part[i] = n; }
function total(part: Slice<int32>): int32 { let n = 0; for (const x of part) n = n * 10 + x; return n; }
class Rest { part: mut<Slice<int32>>; constructor(part: mut<Slice<int32>>) { this.part = part; } }
function paint(rest: owned<Rest>, n: int32): void { if (rest.part.count < 2) return; let [low, high]: mut<Slice<int32>> = rest.part.split(2); low[0] = n; if (high.count > 0) high[0] = 9; low[1] = n + 1; paint(new Rest(high), n + 2); }
export function run(): int32 { let xs: int32[] = [0, 0, 0, 0, 0]; paint(new Rest(xs), 1); return total(xs); }