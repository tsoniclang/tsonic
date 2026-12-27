class A { a: int32; constructor(a: int32) { this.a = a; } }
class B { b: int32; constructor(b: int32) { this.b = b; } }
function take(a: owned<A>): int32 { return a.a; }
export function run(x: owned<A | B>): int32 { switch (x) { case is<A>: return take(move(x)); case is<B>: return x.b; } }