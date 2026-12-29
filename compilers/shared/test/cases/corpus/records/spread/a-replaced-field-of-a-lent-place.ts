class A { n: int32; constructor(n: int32) { this.n = n; } }
function next(p: { a: A, n: int32 }): { a: A, n: int32 } { return { ...p, a: new A(p.a.n + 1) }; }
export function run(): int32 { const q = next({ a: new A(1), n: 5 }); return q.a.n * 10 + q.n; }