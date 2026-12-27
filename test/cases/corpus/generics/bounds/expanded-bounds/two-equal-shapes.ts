type P = { n: int32 };
type Id<X> = X;
type Apply<F extends typefn<1>, X> = F<X>;
type N = Apply<Id, P> | { n: Id<int32> };
function f<T extends N>(x: T): int32 { return x.n; }
export function run(): int32 { return f({ n: 4 }); }