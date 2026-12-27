class N { n: int32; constructor(n: int32) { this.n = n; } }
class Crop { image: borrow<N, source>; constructor(source: N) { this.image = source; } constructor(one: N, other: N) { this.image = one; } }