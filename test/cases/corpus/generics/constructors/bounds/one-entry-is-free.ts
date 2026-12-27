interface Ordered { rank(): int32; }
interface Named { name(): string; }
class A implements Ordered, Named { n: int32; constructor(n: int32) { this.n = n; } rank(): int32 { return this.n; } name(): string { return "a"; } }
class Pair<K extends Ordered & Named, W> { k: origins<K, k>; w: origins<W, w>; constructor(k: owned<K>, w: owned<W>) { this.k = move(k); this.w = move(w); } }
type Use<F extends typefn<[Named & Ordered, _]>> = F<A, string>;
export function run(): int32 { const p: Use<Pair> = new Pair<A, string>(new A(3), "x"); return p.k.rank(); }