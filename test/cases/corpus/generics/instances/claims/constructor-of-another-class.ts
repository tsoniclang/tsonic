class Box<A> { item: A; constructor(item: owned<A>) { this.item = move(item); } }
interface Maker<F extends typefn<1>> { kind(): int32; }
class Boxes implements Maker<Box> { constructor() {} kind(): int32 { return 3; } }
function made<F extends typefn<1>, A>(maker: Maker<F>, x: F<A>, other: A): int32 { return 5; }
export function run(): int32 { return made(new Boxes(), new Box<int32>(4), 5); }