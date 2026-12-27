class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
async function f(q: P): Task<int32> { if (q === await gp()) return 1; return 2; }
async function gp(): Task<P> { return new P(1); }
export function main(): void {}