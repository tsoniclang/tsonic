function f<T extends int32 | float64>(x: T | null): T { return x ?? 7; }
export function run(): float64[] { return [f<float64>(null), f(2.5), float64(f<int32>(null))]; }