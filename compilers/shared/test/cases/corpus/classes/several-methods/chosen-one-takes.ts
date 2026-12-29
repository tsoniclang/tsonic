class N { n: int32; constructor(n: int32) { this.n = n; } }
class A { n: N; constructor() { this.n = new N(4); } f(m: int32): int32 { return this.n.n + m; } f(this: owned<A>): int32 { return this.n.n * 2; } }
export function run(): int32 { const a = new A(); const x = a.f(1); const n = move(a).f(); return x * 10 + n; }