class Box<T> { readonly item: origins<T, item>; constructor(item: owned<T>) { this.item = move(item); } }
type Boxed<T> = Box<T>;
interface Functor<F extends typefn<1>> { map<A, B>(from: F<A>, change: (a: A) => B): origins<F<B>, from | change>; }
class BoxFunctor implements Functor<Boxed> { constructor() {} map<A, B>(from: Box<A>, change: (a: A) => B): origins<Boxed<B>, from | change> { return new Box<B>(change(from.item)); } }
export function run(): int32 { const b = new Box<int32>(4); return new BoxFunctor().map<int32, int32>(b, n => n + 1).item; }