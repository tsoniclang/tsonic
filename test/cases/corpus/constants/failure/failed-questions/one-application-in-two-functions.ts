function t<N extends comptime<uint32>>(): uint32 { return uint32(1) << N; }
function q<M extends comptime<uint32>>(): uint32 { return M; }
export function run(): uint32 { const m = comptime(t<33>()); return q<m>(); }
export function next(): uint32 { const m = comptime(t<33>()); return q<m>(); }