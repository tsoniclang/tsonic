type Row = int32[];
function make(): Row[1] { return [[9]]; }
export function read(i: uint32): int32 { const a = comptime(make()); return a[comptime(i)][0]; }