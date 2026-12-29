function q<N extends comptime<uint32>>(): uint32 { return N; }
export function run(): uint32 { const n: uint32 = 2; const f = (): uint32 => { const n: uint32 = 3; return q<n>(); }; return f(); }