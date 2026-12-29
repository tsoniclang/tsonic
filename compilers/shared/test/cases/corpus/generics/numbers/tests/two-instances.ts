function f<T extends int32 | float64>(x: T): T { return x * 3 + 1; }
const c: int32 = comptime(f(int32(4)));
export function run(): float64 { return float64(c) + comptime(f(0.5)); }