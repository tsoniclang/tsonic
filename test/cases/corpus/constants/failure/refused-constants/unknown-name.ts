function q<N extends comptime<uint32>>(): uint32 { return N; }
export function run(): uint32 { const m: uint32 = nothing; return q<m>(); }