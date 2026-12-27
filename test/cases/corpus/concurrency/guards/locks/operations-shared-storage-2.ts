class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
function f(s: Shared<P>): void { const x = s; }
function g(s: Shared<P>): void { const x = copy(s); }
export function main(): void {}