function fill(part: mut<Slice<int32>>, n: int32): void { for (let i: uint32 = 0; i < part.count; i += 1) part[i] = n; }
function total(part: Slice<int32>): int32 { let n = 0; for (const x of part) n = n * 10 + x; return n; }
class Rest { part: borrow<Slice<int32>>; constructor(part: Slice<int32>) { this.part = part; } }
export function run(): int32 { const xs: int32[] = [1, 2, 3]; const ys: int32[] = [0]; let kept = new Rest(ys); let n = 0; for (let i: uint32 = 0; i < 3; i += 1) { const [low, high] = xs.split(i); n = n * 10 + high[0] + total(kept.part); kept = new Rest(low); } return n; }