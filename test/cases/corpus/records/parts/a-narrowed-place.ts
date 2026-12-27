function f(p: { a: int32 } | null): int32 { if (p === null) return 0; const { a } = p; return a; }
export function run(n: int32): int32 { return n === 0 ? f(null) : f({ a: n }); }