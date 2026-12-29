interface Ordered { rank(): int32; }
interface Named { name(): string; }
class A implements Ordered, Named { n: int32; constructor(n: int32) { this.n = n; } rank(): int32 { return this.n; } name(): string { return "a"; } }
class Sorted<T extends Ordered> { item: T; constructor(item: owned<T>) { this.item = move(item); } top(): int32 { return this.item.rank(); } }
type Of<F extends typefn<[Ordered]>, T extends Ordered> = F<T>;
export function run(): int32 { const s: Of<Sorted, A> = new Sorted<A>(new A(7)); return s.top(); }