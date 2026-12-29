function made(): int32 { return 3; }
const k: int32 = made();

class A { v: int32; constructor() { this.v = 9; } @drop end(this: mut<A>): void { const q = comptime(1 + 1); this.v = this.v / k; } }
export function run(): int32 { const a = new A(); return a.v; }