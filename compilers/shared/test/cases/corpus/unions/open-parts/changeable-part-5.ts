class A { n: int32; constructor() { this.n = 1; } }
class B { m: int32; constructor(m: int32) { this.m = m; } }
function set<T>(x: mut<T>): void {}
function go(v: mut<A | B>): void { if (is<B>(v)) return; set(v); }
export function f(): void {}