function q<N extends comptime<uint32>>(): uint32 { return N; }
export function run(): uint32 { const m: uint32 = "x"; const f = (): uint32 => q<m>(); return f(); }