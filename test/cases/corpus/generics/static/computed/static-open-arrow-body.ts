function size<K extends comptime<uint32>>(): uint32 { return K; }
function f<N extends comptime<uint32>>(): uint32 { const read = (): uint32 => { const width = N + 1; return size<width>(); }; return read(); }
export function run(): uint32 { return f<5>(); }