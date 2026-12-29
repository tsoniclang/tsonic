function t<N extends comptime<uint32>>(): uint32 { return uint32(1) << N; }
function q<M extends comptime<uint32>>(): uint32 { return M; }
export function run(x: uint32): uint32 { const n = x; const m = comptime(t<33>()); return q<n>() + q<m>(); }