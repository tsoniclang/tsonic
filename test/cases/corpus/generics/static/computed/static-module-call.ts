function size<K extends comptime<uint32>>(): uint32 { return K; }
function f<N extends comptime<uint32>>(): uint32 { const n = N + 1; return size<n>(); }
const result = f<2>();
export function run(): uint32 { return result; }