interface I { n(a: int32[m]): int32; }
class A implements I { n(a: int32[m]): int32 {return 1;} }
function made(): uint32 { const a = new A(); return 1; }
const m: uint32 = made();
export function run(): uint32 { return m; }