class C { n: int32; constructor(n: int32) { this.n = n; } static [operators.add](a: C, b: int32): C { return new C(a.n + b); } }
class H { c: C; constructor() { this.c = new C(5); } }
function at(h: mut<H>, log: mut<int32>): mut<H, h> { log += 1; return h; }
export function f(): int32 { let log: int32 = 0; let h = new H(); at(h, log).c += 2; return h.c.n * 10 + log; }