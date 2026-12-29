interface Ordered { rank(): int32; }
interface Named { name(): string; }
class A implements Ordered, Named { n: int32; constructor(n: int32) { this.n = n; } rank(): int32 { return this.n; } name(): string { return "a"; } }
class Pair<K extends Ordered, W> { }
type Fixed<W> = Pair<A, W>;
type Left<K extends Ordered> = Pair<K, string>;
type One<F extends typefn<1>> = F<int32>;
type Two<F extends typefn<[Ordered]>> = F<A>;
export function f(a: One<Fixed>, b: Two<Left>): void { }