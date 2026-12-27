function size<K extends comptime<uint32>>(): uint32 { return K; }
function twice(x: uint32): uint32 { return x * 2; }
function plus(n: uint32): uint32 { return n + 1; }
function f<N extends comptime<uint32>>(): uint32 { const width = twice(plus(N)); const other = width + 1; return size<other>(); }
export function run(): uint32 { return f<4>() + f<2>(); }