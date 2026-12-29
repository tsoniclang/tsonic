class A { n: int32; constructor(n: int32) { this.n = n; } }
export function run(): int32 { const p = { a: new A(1) }; const q = { ...move(p) }; return p.a.n; }