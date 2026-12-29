interface I { v(): int32; }
class A implements I { constructor() {} v(): int32 { return 6; } }
interface W { w(): int32; }
class B implements I, W { constructor() {} v(): int32 { return 1; } w(): int32 { return 2; } }
type N = I | I;
function f<X extends N & W>(x: X): int32 { return x.v() * 10 + x.w(); }
export function run(): int32 { return f(new B()); }