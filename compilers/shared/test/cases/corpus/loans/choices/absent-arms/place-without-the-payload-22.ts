class A { n: int32; constructor(n: int32) { this.n = n; } }
class P { a: A; n: int32; constructor(a: owned<A>, n: int32) { this.a = move(a); this.n = n; } }
export function f(flag: boolean, x: P | null, k: mut<P>): int32 { if (x !== null) return -1; const c: borrow<P | null> = flag ? x : k; if (c === null) return 0; const a: borrow<A> = c.a; k.n = 3; return a.n; }