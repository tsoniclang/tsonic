function f<T>(x: T): int32 { if (has<{ v: int32 | null }>(x)) { if (x.v !== null) return x.v; return 1; } return 0; }
export function run(): int32 { return f(1) + 5; }