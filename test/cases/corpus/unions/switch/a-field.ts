class A { a: int32; constructor(a: int32) { this.a = a; } }
class B { b: int32; constructor(b: int32) { this.b = b; } }
class Box { part: A | B; constructor(part: owned<A | B>) { this.part = move(part); } }
export function run(box: Box): int32 { switch (box.part) { case is<A>: return box.part.a; case is<B>: return box.part.b; } }