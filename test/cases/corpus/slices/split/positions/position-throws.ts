function fill(part: mut<Slice<int32>>, n: int32): void { for (let i: uint32 = 0; i < part.len(); i += 1) part[i] = n; }
function total(part: Slice<int32>): int32 { let n = 0; for (const x of part) n = n * 10 + x; return n; }
function no(): uint32 { throw new Error("no"); }
export function run(): int32 { let xs: int32[] = [1, 2, 3]; try { let [low, high]: mut<Slice<int32>> = xs.split(no()); return total(low); } catch { xs.push(4); return total(xs); } }