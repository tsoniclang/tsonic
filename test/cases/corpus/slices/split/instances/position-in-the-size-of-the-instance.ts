type Key = { v: int32 }; function total(part: Slice<int32>): int32 { let n = 0; for (const x of part) n = n * 10 + x; return n; }
function parts<N extends comptime<uint32>, T>(key: T, xs: int32[N]): int32 { if (has<Key>(key)) { const [low, high] = xs.split(3); return total(high) * 1000 + total(low); } return total(xs); }
export function whole(): int32 { const xs: int32[4] = [1, 2, 3, 4]; return parts({ v: 7 }, xs); }
export function all(): int32 { const xs: int32[3] = [1, 2, 3]; return parts({ v: 7 }, xs); }
export function text(): int32 { const xs: int32[2] = [1, 2]; return parts(1, xs); }