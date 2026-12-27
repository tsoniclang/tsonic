interface I { n(): int32; }
class A implements I { constructor() {} }
function g<T extends I>(x: T): int32 { return x.n(); }
function made(): int32 { return 4; }
const m: uint32 = uint32(made());
function z(): int32[m] { return new int32[m](); }