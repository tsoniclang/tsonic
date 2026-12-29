class C { n: int32; constructor(n: int32) { this.n = n; } }
export function run(n: int32): int32 { let p = { c: new C(n) }; const c = move(p.c); return c.n; }