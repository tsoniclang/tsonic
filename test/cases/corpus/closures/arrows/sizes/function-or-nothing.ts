const size: uint32 = 4;
export function run(): uint32 { const f: ((x: uint8[4]) => uint32) | null = (x: uint8[size]): uint32 => 5; return f === null ? 0 : f([1, 2, 3, 4]); }