class P { n: int32; m: int32; constructor(n: int32, m: int32) { this.n = n; this.m = m; } }
function add(n: mut<int32>, x: int32): void { n += x; }
export function f(a: int32): int32 { let p = new P(a, 1); let k = (): void => { add(p.n, 5); add(p.m, a); }; k(); return p.n * 10 + p.m; }