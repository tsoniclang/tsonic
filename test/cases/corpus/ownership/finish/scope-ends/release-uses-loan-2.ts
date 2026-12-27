class C { n: int32; constructor() { this.n = 0; } }
class R { c: borrow<C, c>; k: int32; constructor(c: C) { this.c = c; this.k = 1; } go(): int32 { return this.k; } @drop end(this: mut<R>): void { const k = this.c.n; } }
class B { k: () => int32; constructor(k: owned<() => int32>) { this.k = move(k); } }
export function f(c: mut<C>): void { const r = new R(c); const b = new B(move((): int32 => r.go())); c.n = 1; }