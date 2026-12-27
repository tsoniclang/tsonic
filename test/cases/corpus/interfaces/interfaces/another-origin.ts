class Box<T> { readonly item: origins<T, item>; constructor(item: owned<T>) { this.item = move(item); } }
interface Pick<F extends typefn<1>> { pick<A extends Copyable>(first: A, second: A): origins<F<A>, first>; }
class BoxPick implements Pick<Box> { constructor() {} pick<A extends Copyable>(first: A, second: A): origins<Box<A>, second> { return new Box<A>(copy(second)); } }
export function run(): int32 { return 1; }