class N { n: int32; constructor(n: int32) { this.n = n; } }
class A { a: N; constructor() { this.a = new N(1); } at(this: A): borrow<N, this> { return this.a; } at(other: N): borrow<N, other> { return other; } }
export function run(): int32 { const a = new A(); let n = new N(2); const x = a.at(n).n; const y = a.at(); n.n = 5; return x * 10 + y.n; }