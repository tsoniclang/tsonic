function q<N extends comptime<boolean>>(): boolean { return N; }
export function run(): boolean { const n: uint32 = 3; const m = comptime(n < 4); return q<m>(); }