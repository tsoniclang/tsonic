class A<T = B> { n: int32; constructor() { this.n = 1; } }
class B<T = A> { n: int32; constructor() { this.n = 1; } }
class User<T = A> { a: A; constructor(a: owned<A>) { this.a = move(a); } }