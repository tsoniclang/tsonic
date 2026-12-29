interface I { v(): int32; }
class A implements I { constructor() {} v(): int32 { return 6; } }
class B { constructor() {} v(): int32 { return 1; } }
type N = I | I;
function f<X extends N>(x: X): int32 { return x.v(); }
export function run(): int32 { return f(new B()); }