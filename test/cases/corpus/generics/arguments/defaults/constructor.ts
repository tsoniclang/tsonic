class Box<T = int32> { item: T; constructor(item: owned<T>) { this.item = move(item); } }
class Hold<F extends typefn<1>> { n: int32; constructor() { this.n = 2; } }
type Twice<F extends typefn<1>, T> = F<F<T>>;
class Own<T = Twice<Box, int32>> { n: T; constructor(n: owned<T>) { this.n = move(n); } }
class Self<T = Hold<Self>> { n: int32; constructor() { this.n = 3; } }
function make<F extends typefn<1>>(x: F<int32>): int32 { return 5; }
export function run(): int32 { const t: Twice<Box, int32> = new Box<Box>(new Box(4)); const m = make<Box>(t.item); const o = new Own(move(t)); const h = new Hold<Box>(); return ((o.n.item.item * 10 + new Self().n) * 10 + h.n) * 10 + m; }