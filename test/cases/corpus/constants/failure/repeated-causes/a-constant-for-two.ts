function zero(): uint32 { return 0; }
const k = 1 / zero();
function q<M extends comptime<uint32>>(): uint32 { return M; }
export function run(): uint32 { const m = comptime(k); return q<m>(); }
export function next(): uint32 { const m = comptime(k); return q<m>(); }