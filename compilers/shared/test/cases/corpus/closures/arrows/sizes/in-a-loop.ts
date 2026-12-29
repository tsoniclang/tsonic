const size: uint32 = 4;
function each(f: (x: uint8[4]) => uint8): uint8 { return f([1, 2, 3, 4]); }
export function run(): uint8 { let n: uint8 = 0; for (let i: uint32 = 0; i < 3; i += 1) { n += each((x: uint8[size]) => x[3]); } return n; }