function each(f: (x: uint8[4]) => uint8): uint8 { return f([1, 2, 3, 4]); }
export function run(n: uint32): uint8 { return each((x: uint8[n]) => x[3]); }