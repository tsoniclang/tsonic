class C<T extends Copy> { }
class D<T extends Send> { }
type E<F extends typefn<[Clone]>> = int32;
export function f(a: E<C>, b: E<D>): void { }