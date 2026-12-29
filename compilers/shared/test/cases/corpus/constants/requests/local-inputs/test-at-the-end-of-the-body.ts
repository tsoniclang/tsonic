function q<N extends comptime<uint32>>(): uint32 { return N; }
export function run(): uint32 { const n: uint32 = 2; if (comptime(q<n>()) === 2) { return 1; } }