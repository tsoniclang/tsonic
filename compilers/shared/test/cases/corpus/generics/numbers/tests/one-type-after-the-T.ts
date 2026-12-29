function f<T extends int32 | float64>(x: T): string { switch (x) { case is<T>: return "i"; case is<int32>: return "f"; } }
export function run(): string { return f(1.5); }