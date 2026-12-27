function f<T>(x: T): int32 { if (has<{ v: int32 }>(x)) { return 1 << 32; } return 0; }
export function run(): int32 { return f(1); }