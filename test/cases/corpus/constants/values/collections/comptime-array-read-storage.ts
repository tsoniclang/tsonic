type Row = int32[];
function make(): Row[1] { return [[9]]; }
function first(a: Row[1]): int32 { return a[0][0]; }
export function read(): int32 { return first(comptime(make())); }