interface Ordered { rank(): int32; }
function f<F extends typefn<[Ordered, _]>, T>(x: F<T, T>): void { }