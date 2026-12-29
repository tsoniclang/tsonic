function t(): uint32 { throw new Error("no"); }
function q<M extends comptime<uint32>>(): uint32 { return M; }
export function run(): uint32 { const m = comptime(t()); return q<m>(); }
export function next(): uint32 { const m = comptime(t()); return q<m>(); }