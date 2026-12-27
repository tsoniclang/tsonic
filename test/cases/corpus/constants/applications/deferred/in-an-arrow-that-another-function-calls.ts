function f<N extends comptime<uint32>>(x: int32): () => int32 { return () => (x << comptime(N)) + (1 / x); }
function call(g: () => int32): int32 { return g(); }
export const a = call(f<32>(1));
export const c = call(f<32>(2));
export const b = call(f<1>(0));