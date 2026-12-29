class A { n(a: int32[m]): int32 { return 1; } }
function made(): int32 { return new A().n([3]); }
const m: uint32 = uint32(made());