class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
function see(n: int32): int32 { return n; }
function f(m: Shared<P>): void { const p: borrow<P> = m.value; see(p.n); }
export function main(): void {}