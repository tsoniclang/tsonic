class A { n: int32; m: int32; constructor() { this.n = 1; this.add(2); this.m = 1; } add(this: mut<A>, by: int32): void { this.n += by; } }
export function f(): int32 { return new A().n; }