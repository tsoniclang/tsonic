interface Indexed<T> { count(): uint32; }
export function run(items: int32[]): uint32 { const seen: borrow<Indexed<int32>> = items; return seen.count(); }