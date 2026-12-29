class A { n: int32; constructor(n: int32) { this.n = n; } }
export function run(): int32 { const p = { a: new A(1), b: new A(2) }; const q = { ...move(p), b: new A(3) }; return q.a.n * 10 + q.b.n; }