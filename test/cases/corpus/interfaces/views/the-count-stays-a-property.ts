export function list(items: int32[]): uint32 { return items.count; }
export function call(items: int32[]): uint32 { return items.count(); }
export function at(items: int32[]): int32 { return items.at(0); }
export function read(items: Reading<int32>): uint32 { return items.count; }
interface Reading<T> { count(): uint32; }
