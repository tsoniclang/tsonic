async function pau(): Task<int32> { return 1; }
class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
async function f(): Task<int32> { const p = new P(1); return p.add(await pau()); }
export function main(): void {}