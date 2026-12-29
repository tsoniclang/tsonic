type List<T> = T[];
interface Functor<F extends typefn<1>> { map<A, B>(from: F<A>, change: (a: A) => B): origins<F<B>, from | change>; }
class ListFunctor implements Functor<List> { constructor() {} map<A, B>(from: List<A>, change: (a: A) => B): origins<List<B>, from | change> { let out: B[] = []; for (const x of from) out.push(change(x)); return move(out); } }
export function run(): int32 { const xs: int32[] = [1, 2, 3]; const ys = new ListFunctor().map<int32, int32>(xs, n => n * 2); return ys[2]; }