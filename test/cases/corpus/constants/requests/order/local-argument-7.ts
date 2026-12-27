function g(): int32 { const e = comptime(w<2>() === 2); if (e) return 1; }
function w<N extends comptime<uint32>>(): uint32 { return N; }
export function f(): int32 { return g(); }