type Key = { v: int32 }; function total(part: Slice<int32>): int32 { let n = 0; for (const x of part) n = n * 10 + x; return n; }
function turns<T>(key: T, part: mut<Slice<int32>>): void { let left: uint32 = part.count; while (left > 1) { if (has<Key>(key)) { let [, high]: mut<Slice<int32>> = part.split(left - 1); high[0] = key.v; } left -= 1; } part[0] = 1; }
export function whole(): int32 { let xs: int32[4] = [5, 2, 3, 4]; turns({ v: 7 }, xs); return total(xs); }
export function text(): int32 { let xs: int32[4] = [5, 2, 3, 4]; turns(1, xs); return total(xs); }