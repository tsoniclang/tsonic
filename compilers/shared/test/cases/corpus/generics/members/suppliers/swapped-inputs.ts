interface A { m(a: int32, b: uint32): int32; }
interface B { m(a: uint32, b: int32): int32; }
function call<T extends A & B>(x: T): int32 { return x.m(1, 1); }
