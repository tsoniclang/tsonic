async function pau(): Task<int32> { return 1; }
class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
async function f(x: P): Task<int32> { const n = x; await pau(); return n.n; }
export function main(): void {}