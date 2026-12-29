async function pau(): Task<int32> { return 1; }
class R { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } @drop end(this: mut<R>): void {} }
async function f(): Task<int32> { const p = new R(1); p.n; const t = pau(); await move(t); return 1; }
export function main(): void {}