class A { n: int32; constructor(k: int32) { this.n = k; this.add(2); } add(this: mut<A>, by: int32): void { this.n += by; } }
export function f(): int32 { return new A(1).n; }