function f<T extends int32 | float64 | int8>(x: T): string { switch (x) { case is<int32>: return "i"; default: return "d"; } }
export function run(): string { return f(1.5) + f(int32(1)); }