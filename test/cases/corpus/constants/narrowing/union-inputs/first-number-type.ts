function two(x: uint32 | float64): uint32 { return is<uint32>(x) ? x : 9; }
export function run(): uint32 { const x: uint32 | float64 = uint32(3); return comptime(two(x)); }