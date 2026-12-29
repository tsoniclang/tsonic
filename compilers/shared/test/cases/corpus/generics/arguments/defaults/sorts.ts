class V<N extends comptime<uint32> = int32> { n: int32; constructor() { this.n = 1; } }
class W<T = 4> { n: int32; constructor() { this.n = 1; } }
class Y<T = borrow<string>> { n: int32; constructor() { this.n = 1; } }
class Z<N extends comptime<uint8> = 300> { n: int32; constructor() { this.n = 1; } }