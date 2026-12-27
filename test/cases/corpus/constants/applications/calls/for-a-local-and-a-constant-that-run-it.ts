function o<N extends comptime<uint32>>(x: int32): int32 { return x << comptime(N); }
function t<N extends comptime<uint32>>(b: boolean): uint32 { return b ? 3 : (o<N>(1) > 0 ? 1 : 2); }
function q<M extends comptime<uint32>>(): uint32 { return comptime(M); }
export const k: uint32 = t<33>(false);
export function run(): uint32 { const m: uint32 = comptime(t<33>(false)); return q<m>(); }