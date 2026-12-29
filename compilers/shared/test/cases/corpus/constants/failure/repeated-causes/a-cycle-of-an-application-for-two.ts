function t<N extends comptime<uint32>>(): uint32 { return comptime(t<N>()); }
function q<M extends comptime<uint32>>(): uint32 { return M; }
export function run(): uint32 { const m = comptime(t<1>()); return q<m>(); }
export function next(): uint32 { const m = comptime(t<1>()); return q<m>(); }