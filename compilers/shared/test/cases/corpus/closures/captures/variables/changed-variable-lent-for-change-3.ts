class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
function f(p: mut<P>): void { let k = (): void => { p.n = 2; }; p.n = 3; k(); }
export function main(): void {}