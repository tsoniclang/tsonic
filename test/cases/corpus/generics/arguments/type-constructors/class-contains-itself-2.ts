type None<T> = T[0];
class Tree<F extends typefn<1>> { n: int32; inner: origins<F<Tree<F>>, inner>; constructor(n: int32, inner: owned<F<Tree<F>>>) { this.n = n; this.inner = move(inner); } }
export function f(n: int32): int32 { const t = new Tree<None>(n, []); return t.n; }