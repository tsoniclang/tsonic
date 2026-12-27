class A { n: int32; constructor(n: int32) { this.n = n; } }
export function f(k: A | null, other: A, b: boolean): int32 { const p: borrow<A> = b ? other : k ?? other; return p.n; }