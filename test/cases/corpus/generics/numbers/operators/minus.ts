function f<T extends int32 | float64>(x: T): T { return -x; }
export function run(): float64 { return f(2.5) + float64(f(int32(3))); }