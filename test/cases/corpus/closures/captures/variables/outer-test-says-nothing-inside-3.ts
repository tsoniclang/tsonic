function see(n: int32): void {}
class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
function f(w: P | null): void { const k = (): int32 => { if (w === null) { return 0; } return w.n; }; see(k()); }
export function main(): void {}