function size<K extends comptime<uint32>>(): uint32 { return K; }
function twice(x: uint32): uint32 { return x * 2; }
export function run(): uint32 { const a = twice(2); const b = twice(a); return size<b>(); }