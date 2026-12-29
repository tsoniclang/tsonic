class Dog { v: int32 | null; constructor() { this.v = 5; } }
function g(v: int32 | null): int32 { return v ?? 1; }
function f<T>(x: T | Dog): int32 { if (has<{ v: int32 | null }>(x) && x.v !== null) return g(x.v); return 0; }
export function run(): int32 { return f<{ v: int32 | null }>({ v: 3 }) * 100 + f<int32>(new Dog()) * 10 + f<int32>(1); }