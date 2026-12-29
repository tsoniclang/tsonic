interface Ordered { rank(): int32; }
function f<F extends typefn<[Clone]>, T>(x: T): void { const l: F<T>[] = []; }