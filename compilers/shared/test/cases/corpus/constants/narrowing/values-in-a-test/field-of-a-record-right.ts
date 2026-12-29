class D<V> { constructor() {} m(): uint32 { return g<V>(); } }
function g<T>(): uint32 { const x: { value: T } | null = null; return 1; }
export function a(c: D<int32> | null): uint32 { return 1; }
export function run(): uint32 { return comptime(new D<int32>().m()) === 1 ? 1 : 2; }