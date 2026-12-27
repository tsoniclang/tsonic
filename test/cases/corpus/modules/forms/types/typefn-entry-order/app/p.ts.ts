export interface O { r(): int32; }
class Pair<A, B> {}
export function f<F extends typefn<[O & Copyable, _]>>(x: int32): int32 { return x + 1; }
export function run(x: int32): int32 { return f<Pair>(x); }