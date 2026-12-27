function p<N extends comptime<uint32>>(x: int32): int32 { return x << comptime(1 / N); }
function u<N extends comptime<uint32>>(b: boolean): uint32 { return b ? 3 : (p<N>(1) > 0 ? 1 : 2); }
function q<M extends comptime<uint32>>(): uint32 { return comptime(M); }
export const k: uint32 = u<0>(true);
export function run(): uint32 { const m: uint32 = comptime(u<0>(true)); return q<m>(); }