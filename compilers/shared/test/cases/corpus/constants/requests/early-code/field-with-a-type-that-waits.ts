const w: uint32 = two(); function two(): uint32 { return 2; }
class B { x: int32[w]; constructor() { this.x = new int32[w](); } }
class A { b: B | null; constructor() { this.b = null; } }
function made(): int32 { const a = new A(); return 5; }
const m: uint32 = uint32(made());
function z(): int32[m] { return new int32[m](); }
export function run(): uint32 { return m; }