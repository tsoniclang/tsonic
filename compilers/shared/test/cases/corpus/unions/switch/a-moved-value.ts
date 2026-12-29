class A { a: int32; constructor(a: int32) { this.a = a; } }
class B { b: int32; constructor(b: int32) { this.b = b; } }
function take(x: owned<A | B>): void {}
export function run(x: owned<A | B>): void { take(move(x)); switch (x) { default: ; } }