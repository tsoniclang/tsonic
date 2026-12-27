class A<T = int32, U> { n: int32; constructor() { this.n = 1; } }
class B<T = U, U = int32> { n: int32; constructor() { this.n = 1; } }
class D<T = T[]> { n: int32; constructor() { this.n = 1; } }
class E<F extends typefn<1> = A> { n: int32; constructor() { this.n = 1; } }