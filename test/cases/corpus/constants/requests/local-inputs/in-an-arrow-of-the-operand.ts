function q<N extends comptime<uint32>>(): uint32 { return N; }
function each(f: () => uint32): uint32 { return f(); }
export function run(): uint32 { const n: uint32 = 2; const m: uint32 = comptime(each(() => q<n>())); return q<m>(); }