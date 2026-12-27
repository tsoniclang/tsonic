type None<T> = T[0];
class Left<F extends typefn<1>> { n: int32; inner: origins<F<Right<F>>, inner>; constructor(n: int32, inner: owned<F<Right<F>>>) { this.n = n; this.inner = move(inner); } }
class Right<F extends typefn<1>> { m: int32; inner: origins<F<Left<F>>, inner>; constructor(m: int32, inner: owned<F<Left<F>>>) { this.m = m; this.inner = move(inner); } }
export function f(n: int32): int32 { const t = new Left<None>(n, []); return t.n; }