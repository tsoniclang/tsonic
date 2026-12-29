class C { n: int32; constructor() { this.n = 0; } }
class R { c: borrow<C, c>; k: int32; constructor(c: C) { this.c = c; this.k = 1; } go(): int32 { return this.k; } @drop end(this: mut<R>): void { const k = this.c.n; } }
export function f(d: mut<C>, b: boolean): int32 {
  const c = new C(); const r = new R(c); const v: borrow<C> = c;
  const w: borrow<C> = d; d.n = 1; if (b) return 0;
  return v.n;
}