function q<N extends comptime<uint32>>(): uint32 { return N; }
function each(f: () => uint32): uint32 { return f(); }
function each(f: () => string): uint32 { return 9; }
export function run(): uint32 { const n: uint32 = 2; return each(() => q<n>()); }