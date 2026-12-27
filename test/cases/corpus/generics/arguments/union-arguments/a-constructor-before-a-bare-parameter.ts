function first<T>(a: T[] | T, b: T[]): uint32 { return b.count; }
export function run(a: int32): uint32 { const l: int32[] = [a]; return first(l, l) + first(a, l) + first([1, 2], l); }