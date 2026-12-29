class A { n: int32; constructor() { this.n = 1; } }
class View { a: borrow<A>; constructor(a: A) { this.a = a; } }
export async function* rows(): AsyncSequence<View> { const a = new A(); yield new View(a); }