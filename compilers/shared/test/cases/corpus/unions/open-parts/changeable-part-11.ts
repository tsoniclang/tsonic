class A { n: int32; constructor() { this.n = 1; } }
class B { m: int32; constructor() { this.m = 1; } }
export function f(v: mut<A | B | string>): void { if (is<B>(v)) return; const w: mut<A | string> = v; }