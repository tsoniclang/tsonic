class V { x: borrow<int32>; constructor(x: int32) { this.x = x; } }
class None<T> { n: int32; constructor() { this.n = 1; } }
class Mid<T> { b: None<T>[]; constructor() { this.b = []; } }
class Out { n: Mid<V>[]; constructor() { this.n = []; } }