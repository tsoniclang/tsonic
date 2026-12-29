function fill(part: mut<Slice<int32>>, n: int32): void { for (let i: uint32 = 0; i < part.len(); i += 1) part[i] = n; }
function total(part: Slice<int32>): int32 { let n = 0; for (const x of part) n = n * 10 + x; return n; }
function more(xs: mut<int32[]>): uint32 { xs.push(1); return 1; }
export function run(): int32 { let xs: int32[] = [1, 2, 3]; const [low, high] = xs.split(more(xs)); return total(low); }