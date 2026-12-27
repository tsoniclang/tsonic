class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
function f(s: Shared<P>): void { const j = move((): Shared<P> => copy(s)); }
export function main(): void {}