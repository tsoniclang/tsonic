class C { n: int32; constructor() { this.n = 0; } }
class R { c: borrow<C, c>; k: int32; constructor(c: C) { this.c = c; this.k = 1; } go(): int32 { return this.k; } @drop end(this: mut<R>): void { const k = this.c.n; } }
function make(c: C, b: boolean): origins<R | null, c> { return b ? new R(c) : null; }
function set(c: mut<C>): int32 { c.n = 1; return 1; }
export function f(c: mut<C>, b: boolean): int32 { return (make(c, b) ?? new R(c)).k + set(c); }