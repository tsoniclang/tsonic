function size<K extends comptime<uint32>>(): uint32 { return K; }
function f<N extends comptime<int32>>(): uint32 { return size<N>(); }
export function run(): uint32 { return f<-1>(); }