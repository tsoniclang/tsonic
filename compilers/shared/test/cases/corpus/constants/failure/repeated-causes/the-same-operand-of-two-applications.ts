function u<N extends comptime<uint32>>(d: uint32): uint32 { return comptime((N + 1) / (N - N)); }
function q<M extends comptime<uint32>>(): uint32 { return M; }
export function run(): uint32 { const m = comptime(u<3>(1)); return q<m>(); }
export function next(): uint32 { const m = comptime(u<4>(1)); return q<m>(); }