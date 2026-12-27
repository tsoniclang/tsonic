interface Functor<F extends typefn<1>, A> { again(add: owned<A>): origins<F<A>, add>; }
class Box<A> implements Functor<Box, A> { item: A; constructor(item: owned<A>) { this.item = move(item); } again(add: owned<A>): origins<Box<A>, add> { return new Box<A>(move(add)); } }
function twice<F extends typefn<1>, A>(f: Functor<F, A>, x: owned<A>): origins<F<A>, x> { return f.again(move(x)); }
export function run(): int32 { return twice(new Box<int32>(1), 8).item; }