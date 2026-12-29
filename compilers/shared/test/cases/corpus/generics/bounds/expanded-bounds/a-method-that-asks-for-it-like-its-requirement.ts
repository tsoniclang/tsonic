interface I { v(): int32; }
class A implements I { constructor() {} v(): int32 { return 6; } }
type N = I | I;
interface P { get<X extends I>(x: X): int32; }
class Q implements P { constructor() {} get<X extends N>(x: X): int32 { return x.v(); } }
export function run(): int32 { return new Q().get(new A()); }