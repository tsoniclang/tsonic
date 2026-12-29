function see(n: int32): void {}
class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
function f(): void { let p = new P(1); let k = (): void => { p.n = 2; }; see(p.n); k(); }
export function main(): void {}