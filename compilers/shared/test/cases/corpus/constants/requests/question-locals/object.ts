class R { readonly n: uint32 | null; constructor(n: uint32 | null) { this.n = n; } }
function make(): R { return new R(3); }
function first(r: R): uint32 { return r.n ?? 9; }
function q<N extends comptime<uint32>>(): uint32 { return N; }
export function run(): uint32 { const x: R = comptime(make()); const m: uint32 = comptime(first(x)); return q<m>(); }