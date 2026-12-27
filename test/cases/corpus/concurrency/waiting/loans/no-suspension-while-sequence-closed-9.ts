async function pau(): Task<int32> { return 1; }
class R { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } @drop end(this: mut<R>): void {} }
function see(n: int32): int32 { return n; }
async function f(): Task<int32> { let r = new R(1); try { r = new R(2); await pau(); } finally { see(r.n); } return 1; }
export function main(): void {}