function f(p: { a: int32 | null, b: int32 }): int32 { const { a = 7, b } = p; return a * 10 + b; }
export function run(n: int32 | null): int32 { return f({ a: n, b: 1 }); }