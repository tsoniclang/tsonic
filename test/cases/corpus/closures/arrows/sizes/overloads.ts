const size: uint32 = 4;
function each(f: (x: uint8[4]) => uint8): uint8 { return f([1, 2, 3, 4]); }
function each(f: (x: string) => uint8): uint8 { return f("a"); }
export function run(): uint8 { return each((x: uint8[size]) => x[3]); }