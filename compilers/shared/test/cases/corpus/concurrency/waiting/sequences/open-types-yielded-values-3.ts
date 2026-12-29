class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
function* f(p: owned<P>): Sequence<int32> { yield p.n; yield 1.5; }
export function main(): void {}