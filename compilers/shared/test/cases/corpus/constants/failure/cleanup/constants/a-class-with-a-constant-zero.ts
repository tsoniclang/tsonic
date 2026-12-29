function made(): int32 { return 0; }
const k = made();
class A { v: int32; constructor() { this.v = 1; } @drop end(this: mut<A>): void { this.v = this.v / k; } }
export function run(): int32 { return k; }