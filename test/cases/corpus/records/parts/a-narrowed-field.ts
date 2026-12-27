function f(p: { a: int32 | null }): int32 { if (p.a === null) return 0; const { a } = p; return a; }
export function run(n: int32 | null): int32 { return f({ a: n }); }