async function pau(): Task<int32> { return 1; }
class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
class E { v: mut<int32, v>; constructor(v: mut<int32>) { this.v = v; } }
async function f(): Task<int32> { let p = new P(1); const e = new E(p.n); await pau(); e.v = 2; return 1; }
export function main(): void {}