interface Ordered { rank(): int32; }
interface Named { name(): string; }
class A implements Ordered, Named { n: int32; constructor(n: int32) { this.n = n; } rank(): int32 { return this.n; } name(): string { return "a"; } }
class Sorted<T extends Ordered> { item: T; constructor(item: owned<T>) { this.item = move(item); } top(): int32 { return this.item.rank(); } }
function top<F extends typefn<[Ordered]>, T extends Ordered>(x: F<T>, read: (x: F<T>) => int32): int32 { return read(x); }
export function run(): int32 { return top<Sorted, A>(new Sorted<A>(new A(5)), s => s.top()) * 10 + top<Sorted>(new Sorted<A>(new A(6)), s => s.top()); }