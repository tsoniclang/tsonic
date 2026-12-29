interface Eq<T> { same(x: T): boolean; }
class P<A, B extends Eq<A>> { }
type Two<F extends typefn<2>> = int32;
type Same<F extends typefn<[_, Eq<int32>]>> = int32;
export function f(a: Two<P>, b: Same<P>): void { }