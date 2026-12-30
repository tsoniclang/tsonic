class Box<T> {}
class Cell<T> {}
function both<F extends typefn<1>, T, U>(a: F<T>, b: F<U>): int32 { return 7; }
export function run(): int32 { return both(new Box<int32>(), new Cell<int32>()); }
