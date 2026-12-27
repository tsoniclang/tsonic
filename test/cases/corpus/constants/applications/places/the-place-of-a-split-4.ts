function size(): uint32 { return 4; }
function f(x: int32[4]): uint32 { const [l, r] = x.split(comptime(size())); return l.count; }
export function run(): uint32 { return f([1, 2, 3, 4]); }