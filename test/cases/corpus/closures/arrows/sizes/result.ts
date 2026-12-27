const size: uint32 = 4;
function made(f: () => uint8[4]): uint8 { return f()[1]; }
export function run(): uint8 { return made((): uint8[size] => [1, 2, 3, 4]); }