const size: uint32 = 4;
function each(f: (x: uint8[4]) => uint8): uint8 { return f([1, 2, 3, 4]); }
export function run(): uint8 { return each(move((x: uint8[size]) => x[3])); }