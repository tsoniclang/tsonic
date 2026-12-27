class A { x: int32; constructor() { this.x = 0; } @drop end(this: mut<A>): void { const a = new int32[m](); } }
function made(): int32 { const a = new A(); return 5; }
const m: uint32 = uint32(made());
function z(): int32[m] { return new int32[m](); }
export function run(): uint32 { return m; }