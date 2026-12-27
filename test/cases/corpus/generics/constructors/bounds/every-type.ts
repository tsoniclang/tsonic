interface Ordered { rank(): int32; }
class Sorted<T extends Ordered> { item: T; constructor(item: owned<T>) { this.item = move(item); } top(): int32 { return this.item.rank(); } }
type One<F extends typefn<1>> = F<int32>;
export function f(x: One<Sorted>): void { }