class C<T extends Copyable> { }
class D<T extends Sendable & Shareable> { }
type E<F extends typefn<[ImplicitlyCopyable]>> = F<int32>;
type G<F extends typefn<[Shareable & Sendable & Copyable]>> = F<int32>;
export function f(a: E<C>, b: G<D>, c: G<C>): void { }