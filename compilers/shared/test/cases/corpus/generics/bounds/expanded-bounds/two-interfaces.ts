interface I { v(): int32; }
class A implements I { constructor() {} v(): int32 { return 6; } }
interface J { v(): int32; }
function f<X extends I | J>(x: X): int32 { return x.v(); }
export function run(): int32 { return f(new A()); }