interface Ordered { rank(): int32; }
class P<A, B extends Ordered> { }
type Use<F extends typefn<[Ordered, _]>> = F<Ordered, int32>;
export function f(x: Use<P>): void { }