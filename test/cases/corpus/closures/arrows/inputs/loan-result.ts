class P { n: int32; m: int32; constructor() { this.n = 3; this.m = 4; } }
function each(p: mut<P>, call: (q: mut<P>, i: int32) => mut<int32, q>): void { let n: mut<int32> = call(p, 1); n = 9; }
export function run(): int32 { let p = new P(); each(p, (q: mut<P>): mut<int32, q> => q.n); each(p, q => q.m); return p.n * 10 + p.m; }