function count<T>(x: T): int32 { if (has<{ v: int32 }>(x)) return 1 + count<T[]>([]); return 1; }
const N: int32 = comptime(count(1) * 10 + count({ v: 1 }));
export function run(): int32 { return N; }