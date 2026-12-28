function size<T, N extends comptime<uint32>>(items: T[N]): uint32 { return N; }
function both<N extends comptime<uint32>>(items: int32[N]): uint32 { const seen: borrow<Slice<int32>> = items.slice(0); return seen.count * 10 + size(items); }
export function run(): uint32 { return both([1, 2, 3]) * 100 + both([1, 2]); }
