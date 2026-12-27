class N { n: int32; constructor(n: int32) { this.n = n; } }
class Crop { image: borrow<N, a>; constructor(a: N) { this.image = a; } constructor(a: N, c: N) { this.image = c; } }