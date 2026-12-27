class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
async function f(p: owned<P>): Task<int32> { return await p; }
export function main(): void {}