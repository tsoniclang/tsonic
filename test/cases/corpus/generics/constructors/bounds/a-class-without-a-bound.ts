interface Ordered { rank(): int32; }
class Box<T> { item: T; constructor(item: owned<T>) { this.item = move(item); } }
type Use<F extends typefn<[Ordered]>> = F<Ordered>;
export function f(x: Use<Box>): void { }