class C { n: int32; constructor(n: int32) { this.n = n; } }
export function run(n: int32): int32 { let p = { n: n + 1, c: new C(n) }; const c = move(p.c); p.c = new C(7); return p.n + c.n + p.c.n; }