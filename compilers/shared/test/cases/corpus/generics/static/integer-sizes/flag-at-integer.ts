function length<N extends comptime<uint32>>(): uint32 { return N; }
export function read(): uint32 { const wrong = true; return length<wrong>(); }