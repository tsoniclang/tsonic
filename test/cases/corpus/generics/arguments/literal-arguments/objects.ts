class Item { n: int32; constructor(n: int32) { this.n = n; } }
function total<T>(xs: T[], read: (value: T) => int32): int32 { let sum: int32 = 0; for (const x of xs) sum = sum * 10 + read(x); return sum; }
export function run(): int32 { const c = new Item(3); return total([new Item(1), new Item(2), move(c)], x => x.n); }