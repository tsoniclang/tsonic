type None<T> = T[0];
class A { n: int32; constructor(n: int32) { this.n = n; } }
class Left<F extends typefn<1>> { p: borrow<A, p>; inner: origins<F<Right<F>>, inner>; constructor(p: A, inner: owned<F<Right<F>>>) { this.p = p; this.inner = move(inner); } }
class Right<F extends typefn<1>> { m: int32; inner: origins<F<Left<F>>, inner>; constructor(m: int32, inner: owned<F<Left<F>>>) { this.m = m; this.inner = move(inner); } }
export function f(p: mut<A>): int32 { const t = new Left<None>(p, []); p.n = 2; return t.p.n; }