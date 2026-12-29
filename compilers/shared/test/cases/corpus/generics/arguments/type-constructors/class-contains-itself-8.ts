@reference class A { n: int32; other: B | null; constructor(n: int32, other: owned<B | null>) { this.n = n; this.other = move(other); } }
@reference class B { n: int32; other: A | null; constructor(n: int32, other: owned<A | null>) { this.n = n; this.other = move(other); } }
export function f(n: int32): int32 { const a = new A(n, new B(n + 1, new A(n + 2, null))); return a.n; }