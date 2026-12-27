interface Ordered { rank(): int32; }
interface Named { name(): string; }
class A implements Ordered, Named { n: int32; constructor(n: int32) { this.n = n; } rank(): int32 { return this.n; } name(): string { return "a"; } }
class Sorted<T extends Ordered> { item: T; constructor(item: owned<T>) { this.item = move(item); } top(): int32 { return this.item.rank(); } }
function top<F extends typefn<1>>(x: F<A>): void { }
export function f(x: Sorted<A>): void { top<Sorted>(x); }