function count<T>(a: T | null, b: T | null, c: T[]): uint32 { return c.count; }
export function run(a: int32): uint32 { return count(null, null, [a]) + count(a, null, []) + count(null, a, [1, 2]); }