type Named<T> = { item: T, name: string };
interface Functor<F extends typefn<1>> { map<A, B>(from: F<A>, change: (a: A) => B): origins<F<B>, from | change>; }
class NamedFunctor implements Functor<Named> { constructor() {} map<A, B>(from: Named<A>, change: (a: A) => B): origins<Named<B>, from | change> { return { item: change(from.item), name: from.name }; } }
export function run(): int32 { const b: Named<int32> = { item: 4, name: "x" }; return new NamedFunctor().map<int32, int32>(b, n => n + 1).item; }