type Select<X, Y = X> = Y;
type Result<T> = Select<(T)>;
function plus<L extends Add<R, Result<Out>>, R, Out>(left: L, right: R): Out {
    return left + right;
}
export function run(): int32 { return plus(int32(3), int32(11)); }
