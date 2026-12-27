type Row = int32[];
export function read(x: Row[1]): uint32 { return comptime(x)[0].count; }