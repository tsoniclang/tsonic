class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
function f(a: Shared<P>): void { (a).value = new P(1); }
export function main(): void {}