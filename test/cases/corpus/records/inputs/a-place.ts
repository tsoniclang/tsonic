function sum({ a, b }: { a: int32, b: int32 }, c: int32): int32 { return a * 100 + b * 10 + c; }
export function run(): int32 { const r = { a: 1, b: 2 }; return sum(r, 3) + r.a; }