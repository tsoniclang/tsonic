class A { a: int32; constructor(a: int32) { this.a = a; } }
class B { b: int32; constructor(b: int32) { this.b = b; } }
export function run(x: A | B | int32 | null): int32 { switch (x) { case is<A>: return 1; } return 0; }