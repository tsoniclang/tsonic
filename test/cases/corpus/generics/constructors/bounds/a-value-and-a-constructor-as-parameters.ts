class D<N extends comptime<uint32>> { }
class H<F extends typefn<1>> { }
type Use<F extends typefn<[Copyable]>> = int32;
export function f(a: Use<D>, b: Use<H>): void { }