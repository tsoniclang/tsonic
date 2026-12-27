function zero(): uint32 { return 0; }
function t(): uint32 { return comptime(1 / zero()); }
function q<M extends comptime<uint32>>(): uint32 { return M; }
export function first(): uint32 { return comptime(t()) === 3 ? 1 : 2; }
export function next(): uint32 { const m = comptime(t()); return q<m>(); }