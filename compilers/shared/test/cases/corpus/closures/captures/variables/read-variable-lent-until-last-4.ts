function see(n: int32): void {}
class R { n: int32; constructor(n: int32) { this.n = n; } @drop end(this: mut<R>): void { } }
function f(): void { let k = (): int32 => 1; for (let i = 0; i < 3; i += 1) { let r = new R(1); k = (): int32 => r.n; } see(k()); }
export function main(): void {}