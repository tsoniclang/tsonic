function made(): uint32 { return 33; }
function t(): uint32 { return uint32(1) << comptime(made()); }
function q<M extends comptime<uint32>>(): uint32 { return M; }
export function run(): uint32 { const m = comptime(t()); return q<m>(); }
export function next(): uint32 { const m = comptime(t()); return q<m>(); }
export function last(): uint32 { const m = comptime(t()); return q<m>(); }