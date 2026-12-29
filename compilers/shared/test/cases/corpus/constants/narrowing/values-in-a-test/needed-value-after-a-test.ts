class D<V> { constructor() {} m(): uint32 { return g<V>(); } }
function g<T>(): uint32 { const x: T | null = null; return 1; }
function q<M extends comptime<uint32>>(): uint32 { return M; }
export function a(c: D<void> | null): uint32 { return 1; }
export function run(): uint32 { return comptime(new D<int32>().m()) === 1 ? 1 : 2; }
export function then(): uint32 { const m = comptime(new D<uint32>().m()); return q<m>(); }