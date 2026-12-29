function f<T extends int32 | float64>(x: T): T { return x; }
export function run(): int32 { const a: int32 | float64 = 1; f(a); f(int8(1)); f("a"); return 1; }