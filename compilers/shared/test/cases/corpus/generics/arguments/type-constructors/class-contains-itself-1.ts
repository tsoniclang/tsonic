type None<T> = T[0];
class Tree<F extends typefn<1>> { n: int32; inner: origins<F<Tree<F>>, inner>; constructor(n: int32, inner: owned<F<Tree<F>>>) { this.n = n; this.inner = move(inner); } }
export function f(t: Tree<None>): int32 { return t.n; }