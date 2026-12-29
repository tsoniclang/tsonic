const size: uint32 = 4;
function each(f: (x: uint8[4]) => uint8): uint8 { return f([1, 2, 3, 4]); }
function f(): uint32 { return uint32(each((x: uint8[size]) => x[3])); }
export function run(): uint32 { return comptime(f()) === 4 ? 1 : 2; }