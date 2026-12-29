class N { n: int32; constructor(n: int32) { this.n = n; } }
class A { constructor(a: N) { } constructor(b: owned<N>) { } }