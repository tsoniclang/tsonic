function count<T extends ImplicitlyCopyable>(xs: Slice<T>, x: T): uint32 { return xs.count; }
export function run(): uint32 { return count([1, 2, 3], uint8(1)) * 10 + count(["a"], "b"); }