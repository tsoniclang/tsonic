class A { n: int32; constructor(n: int32) { this.n = n; } }
class B { m: int32; constructor(m: int32) { this.m = m; } }
function change(b: mut<A | B | null>): void { b = null; }
export function f(flag: boolean, x: mut<A | B | null>, k: A): int32 { if (is<A>(x)) return -1; const c: borrow<A | B | null> = flag ? x : k; if (is<A>(c)) { const n: borrow<int32> = c.n; change(x); return n; } return 0; }