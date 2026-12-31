class Box<T> { item: T; constructor(item: owned<T>) { this.item = move(item); } }
class Pair<T> { a: T; n: int32; constructor(a: owned<T>, n: int32) { this.a = move(a); this.n = n; } }
function total<F extends typefn<1>, T extends Add & Multiply & Copy>(x: F<T>, y: F<T>, read: (v: F<T>) => T): T { const a = read(x); return a * read(y) + a; }
export function run(): int32 { return total<Box, int32>(new Box<int32>(3), new Box<int32>(4), b => b.item) + total<Pair, int32>(new Pair<int32>(2, 0), new Pair<int32>(4, 0), p => p.a); }
