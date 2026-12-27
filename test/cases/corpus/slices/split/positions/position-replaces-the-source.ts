function fill(part: mut<Slice<int32>>, n: int32): void { for (let i: uint32 = 0; i < part.count; i += 1) part[i] = n; }
function total(part: Slice<int32>): int32 { let n = 0; for (const x of part) n = n * 10 + x; return n; }
function other(xs: mut<int32[]>): uint32 { xs = [4]; return 1; }
export function run(): int32 { let xs: int32[] = [1, 2, 3]; let [low, high]: mut<Slice<int32>> = xs.split(other(xs)); return total(low); }