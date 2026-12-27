function q<N extends comptime<uint32>>(): uint32 { return N; }
export function run(k: uint32): uint32 { const n: uint32 = k; const m: uint32 = comptime(q<n>()); return m; }