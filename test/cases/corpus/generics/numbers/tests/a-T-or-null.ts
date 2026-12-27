function f<T extends int32 | float64>(x: T | null): int32 { if (is<int32>(x)) { const y: int32 = x; return y; } return 0; }
export function run(): int32 { return f(int32(5)); }