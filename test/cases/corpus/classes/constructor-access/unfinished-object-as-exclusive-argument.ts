function change(a: mut<A>): void { a.n = 9; }
class A { n: int32; constructor() { this.n = 1; change(this); } }
export function f(): int32 { return new A().n; }