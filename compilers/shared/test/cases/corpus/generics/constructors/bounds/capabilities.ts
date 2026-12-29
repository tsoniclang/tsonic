class C<T extends Clone> { }
class D<T extends Send & Sync> { }
type E<F extends typefn<[Copy]>> = F<int32>;
type G<F extends typefn<[Sync & Send & Clone]>> = F<int32>;
export function f(a: E<C>, b: G<D>, c: G<C>): void { }