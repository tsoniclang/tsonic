interface Eq<T> { same(x: T): boolean; }
class I implements Eq<int32> { same(x: int32): boolean { return x === 1; } }
class H<T extends Eq<int32>> { item: T; constructor(item: owned<T>) { this.item = move(item); } ask(): boolean { return this.item.same(1); } }
type Use<F extends typefn<[Eq<int32>]>> = F<I>;
export function run(): boolean { const h: Use<H> = new H<I>(new I()); return h.ask(); }