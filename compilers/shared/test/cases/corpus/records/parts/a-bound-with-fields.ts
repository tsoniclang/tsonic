function f<T extends { a: int32, b: int32 }>(p: T): int32 { const { b, a } = p; return a * 10 + b; }
export function run(): int32 { return f({ a: 1, b: 2, c: 3 }); }