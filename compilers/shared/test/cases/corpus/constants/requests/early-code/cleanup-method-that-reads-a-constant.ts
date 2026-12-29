const four: int32 = two() + 2; function two(): int32 { return 2; }
class A { x: int32; constructor() { this.x = 0; } @drop end(this: mut<A>): void { this.x = four; } }
function made(): int32 { const a = new A(); return 5; }
const m: uint32 = uint32(made());
function z(): int32[m] { return new int32[m](); }
export function run(): uint32 { return m; }