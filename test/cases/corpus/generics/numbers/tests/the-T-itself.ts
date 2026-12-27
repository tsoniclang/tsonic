function f<T extends int32 | float64>(x: T | null): string { switch (x) { case is<T>: return "i"; case null: return "f"; } }
export function run(): string { return f(1.5) + f<int32>(null); }