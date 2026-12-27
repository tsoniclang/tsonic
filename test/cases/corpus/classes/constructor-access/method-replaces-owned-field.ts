class P { n: int32; constructor(n: int32) { this.n = n; } }
class A { p: P; constructor() { this.p = new P(1); this.put(4); } put(this: mut<A>, n: int32): void { this.p = new P(n); } }
export function f(): int32 { return new A().p.n; }