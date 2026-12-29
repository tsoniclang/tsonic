function size<K extends comptime<uint32>>(): uint32 { return K; }
export function run(): uint32 { const width = -1; return size<width>(); }