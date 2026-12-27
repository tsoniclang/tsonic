interface Ordered { rank(): int32; }
export function f<F extends typefn<[Ordered, _]>, T extends Ordered>(x: F<T, T>): void { }