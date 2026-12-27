function two(x: uint32 | float64): uint32 { return is<uint32>(x) ? x : 9; }
function q<N extends comptime<uint32>>(): uint32 { return N; }
export function run(): uint32 { const x: uint32 | float64 = 1.5; const m: uint32 = comptime(two(x)); return q<m>(); }