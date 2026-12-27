interface Make<F extends typefn<1>> { size(): int32; }
class Keep<T> { constructor() {} }
class M implements Make<Keep> { constructor() {} size(): int32 { return 1; } }
export function run(): int32 { return new M().size(); }