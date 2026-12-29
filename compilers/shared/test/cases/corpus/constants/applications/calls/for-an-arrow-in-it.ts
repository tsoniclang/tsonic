function t<N extends comptime<uint32>>(skip: boolean): uint32 { const f = () => uint32(1) << comptime(N); return skip ? 1 : f(); }
function q<M extends comptime<uint32>>(): uint32 { return comptime(M); }
export function run(): uint32 { const m = comptime(t<33>(true)); return q<m>(); }