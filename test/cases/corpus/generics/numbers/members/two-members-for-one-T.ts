function max<T extends int32 | float64>(x: T, y: T): T { return x > y ? x : y; }
export function run(a: int32, b: float64): float64 { return float64(max(a, b)); }