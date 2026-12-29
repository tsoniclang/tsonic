class Vector<T extends int32 | float64 | uint32> { item: T; constructor(item: T) { this.item = item; } }
type Ints<F extends typefn<[int32 | uint32]>> = F<int32>;
export function run(): int32 { const v: Ints<Vector> = new Vector<int32>(4); return v.item; }