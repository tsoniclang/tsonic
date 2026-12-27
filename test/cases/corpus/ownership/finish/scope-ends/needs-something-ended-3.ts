class C { n: int32; constructor() { this.n = 0; } }
class R { c: borrow<C, c>; k: int32; constructor(c: C) { this.c = c; this.k = 1; } go(): int32 { return this.k; } @drop end(this: mut<R>): void { const k = this.c.n; } }
class V { c: mut<C, c>; constructor(c: mut<C>) { this.c = c; } }
export function f(e: mut<C>, d: C): void { let r = new R(d); let p = new V(e); let c = new C(); p = new V(c); r = new R(p.c); }