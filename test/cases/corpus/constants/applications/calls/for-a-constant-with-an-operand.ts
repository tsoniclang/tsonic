function t<N extends comptime<uint32>>(skip: boolean): uint32 { if (skip) return 1; return uint32(1) << comptime(N); }
function q<M extends comptime<uint32>>(): uint32 { return comptime(M); }
const m = comptime(t<33>(true));
export function run(): uint32 { return q<m>(); }