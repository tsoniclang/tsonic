interface I { n(): int32; }
class A implements I { n(): int32[m] { return [1]; } }
function g<T extends I>(x: T): int32 { return x.n(); }
function made(): int32 { return g(new A()); }
const m = made();