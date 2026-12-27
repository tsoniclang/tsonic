class A { a: int32; constructor(a: int32) { this.a = a; } }
class B { b: int32; constructor(b: int32) { this.b = b; } }
function take(a: owned<A>): int32 { return a.a; }
function see(x: A | B): void {}
export function run(x: owned<A | B>): void { switch (x) { case is<A>: take(move(x)); case is<B>: ; } see(x); }