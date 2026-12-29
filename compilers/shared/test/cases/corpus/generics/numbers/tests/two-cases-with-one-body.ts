function f<T extends int32 | float64>(x: T): string { switch (x) { case is<int32>: case is<float64>: return "f"; } }
export function run(): string { return f(1.5); }