class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
function f(): void { let p = new P(1); let k = (): void => { const j = (): int32 => p.n; p.m = j(); }; k(); }
export function main(): void {}