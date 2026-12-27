class P implements ImplicitlyCopyable { n: int32; constructor(n: int32) { this.n = n; } }
function g<T>(): P { return comptime(new P(3)); }
export function f(): int32 { return g<int32>().n + g<uint8>().n; }