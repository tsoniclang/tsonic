function q<N extends comptime<uint32>>(): uint32 { return N; }
function g<M extends comptime<uint32>>(): uint32 { const n: uint32 = M; const f = (): uint32 => q<n>(); return f(); }
export function run(): uint32 { return g<2>() * 10 + g<3>(); }