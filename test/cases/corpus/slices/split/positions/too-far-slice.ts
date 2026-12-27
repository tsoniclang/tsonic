function fill(part: mut<Slice<int32>>, n: int32): void { for (let i: uint32 = 0; i < part.count; i += 1) part[i] = n; }
function total(part: Slice<int32>): int32 { let n = 0; for (const x of part) n = n * 10 + x; return n; }
export function run(at: uint32): int32 { let ys: int32[] = [1, 2, 3, 4]; let xs: mut<Slice<int32>> = ys.slice(0); const [low, high] = xs.split(at); return total(low); }