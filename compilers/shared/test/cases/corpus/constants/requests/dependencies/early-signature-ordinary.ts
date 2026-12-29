class A { n(a: int32[m]): int32 { return 1; } }
function made(): uint32 { return 1; }
const m: uint32 = made();
export function run():int32 {return new A().n([3]);}