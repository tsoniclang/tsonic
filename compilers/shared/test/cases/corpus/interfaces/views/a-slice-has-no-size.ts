interface Reading<T> { width(): uint32; by(position: uint32): borrow<T, this>; }
function total<S extends Reading<int32>>(items: S): uint32 { return items.width(); }
export function run(items: Slice<int32>): uint32 { return total(items); }
