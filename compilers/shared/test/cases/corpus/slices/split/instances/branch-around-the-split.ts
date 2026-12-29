type Key = { v: int32 }; function total(part: Slice<int32>): int32 { let n = 0; for (const x of part) n = n * 10 + x; return n; }
function swap<T>(key: T, xs: mut<int32[]>): int32 { if (has<Key>(key)) { let [low, high]: mut<Slice<int32>> = xs.split(1); low[0] = high[0]; high[0] = key.v; } return total(xs); }
export function whole(): int32 { let xs: int32[] = [1, 2, 3]; return swap({ v: 7 }, xs); }
export function text(): int32 { let xs: int32[] = [1, 2, 3]; return swap(1, xs); }