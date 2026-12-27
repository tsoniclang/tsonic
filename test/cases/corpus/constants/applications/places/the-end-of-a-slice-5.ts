function size(): uint32 { return 5; }
function f(x: int32[4]): uint32 { return x.slice(0, comptime(size())).count; }
export function run(): uint32 { return f([1, 2, 3, 4]); }