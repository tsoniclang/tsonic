function count<T>(xs: T[] | null): uint32 { return xs === null ? 0 : xs.count; }
export function run(): uint32 { return count([1, 2]); }