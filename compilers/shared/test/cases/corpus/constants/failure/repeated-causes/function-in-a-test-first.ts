function made(): uint32 { return 33; }
function t(): uint32 { return uint32(1) << comptime(made()); }
function q<M extends comptime<uint32>>(): uint32 { return M; }
export function first(): uint32 { return comptime(t()) === 3 ? 1 : 2; }
export function next(): uint32 { const m = comptime(t()); return q<m>(); }