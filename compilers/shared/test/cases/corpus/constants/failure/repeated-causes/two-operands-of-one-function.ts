function zero(): uint32 { return 0; }
function t(b: boolean): uint32 { return b ? comptime(1 / zero()) : comptime(2 / zero()); }
function q<M extends comptime<uint32>>(): uint32 { return M; }
export function run(): uint32 { const m = comptime(t(true)); return q<m>(); }
export function next(): uint32 { const m = comptime(t(false)); return q<m>(); }