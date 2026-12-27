interface I { v(): int32; }
class A implements I { constructor() {} v(): int32 { return 6; } }
type Id<X> = X;
type Apply<F extends typefn<1>, X> = F<X>;
function f<X extends Apply<Id, I>>(x: X): int32 { return x.v(); }
export function run(): int32 { return f(new A()); }