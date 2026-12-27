function f(x: { a: int32 } | { a: int32, b: int32 }): int32 { if (has<{ a: int32 }>(x)) return 1; return 0; }
export function run(): int32 { return f({ a: 3 }); }