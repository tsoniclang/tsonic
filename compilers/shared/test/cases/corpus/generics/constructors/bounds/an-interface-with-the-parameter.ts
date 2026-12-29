interface Ordered { rank(): int32; }
interface Named { name(): string; }
class A implements Ordered, Named { n: int32; constructor(n: int32) { this.n = n; } rank(): int32 { return this.n; } name(): string { return "a"; } }
class Sorted<T extends Ordered> { item: T; constructor(item: owned<T>) { this.item = move(item); } top(): int32 { return this.item.rank(); } }
interface Mapper<F extends typefn<[Ordered]>> { top(x: F<A>): int32; }
class M implements Mapper<Sorted> { top(x: Sorted<A>): int32 { return x.top(); } }
function use<T extends Mapper<Sorted>>(m: T): int32 { return m.top(new Sorted<A>(new A(8))); }
export function run(): int32 { return use(new M()); }