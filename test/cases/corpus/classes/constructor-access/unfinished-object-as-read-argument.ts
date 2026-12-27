function look(a: A): int32 { return a.n; }
class A { n: int32; constructor() { this.n = 1; this.n = look(this); } }
export function f(): int32 { return new A().n; }