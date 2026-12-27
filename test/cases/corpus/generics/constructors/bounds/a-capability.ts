class C<T extends ImplicitlyCopyable> { }
class D<T extends Sendable> { }
type E<F extends typefn<[Copyable]>> = int32;
export function f(a: E<C>, b: E<D>): void { }