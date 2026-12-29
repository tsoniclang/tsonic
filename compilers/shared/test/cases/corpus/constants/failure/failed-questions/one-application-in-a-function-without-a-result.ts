function t<N extends comptime<uint32>>(): uint32 { return uint32(1) << N; }
function q<M extends comptime<uint32>>(): uint32 { return M; }
function run() { const j = comptime(t<33>()); return part() + q<j>(); }
function part() { const m = comptime(t<33>()); return q<m>(); }