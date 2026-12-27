function bo(x: boolean | null): uint32 { return x === null ? 7 : x ? 1 : 0; }
function q<N extends comptime<uint32>>(): uint32 { return N; }
export function run(): uint32 { const x: boolean | null = true; const m: uint32 = comptime(bo(x)); return q<m>(); }