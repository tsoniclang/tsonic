interface Ordered { rank(): int32; }
interface Named { name(): string; }
class Sorted<T extends Ordered> { item: T; constructor(item: owned<T>) { this.item = move(item); } top(): int32 { return this.item.rank(); } }
type Of<F extends typefn<[Named]>> = F<Named>;
export function f(x: Of<Sorted>): void { }