function four(): uint32 { return 4; }
const size: uint32 = four();
export function run(): uint8 { const z = (x: uint8[size]): uint8 => x[3]; return z([1, 2, 3, 4]); }