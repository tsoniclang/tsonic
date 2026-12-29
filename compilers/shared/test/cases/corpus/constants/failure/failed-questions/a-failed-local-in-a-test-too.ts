function t<N extends comptime<uint32>>(): uint32 { return uint32(1) << N; }
function q<M extends comptime<uint32>>(): uint32 { return M; }
export function run(): uint32 { const m = comptime(t<33>()); if (m === 3) return 1; return q<m>(); }