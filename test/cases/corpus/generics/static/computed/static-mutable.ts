function size<K extends comptime<uint32>>(): uint32 { return K; }
export function run(): uint32 { let width: uint32 = 3; width = 5; return size<width>(); }