function see(n: int32): void {}
class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
function f(p: owned<P>): void { const k = move((): int32 => p.n); see(p.n); }
export function main(): void {}