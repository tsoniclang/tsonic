const size: uint32 = 4;
export function run(): uint8 { const z = (): uint8 => { const y = (x: uint8[size]): uint8 => x[3]; return y([1, 2, 3, 4]); }; return z(); }