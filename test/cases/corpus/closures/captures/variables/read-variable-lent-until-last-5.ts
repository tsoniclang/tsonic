function see(n: int32): void {}
class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
function f(w: owned<P | null>): void { let v = move(w); const k = (): int32 => { if (v === null) { return 0; } return v.n; }; v = null; see(k()); }
export function main(): void {}