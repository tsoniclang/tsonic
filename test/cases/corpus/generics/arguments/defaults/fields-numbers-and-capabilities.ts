class S<T extends { x: int32 } = { x: int32; y: int32 }> { n: int32; constructor() { this.n = 1; } }
class U<T extends { x: int32 } = { y: int32 }> { n: int32; constructor() { this.n = 1; } }
class N<T extends int32 | float64 = uint8> { n: int32; constructor() { this.n = 1; } }
class M<T extends int32 | float64 = int32> { n: int32; constructor() { this.n = 1; } }
class P<T, U extends Copyable = T> { n: int32; constructor() { this.n = 1; } }
class Q<T, U extends Sendable = T> { n: int32; constructor() { this.n = 1; } }
class R<U extends Sendable = int32> { n: int32; constructor() { this.n = 1; } }