class C { n: int32; constructor(n: int32) { this.n = n; } static [operators.add](a: C, b: int32): C { return new C(a.n + b); } }
class H { c: C; constructor() { this.c = new C(1); } go(this: mut<H>): void { this.c += 3; } }
export function f(): int32 { let h = new H(); h.go(); h.c += 1; return h.c.n; }