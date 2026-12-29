class D<V> { constructor() {} m(): uint32 { return g<V>(); } }
function g<T>(): uint32 { const x: T | null = null; return 1; }
function one(): uint32 { return 1; }
function id<N extends comptime<uint32>>(): uint32 { return comptime(one() + N); }
export function a(c: D<int32> | null): uint32 { return 1; }
export function run(): uint32 { return id<3>(); }