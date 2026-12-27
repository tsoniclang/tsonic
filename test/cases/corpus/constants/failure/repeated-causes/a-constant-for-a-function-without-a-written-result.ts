function zero(): uint32 { return 0; }
function q<M extends comptime<uint32>>(): uint32 { return M; }
const k = 1 / zero();
function local() { const m = comptime(k); return q<m>(); }
export function run(): uint32 { return local(); }