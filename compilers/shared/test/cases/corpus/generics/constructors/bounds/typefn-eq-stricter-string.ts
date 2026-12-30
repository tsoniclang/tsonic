interface Eq<T> { same(x: T): boolean; }
class Stricter<X extends Eq<int32>> {}
type A<T, F extends typefn<[Eq<T>]>> = int32;
type B = A<string, Stricter>;
