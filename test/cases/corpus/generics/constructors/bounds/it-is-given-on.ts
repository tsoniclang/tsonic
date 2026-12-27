interface Ordered { rank(): int32; }
interface Named { name(): string; }
class A implements Ordered, Named { n: int32; constructor(n: int32) { this.n = n; } rank(): int32 { return this.n; } name(): string { return "a"; } }
class Sorted<T extends Ordered> { item: T; constructor(item: owned<T>) { this.item = move(item); } top(): int32 { return this.item.rank(); } }
type Of<F extends typefn<[Ordered]>> = F<A>;
type Also<F extends typefn<[Ordered]>> = Of<F>;
type More<F extends typefn<[Ordered & Copyable]>, G extends typefn<[Ordered]>> = Of<G>;
class K<T extends Ordered & Copyable> { }
export function f(a: Also<Sorted>, b: More<K, Sorted>, c: More<Sorted, Sorted>): void { }