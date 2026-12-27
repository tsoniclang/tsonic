class Box<T> { readonly item: origins<T, item>; constructor(item: owned<T>) { this.item = move(item); } }
interface Point<F extends typefn<1>> { of<A>(value: owned<A>): origins<F<A>, value>; }
class BoxPoint implements Point<Box> { constructor() {} of<A>(value: owned<A>): origins<Box<A>, value> { return new Box<A>(move(value)); } }
export function run(): int32 { return new BoxPoint().of<int32>(4).item; }