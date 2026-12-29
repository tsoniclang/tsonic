interface Make<F extends typefn<1>> { size(): int32; }
class Keep<T extends int32 | float64> { v: T; constructor(v: T) { this.v = v; } }
class M implements Make<Keep> { constructor() {} size(): int32 { return 1; } }