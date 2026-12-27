interface I { n(a: int32[m]): int32; }
class K implements I { n(a: int32[m]): int32 { return 1; } }
function made(): int32 { const i: I = new K(); return i.n([1]); }
const m: uint32 = uint32(made());