class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
function f(a: Weak<P>): void { new Weak<P>(); new Task<int32>(); new Shared<P, P>(new P(1)); new Shared<P>(); }
export function main(): void {}