function f<T, N extends comptime<uint32>>(x: T): int32 { if (has<{ v: int32 }>(x)) { const a: int32[N] = [1]; return a[0]; } return 0; }
export function run(): int32 { return f<int32, 2>(1); }