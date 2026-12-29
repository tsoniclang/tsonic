class B { x: int32[m]; constructor() { this.x = new int32[m](); } }
class A { b: B | null; constructor() { this.b = null; } }
function made(): int32 { const a = new A(); return 5; }
const m: uint32 = uint32(made());
function z(): int32[m] { return new int32[m](); }
export function run(): uint32 { return m; }