function f(x: uint32): uint32 { return x << 33; }
function q<M extends comptime<uint32>>(): uint32 { return M; }
export function run(): uint32 { const m = comptime(f(1)); return q<m>(); }