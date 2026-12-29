class A { n: int32; constructor(n: int32) { this.n = n; } }
export function f(k: mut<A | null>, other: A): int32 { const p: borrow<A> = k ?? other; k = null; return p.n; }