interface Mappable<F extends typefn<1>, T> {
    map<U>(f: (x: T) => origins<U, never>): origins<F<U>, never>;
}
interface Source<out T> { tag(): int32; }
interface Zero { zero(this: void): this; }
interface Width<N extends comptime<uint32>> { length(): uint32; }

class Result<T, E> implements Mappable<Result<_, E>, T>, Source<T> {
    item: origins<T, item>;
    constructor(item: owned<T>) { this.item = move(item); }
    tag(): int32 { return 1; }
    map<U>(f: (x: T) => origins<U, never>): origins<Result<U, E>, never> {
        return new Result<U, E>(f(this.item));
    }
}
class Money implements Zero, Width<5> {
    static zero(): Money { return new Money(); }
    length(): uint32 { return 5; }
}

type ItemOf<X> = X extends Source<infer T> ? T : never;
type Apply<F extends typefn<1>, X> = F<X>;
type Through<H extends typefn<[F: typefn<1>, X: _]>, G extends typefn<1>, X> = H<G, X>;

function sum<A extends comptime<uint32>, B extends comptime<uint32>>(): uint32 {
    return A + B;
}
function initial<C, A extends comptime<uint32>, B extends comptime<uint32>,
    V extends Through<Apply, ItemOf, C> & Zero & Width<sum<A, B>>>(): origins<V, never> {
    return V.zero();
}
function sizes<F extends typefn<[T: _], Mappable<F, T>>>(xs: F<Money>): origins<F<uint32>, never> {
    return xs.map<uint32>((x: Money): uint32 => x.length());
}
export function run(): uint32 {
    const x = initial<Result<Money, string>, 2, 3>();
    const cells = new float32[sum<2, 3>]();
    const ys = sizes<Result<_, string>>(new Result<Money, string>(move(x)));
    return ys.item;
}
