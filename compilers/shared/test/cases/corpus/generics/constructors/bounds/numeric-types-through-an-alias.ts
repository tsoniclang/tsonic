class Vector<T extends int32 | float64 | uint32> { item: T; constructor(item: T) { this.item = item; } }
type Two = int32 | uint32;
type Ints<F extends typefn<[Two]>> = F<int32>;
export function run(): int32 { const v: Ints<Vector> = new Vector<int32>(4); return v.item; }