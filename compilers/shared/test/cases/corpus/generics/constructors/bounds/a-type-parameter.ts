interface Eq<T> { same(x: T): boolean; }
type A<T, F extends typefn<[Eq<T>]>> = int32;
class C<T> { m<F extends typefn<[Eq<T>]>>(): void { } k<F extends typefn<[Eq<this>]>>(): void { } }