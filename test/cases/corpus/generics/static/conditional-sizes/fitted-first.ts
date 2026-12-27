const w: uint32 = 3;
function size<N extends comptime<int32>>(): int32 { return N; }
export function run(): int32 { const n: uint32 = w === 3 ? w - 1 : 0; return size<n>(); }