class N { n: int32; constructor(n: int32) { this.n = n; } }
class A { n: N; m: N | null; constructor(n: owned<N>) { this.n = move(n); this.m = null; } constructor(n: owned<N>, m: owned<N>) { this.n = move(n); this.m = move(m); } }
export function run(): int32 { const a = new A(new N(1)); const b = new A(new N(2), new N(3)); return a.n.n + b.n.n; }