function twice<T extends int32 | float64>(x: T): T { const two: T = 2; return x * two; }
export function run(): float64 { return twice(1.5); }