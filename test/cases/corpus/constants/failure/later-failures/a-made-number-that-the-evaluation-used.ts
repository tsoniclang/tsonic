function made(): int32 { return 3; }
const k: int32 = made();
function sh(x: int32): int32 { return x / k; }
class A { v: int32; constructor() { this.v = 9; } @drop end(this: mut<A>): void { this.v = sh(this.v); } }
export function run(): int32 { const a = new A(); return a.v; }
export const j = sh(1);