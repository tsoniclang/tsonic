interface Source<T> { next(): T; }
class A implements Source<int32> { constructor() {} next(): int32 { return 6; } }
type Id<X> = X;
type N<X> = Source<X> | Source<Id<X>>;
function f<X extends N<int32>>(x: X): int32 { return x.next(); }
export function run(): int32 { return f(new A()); }