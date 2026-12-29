function q<N extends comptime<uint32>>(): uint32 { return N; }
export function run(n: uint32): uint32 { const f = (): uint32 => { return q<n>(); }; return 0; }