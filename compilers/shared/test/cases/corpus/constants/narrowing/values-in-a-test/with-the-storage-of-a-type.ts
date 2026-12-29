type Id<T> = T;
class Self<F extends typefn<1>> { data: F<Self<F>> | null; n: uint32; constructor() { this.data = null; this.n = 1; } }
class D<V> { constructor() {} m(): uint32 { return g<V>(); } }
function g<T>(): uint32 { const x: T | null = null; return 1; }
export function a(c: D<void> | null): uint32 { return 1; }
function t(): uint32 { const l = new Self<Id>(); return l.n + new D<int32>().m(); }
export function run(): uint32 { return comptime(t()) === 1 ? 1 : 2; }