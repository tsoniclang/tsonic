class R { readonly n: uint32 | null; constructor(n: uint32 | null) { this.n = n; } }
function make(): R { return new R(null); }
function p(n: uint32): uint32 { return n; }
export function run(): uint32 { const x: R = comptime(make()); if (x.n !== null) { return comptime(p(x.n)); } return 1; }