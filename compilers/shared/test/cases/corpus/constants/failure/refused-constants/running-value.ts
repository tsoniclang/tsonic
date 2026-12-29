function q<N extends comptime<uint32>>(): uint32 { return N; }
export function run(k: uint32): uint32 { const m: uint32 = k; return q<m>(); }