class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
function f(p: P): void { new Shared<P>(p); }
export function main(): void {}