class Box<T> { readonly item: origins<T, item>; constructor(item: owned<T>) { this.item = move(item); } }
interface Functor<F extends typefn<1>> { map<A, B>(from: F<A>, change: (a: A) => B): origins<F<B>, from | change>; }
class BoxFunctor implements Functor<Box> { constructor() {} map<A, B>(from: Box<A>, change: (a: A) => B): origins<Box<B>, from | change> { return new Box<B>(change(from.item)); } }
function bump<F extends typefn<1>, M extends Functor<F>>(m: M, x: F<int32>): origins<F<int32>, x> { return m.map<int32, int32>(x, n => n + 1); }
export function run(): int32 { const b = new Box<int32>(4); return bump<Box, BoxFunctor>(new BoxFunctor(), b).item; }