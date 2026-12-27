function size<K extends comptime<uint32>>(): uint32 { return K; }
export function run(n: uint32): uint32 { const k = n; return comptime(size<k>()); }