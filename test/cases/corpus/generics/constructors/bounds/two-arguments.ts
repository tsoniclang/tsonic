interface Ordered { rank(): int32; }
class P<A, B> { }
type Use<F extends typefn<[Ordered]>> = int32;
export function f(a: Use<P>): void { }