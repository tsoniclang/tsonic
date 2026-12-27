function f<T extends int32 | float64>(x: T): int32 { switch (x) { case 1: return 1; case 1: return 2; default: return 3; } }
export function run(): int32 { return f<int32>(1); }