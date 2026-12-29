function q<N extends comptime<boolean>>(): boolean { return N; }
function run(): boolean { const n: uint32 = null; const m = comptime(n < 4); return q<m>(); }