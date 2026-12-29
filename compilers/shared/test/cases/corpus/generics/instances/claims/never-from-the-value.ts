class Box<A> { item: A; constructor(item: owned<A>) { this.item = move(item); } }
function made<F extends typefn<1>, A>(x: F<A>): int32 { return 1; }
export function run(): int32 { return made(new Box<int32>(4)); }