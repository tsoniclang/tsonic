function max<T extends int32 | float64>(x: T, y: T): T { return x > y ? x : y; }
export function run(): float64[] { return [max(2.5, 1.0), float64(max(int32(3), 4))]; }