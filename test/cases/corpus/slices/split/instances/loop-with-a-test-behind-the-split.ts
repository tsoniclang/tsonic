type Key = { v: int32 }; function total(part: Slice<int32>): int32 { let n = 0; for (const x of part) n = n * 10 + x; return n; }
function paint<T>(key: T, part: mut<Slice<int32>>): void { for (let at: uint32 = 0; at + 1 < part.count; at += 2) { let [low, rest]: mut<Slice<int32>> = part.slice(at).split(1); if (has<Key>(key)) { rest[0] = key.v; continue; } low[0] = 9; } }
export function whole(): int32 { let xs: int32[5] = [1, 2, 3, 4, 5]; paint({ v: 7 }, xs); return total(xs); }
export function text(): int32 { let xs: int32[5] = [1, 2, 3, 4, 5]; paint(1, xs); return total(xs); }