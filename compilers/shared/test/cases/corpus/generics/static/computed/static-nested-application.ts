function size<K extends comptime<uint32>>(): uint32 { return K; }
function twice(x: uint32): uint32 { return x * 2; }
function f<N extends comptime<uint32>>(): uint32 { const width = twice(N); return size<width>(); }
function outer<K extends comptime<uint32>>(): uint32 { return f<K>(); }
export function run(): uint32 { return outer<5>(); }