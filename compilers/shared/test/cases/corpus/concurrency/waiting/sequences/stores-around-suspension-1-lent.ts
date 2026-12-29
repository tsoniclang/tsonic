async function pau(): Task<int32> { return 1; }
class R { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } @drop end(this: mut<R>): void {} }
async function f(q: boolean[]): Task<int32> { let r = new R(1); while (q[0]) { await pau(); r = new R(2); } return r.n; }
export function main(): void {}