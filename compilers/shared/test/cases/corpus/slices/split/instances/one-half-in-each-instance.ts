type Key = { v: int32 }; function total(part: Slice<int32>): int32 { let n = 0; for (const x of part) n = n * 10 + x; return n; }
function pick<T>(key: T, xs: int32[]): int32 { const [low, high] = xs.split(1); if (has<Key>(key)) return total(low) * 100 + key.v; return total(high); }
export function whole(): int32 { const xs: int32[] = [4, 5, 6]; return pick({ v: 7 }, xs); }
export function text(): int32 { const xs: int32[] = [4, 5, 6]; return pick(1, xs); }