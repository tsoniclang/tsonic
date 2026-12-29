class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
function f(p: P, q: P): origins<() => int32, p> { return () => q.n; }
export function main(): void {}