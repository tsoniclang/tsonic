function f<T, N extends comptime<uint32>>(x: T): int32 { if (has<{ v: int32 }>(x)) { return 1 << N; } return 0; }
export function run(): int32 { return f<{ v: int32 }, 32>({ v: 1 }); }