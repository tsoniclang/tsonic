function see(n: int32): void {}
class R { n: int32; constructor(n: int32) { this.n = n; } @drop end(this: mut<R>): void { } }
function f(): void { let r = new R(1); const k = (): int32 => r.n; const q = move(r); see(k()); }
export function main(): void {}