function q<M extends comptime<uint32>>(): uint32 { return M; }
function wrong(): uint32 { return true; }
export function run(): uint32 { return wrong(); }
export function next(): uint32 { const m = comptime(wrong()); return q<m>(); }