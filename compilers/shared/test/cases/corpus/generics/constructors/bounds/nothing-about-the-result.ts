interface Ordered { rank(): int32; }
function f<F extends typefn<[Ordered]>, T extends Ordered>(x: F<T>): int32 { return x.rank(); }