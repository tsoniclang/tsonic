function count(): uint32 { return 3; }
const size: uint32 = count();
function made(x: uint8[size]): uint32 { return uint32(x[size - 1]); }
export function run(): uint32 { return made([1, 2, 3]); }