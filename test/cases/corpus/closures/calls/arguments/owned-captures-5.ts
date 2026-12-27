class P { n: int32; m: int32; constructor(n: int32, m: int32) { this.n = n; this.m = m; } }
function add(n: mut<int32>, x: int32): void { n += x; }
export function f(a: int32): int32 { let n = a; let k = move((): int32 => { add(n, 4); return n; }); k(); return k(); }