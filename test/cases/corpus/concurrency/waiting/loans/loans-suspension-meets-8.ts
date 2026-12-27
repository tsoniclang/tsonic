async function pau(): Task<int32> { return 1; }
class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
function see(n: int32): int32 { return n; }
async function f(p: P): Task<int32> { return see(p.n) + await pau(); }
export function main(): void {}