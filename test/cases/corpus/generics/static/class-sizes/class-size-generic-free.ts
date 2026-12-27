class Ring<N extends comptime<uint32>> { static readonly size: uint32 = N * 2; width(): uint32 { return Ring.size; } }
function f<N extends comptime<uint32>>(x: Ring<N>): uint32 { return Ring.size; }
export function run(): uint32 { return 0; }