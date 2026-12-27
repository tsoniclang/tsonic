const size: uint32 = 4;
export function run(): uint32 { const f = (xs: uint8[][size], n: int32): uint32 => uint32(xs[1][3]); const all: uint8[][4] = [[1, 2, 3, 4], [5, 6, 7, 8]]; return f(all, 1); }