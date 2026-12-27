function twice(x: uint32): uint32 { return x * 2; }
function f<N extends comptime<uint32>>(): uint32 { const width = twice(N); const a = new int32[width](); let total: uint32 = 0; for (const x of a) total += 1; return total; }
export function run(): uint32 { return f<4>(); }