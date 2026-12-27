class A { readonly n: int32; constructor() { this.n = 1; this.add(2); } add(this: mut<A>, by: int32): void { this.n = by; } }
export function f(): int32 { return new A().n; }