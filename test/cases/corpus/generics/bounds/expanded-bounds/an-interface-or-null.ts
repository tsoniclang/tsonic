interface I { v(): int32; }
class A implements I { constructor() {} v(): int32 { return 6; } }
function f<X extends I | null>(x: X): int32 { return x.v(); }
export function run(): int32 { return f(new A()); }