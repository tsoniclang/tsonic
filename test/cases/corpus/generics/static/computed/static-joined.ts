function size<K extends comptime<uint32>>(): uint32 { return K; }
function f<N extends comptime<uint32>>(): uint32 { const width = N + 1; if (N === 3) move(width); return size<width>(); }
export function run(): uint32 { return f<4>(); }