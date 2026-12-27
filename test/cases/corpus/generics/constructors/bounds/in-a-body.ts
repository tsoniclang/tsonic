interface Ordered { rank(): int32; }
function f<F extends typefn<[Copyable]>, T>(x: T): void { const l: F<T>[] = []; }