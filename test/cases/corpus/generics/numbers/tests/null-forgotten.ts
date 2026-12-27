function f<T extends int32 | float64>(x: T | null): string { switch (x) { case is<int32>: return "i"; case is<float64>: return "f"; } }
export function run(): string { return f(1.5); }