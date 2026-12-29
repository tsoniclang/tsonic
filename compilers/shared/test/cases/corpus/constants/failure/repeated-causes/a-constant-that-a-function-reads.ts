function zero(): uint32 { return 0; }
const k = 1 / zero();
function t(): uint32 { return k; }
function q<M extends comptime<uint32>>(): uint32 { return M; }
export function run(): uint32 { const m = comptime(t()); return q<m>(); }
export function next(): uint32 { const m = comptime(t()); return q<m>(); }